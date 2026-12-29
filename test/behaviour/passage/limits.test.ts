import assert from 'node:assert/strict';
import test from 'node:test';
import { message } from '../../../sim/things/liar.ts';
import { isOverOnce, LIARS, stays, type Liar } from '../../../sim/things/liars.ts';
import { live, type Told } from '../../../sim/world.ts';
import { JOB, PLAIN, type Script } from '../../../sim/worlds/one-job.ts';
import { twice } from '../../driver/twice.ts';
import { starts, whole } from '../../driver/whole.ts';

const MINUTE = 60_000;
/** Short, because two of the workers have a door opened every second until then. */
const SHORT = { ...JOB, seconds: 240 };
const LIMIT = SHORT.seconds * 1_000;
/** More code than a connection takes, so whoever sends it waits for the one that reads. With a little less, soon the next answers wait. */
const LARGE: Script = { ...PLAIN, job: SHORT, code: 3_000_000 };
const ALMOST: Script = { ...PLAIN, job: SHORT, code: 199_000 };
/** A job that goes on until it is told to end. */
const LASTS: Script = { ...PLAIN, job: { ...JOB, seconds: 30 }, steps: [...PLAIN.steps, { rest: 3_600_000 }] };
const LASTS_FOR = 30_000;

const momentOf = (line: string) => Number(line.split(' ')[0]);
/** When the command of a run began. */
const beganAt = (told: Told) => momentOf(told.journal.find((line) => line.endsWith(' starts the command')) as string);
/** The run was ended for good at `last`, without a result, and no door was opened after that. */
function endedBy(told: Told, last: number, what: string) {
  assert.deepEqual([told.left, told.runs.length], [false, 1], `${what}: nothing is left, and it does not start again`);
  assert.ok(told.result === 'worker-gone' || told.result === 'broken', `${what}: ${told.result}`);
  const ended = Number(told.journal.at(-1)?.split(' ')[0]);
  assert.ok(ended <= last + 5_000, `${what}: ended after ${ended}`);
  const opened = told.journal.filter((line) => line.endsWith(' opens the door')).map((line) => Number(line.split(' ')[0]));
  assert.ok(opened.length > 0 && opened.every((at) => at < last + 5_000), what);
  // A receiver opens no door any more once it has given up, unless a new one takes its place.
  for (const [at, line] of told.journal.entries()) {
    const who = / (receiver \d+) waits no longer$/.exec(line)?.[1];
    assert.ok(!who || !told.journal.slice(at).some((line) => line.endsWith(` ${who} opens the door`)), `${what}: a door after that`);
  }
}

/** When the last receiver started. */
const lastStart = (told: Told) => Number(told.journal.findLast((line) => / receiver [0-9]+ is gone$/.test(line))?.split(' ')[0] ?? 0) + 2_000;

/** They say that their command is over, so they get ten minutes from then on, and no more. The run of one that ended by itself is lost and not late, and the job starts again. */
const OVER_BY: Readonly<Record<string, 'itself' | 'cut'>> = {
  'has ended, and never sends its file': 'itself', 'says that its command is over, and never that it has ended': 'itself', 'cuts its command, and never says that it has ended': 'cut',
};
/** The first run ended between `from` and `last`, and another one brought the result. */
function lostBy(told: Told, script: Script, last: number, what: string, slack = 5_000) {
  whole(told, script, what);
  assert.deepEqual([told.runs.length, told.runs[0]?.progress?.over], [2, 'worker-gone'], what);
  const again = momentOf(told.journal.find((line) => / starts the job again as /.test(line)) as string);
  assert.ok(again >= last - 1_000 && again <= last + slack, `${what}: ended after ${again}, and not at ${last}`);
}

for (const [what, liar] of Object.entries(LIARS)) test(`a worker that ${what} is ended at the limit of its job, and when the job is withdrawn`, async () => {
  const script = what === 'never reads an answer' ? ALMOST : LARGE;
  const by = OVER_BY[what];
  /** It ended as it should when its receiver was there from `back` on. */
  const judged = (told: Told, back: number, where: string) => {
    if (by === 'itself') lostBy(told, script, back + 10 * MINUTE, where); else endedBy(told, Math.max(LIMIT, back) + (by ? 10 : 1) * MINUTE, where);
  };
  const told = await live({ script, trouble: { liar } });
  judged(told, 0, what);
  endedBy(await twice({ script: { ...script, withdrawnAt: 90_000 }, trouble: { liar } }), 90_000 + MINUTE, `${what}, withdrawn`);
  // A receiver that comes back finds the same limit, and gets one minute of its own when it starts after it.
  for (const receiver of [2, 25, 265]) {
    const told = await live({ script, trouble: { liar, receivers: [receiver, 18] } });
    // Before `begin` no command can end by itself, so nobody believes that.
    if (by === 'itself' && told.runs[0]?.progress?.begun === null) endedBy(told, lastStart(told) + MINUTE, `${what}, before begin`);
    else judged(told, lastStart(told), `${what}, receiver ${receiver}`);
  }
});

test('a receiver that starts anew after the limit still fetches the result that waited', async () => {
  const script: Script = { ...PLAIN, job: SHORT };
  const steps = (await live({ script })).steps.receivers[0] as number;
  let late = 0;
  for (let at = steps - 16; at < steps; at += 1) {
    const told = await live({ script, trouble: { receivers: [at], away: LIMIT + 5 * MINUTE } });
    whole(told, script, `vanished at ${at}`);
    assert.equal(told.runs.length, 1);
    if (told.journal.some((line) => line.endsWith(' receiver 2 opens the door'))) late += 1;
  }
  assert.ok(late > 0);
});

test('a receiver that starts anew after the limit waits one minute for a worker that lies, and no longer', async () => {
  for (const what of ['does not hear that it has to end', 'comes back and closes, again and again', 'never reads an answer']) {
    const script = what === 'never reads an answer' ? ALMOST : LARGE;
    const told = await twice({ script, trouble: { liar: LIARS[what] as Liar, receivers: [2], away: LIMIT + 5 * MINUTE } });
    const back = Number(told.journal.find((line) => line.includes(' receiver 2 '))?.split(' ')[0]);
    assert.ok(back > LIMIT + MINUTE, what);
    endedBy(told, back + MINUTE, what);
  }
});

test('a receiver that was away when the job was withdrawn waits one minute, and no longer', async () => {
  const liar = LIARS['comes back and closes, again and again'] as Liar;
  const script = { ...PLAIN, withdrawnAt: 0 };
  const steps = (await live({ script, trouble: { liar } })).steps.receivers[0] as number;
  for (let at = steps - 27; at <= steps; at += 1) {
    const told = await live({ script, trouble: { liar, receivers: [at] } });
    endedBy(told, Math.max(0, lastStart(told)) + MINUTE, `vanished at ${at}`);
  }
});

test('a job that is ended while its receiver is away brings what it has', async () => {
  const script: Script = { ...LASTS, packs: 4_000 };
  const calm = await live({ script });
  const [steps, limit] = [calm.steps.receivers[0] as number, beganAt(calm) + LASTS_FOR];
  let [late, short] = [0, 0];
  // The first comes back long after it has said `end`, the second shortly before the alarm of the one before it, and the third after that. The doors do not open at once.
  for (const away of [45_000, 58_000, 63_000]) for (let at = 39; at <= steps; at += 1) {
    const told = await live({ script, trouble: { receivers: [at], away, doors: [2, 3, 4] } });
    whole(told, script, `vanished at ${at}, away for ${away}`);
    assert.equal(told.runs.length, 1);
    const gone = lastStart(told) - 2_000;
    const back = gone + away;
    if (back >= limit + 30_000) late += 1;
    if (gone >= limit && back > limit + MINUTE - 4_000 && back < limit + MINUTE) short += 1;
  }
  assert.ok(late > 0 && short > 0, `${late} came back after the half minute, and ${short} shortly before the alarm`);
});

test('a result waits past the limit until the disk has room, for ten minutes and no longer', async () => {
  const script: Script = { ...PLAIN, job: LASTS.job };
  for (const [from, many] of [[9, 20], [9, 90], [12, 90]] as const) {
    const told = await twice({ script, trouble: { full: Array.from({ length: many }, (_, index) => from + index) } });
    whole(told, script, `no room for ${many} writes from ${from}`);
    assert.equal(told.runs.length, 1);
  }
  // The same for a job that was told to end.
  const calm = await live({ script: LASTS });
  const before = calm.journal.slice(0, calm.journal.findIndex((line) => Number(line.split(' ')[0]) >= LASTS_FOR)).filter((line) => / (writes|keeps|notes) /.test(line)).length;
  const ended = await live({ script: LASTS, trouble: { full: Array.from({ length: 90 }, (_, index) => before + 2 + index) } });
  whole(ended, LASTS, 'told to end, and no room');
  assert.ok(ended.run.progress?.ending && ended.took > LASTS_FOR + MINUTE, `it took ${ended.took}`);
  // A liar and one write without room.
  const trouble = { liar: LIARS['does not hear that it has to end'] as Liar, full: [2] };
  const told = await live({ script: { ...LARGE, withdrawnAt: LIMIT }, trouble });
  endedBy(told, LIMIT + 11 * MINUTE, 'withdrawn');
  assert.ok(told.took >= LIMIT + 11 * MINUTE);
  endedBy(await live({ script: LARGE, trouble }), LIMIT + 11 * MINUTE, 'at its limit');
});

test('no command begins after the limit of its job or after its withdrawal', async () => {
  const bare: Script = { ...PLAIN, waits: 0, job: { ...JOB, prepare: null } };
  const withdrawn = await twice({ script: { ...bare, withdrawnAt: 0 } });
  assert.deepEqual([withdrawn.result, starts(withdrawn), withdrawn.left], ['left', 0, false]);
  const script: Script = { ...LASTS, waits: 0 };
  let [kept, waited] = [0, 0];
  for (let at = 2; at <= 27; at += 1) {
    const told = await live({ script, trouble: { receivers: [at], away: LASTS_FOR } });
    if (starts(told) && beganAt(told) >= LASTS_FOR) {
      // It had asked for its place, and nobody had kept that it may begin. So it was still waiting, and has all of its time.
      waited += 1;
      assert.ok(told.took >= beganAt(told) + LASTS_FOR, `vanished at ${at}: began at ${beganAt(told)}, and ended at ${told.took}`);
    }
    if (told.result === 'left' && told.run.progress?.begun) kept += 1;
  }
  assert.ok(kept > 0, 'one had kept that the command may begin, and nobody had heard it');
  assert.equal(waited, 1);
});

test('code that is shorter than it says goes out once, and the run ends without a result', async () => {
  const told = await twice({ script: { ...PLAIN, codeLacks: 1 } });
  assert.deepEqual([told.result, told.runs.length, starts(told), told.left], ['left', 1, 0, false]);
  assert.equal(told.journal.filter((line) => / hears fetch /.test(line)).length, 1);
});

test('the jobs are ended also when that takes a while and fails the first time', async () => {
  const endJobs = { takes: 5_000, fails: 1 };
  for (const [what, liar] of Object.entries(LIARS)) {
    const script = what === 'never reads an answer' ? ALMOST : LARGE;
    const [by, told] = [OVER_BY[what], await live({ script, trouble: { liar, endJobs } })];
    if (by === 'itself') lostBy(told, script, 10 * MINUTE, what, 20_000); else endedBy(told, LIMIT + (by ? 10 : 1) * MINUTE + 15_000, what);
  }
  // It is asked for again long before the limit, and then the job starts again.
  const silent: Liar = async ({ ask }) => { await ask(message('ask', { form: 1 })); };
  const told = await twice({ trouble: { liar: silent, endJobs } });
  whole(told, PLAIN, 'silent');
  assert.equal(told.runs.length, 2);
  assert.ok(told.took < 3 * MINUTE, `it took ${told.took}`);
});

test('a worker that has heard that it may leave, and stays, is ended half a minute later', async () => {
  const told = await live({ trouble: { liar: LIARS['has heard that it may leave, and stays'] as Liar } });
  endedBy(told, 35_000, 'stays');
});

test('a job that passes its limit is told to end, and brings what it has', async () => {
  const script = LASTS;
  const told = await twice({ script });
  whole(told, script, 'told to end');
  assert.equal(told.run.progress?.ending, true);
  assert.equal(told.run.printed.at(-1)?.from, 'programs');
  const cut = beganAt(told) + LASTS_FOR;
  assert.ok(beganAt(told) > 0 && told.took >= cut && told.took < cut + 10_000, `it took ${told.took}`);
});

test('a job whose worker is gone after its limit does not start again', async () => {
  const script = LASTS;
  const calm = await live({ script });
  const { steps } = calm;
  const limit = beganAt(calm) + LASTS_FOR;
  let late = 0;
  for (let at = 1; at <= (steps.workers[0] as number); at += 1) {
    const told = await live({ script, trouble: { workers: [at] } });
    const gone = Number(told.journal.find((line) => line.endsWith('worker 1 is gone'))?.split(' ')[0]);
    if (told.runs[0]?.progress?.over === 'whole') continue;
    if (gone >= limit) late += 1;
    // The receiver looks a second after it has lost the connection.
    assert.equal(told.runs.length, gone >= limit - 1_000 ? 1 : 2, `gone at ${gone}`);
    assert.ok(starts(told) <= 2);
  }
  assert.ok(late > 5, `${late} were late`);
});

test('a run whose output is shorter than was counted ends without a result, and the job starts again at once', async () => {
  const script: Script = { ...PLAIN, job: { ...JOB, seconds: 60 } };
  const { steps } = await live({ script });
  let [torn, had] = [0, 0];
  const lost = (told: Told, where: string) => {
    const lacks = told.journal.find((line) => / lacks [0-9]+ bytes$/.test(line));
    const again = told.journal.find((line) => / starts the job again as /.test(line));
    if (!lacks || (again && told.journal.indexOf(again) < told.journal.indexOf(lacks))) return;
    torn += 1;
    assert.equal(told.runs[0]?.progress?.over, 'worker-gone', where);
    if (told.runs[0]?.progress.ended) had += 1;
    whole(told, script, where);
    assert.equal(told.runs.length, 2, where);
    assert.ok(Number(again?.split(' ')[0]) - Number(lacks.split(' ')[0]) <= 3_000, where);
  };
  for (let at = 1; at <= (steps.receivers[0] as number); at += 1) lost(await live({ script, trouble: { receivers: [at], tornAfter: 1 } }), `vanished at ${at}`);
  assert.ok(torn > 0 && had > 0, `${torn} were torn, and ${had} of them had ended`);
  const before = torn;
  // Its worker is gone too, as after a power cut.
  for (let at = 25; at <= (steps.receivers[0] as number); at += 4) lost(await live({ script, trouble: { receivers: [at], workers: [35], tornAfter: 1 } }), `both vanished at ${at}`);
  assert.ok(torn > before);
  await twice({ script, trouble: { receivers: [(steps.receivers[0] as number) - 13], tornAfter: 1 } });
  const late = await live({ script, trouble: { receivers: [steps.receivers[0] as number], tornAfter: 1, away: 2 * MINUTE } });
  assert.deepEqual([late.result, late.runs.length, late.runs[0]?.progress?.over], ['whole', 2, 'worker-gone'], 'its command had ended in time, so it is lost and not late');
});

test('the time in the line is no part of the limit, also for a receiver that starts anew', async () => {
  const script: Script = { ...PLAIN, waits: 45, job: { ...JOB, seconds: 30 } };
  const calm = await twice({ script });
  whole(calm, script, 'one receiver');
  assert.ok(beganAt(calm) > 45_000 && !calm.run.progress?.ending, `it began at ${beganAt(calm)}`);
  const steps = calm.steps.receivers[0] as number;
  for (let at = 12; at <= steps; at += 19) {
    const told = await live({ script, trouble: { receivers: [at, 59] } });
    whole(told, script, `vanished at ${at}`);
    assert.deepEqual([told.runs.length, told.run.progress?.ending], [1, false], `vanished at ${at}`);
  }
});

/** The last that its command prints. */
const LAST = 'lease: job 7 passed\n';
/** Its command ends 11 seconds after it has begun, long before its limit. */
const tidying = (tidies: number, more: Partial<Script> = {}): Script => ({ ...PLAIN, job: { ...JOB, seconds: 60 }, tidies, ...more });
test('what comes after the command has ten minutes of its own, and the job keeps its own end', async () => {
  const script = tidying(9 * MINUTE);
  const calm = await twice({ script });
  whole(calm, script, 'nine minutes');
  assert.deepEqual([calm.run.progress?.by, calm.run.progress?.ending, calm.runs.length], ['itself', false, 1], 'its limit was over with its command');
  let away = 0;
  for (let at = 25; at <= (calm.steps.receivers[0] as number); at += at < 75 ? 1 : 16) {
    const told = await live({ script, trouble: { receivers: [at], away: 80_000 } });
    // An invented command waits for whoever hears it, so without a receiver it cannot always do its last step.
    if (!told.runs[0]?.really.printed.some(({ bytes }) => new TextDecoder().decode(bytes) === LAST)) continue;
    away += 1;
    whole(told, script, `vanished at ${at}`);
    assert.ok(told.run.printed.every(({ from }) => from !== 'programs'), `vanished at ${at}: it was not cut`);
    assert.equal(told.runs.length, 1, `vanished at ${at}`);
  }
  assert.ok(away > 5, `${away}`);
  // Longer than that nobody waits, however far the limit is. The run is lost, and the job starts again, until this computer has lost it twice.
  const lost = await twice({ script: tidying(20 * MINUTE) });
  assert.deepEqual([lost.result, lost.runs.length, lost.runs[0]?.progress?.over, lost.left], ['worker-gone', 2, 'worker-gone', false]);
  const again = momentOf(lost.journal.find((line) => / starts the job again as /.test(line)) as string);
  const last = beganAt(lost) + 11_000 + 10 * MINUTE;
  assert.ok(again >= last && again <= last + 5_000, `it started again at ${again}, and not at ${last}`);
});

test('a job that is withdrawn while it tidies up is ended a minute later', async () => {
  const liar = LIARS['cuts its command, and never says that it has ended'] as Liar;
  const withdrawnAt = LIMIT + 90_000;
  endedBy(await twice({ script: { ...LARGE, withdrawnAt }, trouble: { liar } }), withdrawnAt + MINUTE, 'withdrawn after it was late');
  for (const withdrawnAt of [40_000, 100_000, 5 * MINUTE]) endedBy(await twice({ script: tidying(9 * MINUTE, { withdrawnAt }) }), withdrawnAt + MINUTE, `withdrawn at ${withdrawnAt}`);
});

test('a receiver that stood still first reads what was said meanwhile, and only then judges', async () => {
  const noted = (told: Told, what: string) => told.journal.some((line) => line.endsWith(` ${what}`));
  const script: Script = { ...PLAIN, job: { ...JOB, seconds: 60 } };
  let stood = 0;
  // The last of them goes on long after everything that it could judge has passed.
  for (const lasts of [4_000, 29_000, 31_000, 45_000, 3 * MINUTE, 15 * MINUTE]) for (let from = 500; from <= 20_000; from += 750) {
    const told = await live({ script, trouble: { still: { from, until: from + lasts } } });
    const where = `stood still at ${from} for ${lasts}`;
    whole(told, script, where);
    assert.deepEqual([told.runs.length, noted(told, 'has the run ended'), noted(told, 'waits no longer')], [1, false, false], where);
    if (noted(told, 'has stood still')) stood += 1;
  }
  assert.ok(stood > 100, `${stood}`);
  // A job that has no end of its own is still told to end, and a worker that says nothing more is ended half a minute after that.
  const cut = await twice({ script: LASTS, trouble: { still: { from: 20_000, until: 3 * MINUTE } } });
  whole(cut, LASTS, 'cut');
  assert.equal(cut.run.printed.at(-1)?.from, 'programs');
  const silent: Liar = async ({ ask }) => { await ask(message('ask', { form: 1 })); };
  const told = await twice({ trouble: { liar: silent, still: { from: 5_000, until: 50_000 } } });
  whole(told, PLAIN, 'silent');
  const ended = momentOf(told.journal.find((line) => line.endsWith(' has the run ended')) as string);
  assert.ok(ended >= 80_000 && ended <= 82_000, `it was ended at ${ended}`);
});

test('a run is watched until it is over, also while no door can be opened', async () => {
  const all = Array.from({ length: 2_000 }, (_, at) => at);
  const steps = (await live({})).steps.receivers[0] as number;
  const late = await twice({ trouble: { doors: [1, 2, 3] } });
  whole(late, PLAIN, 'the first three');
  assert.equal(late.runs.length, 1, 'nobody had got the run, so it can still go out');
  for (let at = 3; at <= steps; at += 3) {
    const told = await live({ trouble: { receivers: [at], doors: [2, 3, 4, 5, 6, 7] } });
    whole(told, PLAIN, `vanished at ${at}, and then no door`);
    assert.equal(starts(told), 1);
  }
  const never = await twice({ script: LASTS, trouble: { receivers: [40], doors: all.slice(2) } });
  assert.ok(starts(never) === 1);
  const last = beganAt(never) + LASTS_FOR + MINUTE;
  assert.deepEqual([never.result, never.runs.length, never.left], ['worker-gone', 1, false]);
  const ended = momentOf(never.journal.find((line) => line.endsWith(' worker 1 is gone')) as string);
  assert.ok(ended >= last && ended <= last + 5_000, `it was ended at ${ended}`);
  const nobody = await twice({ script: LASTS, trouble: { doors: all } });
  assert.deepEqual([nobody.result, nobody.runs.length, nobody.run.progress?.given ?? false], ['worker-gone', 1, false]);
  assert.ok(nobody.took >= LASTS_FOR && nobody.took <= LASTS_FOR + MINUTE + 5_000, `it took ${nobody.took}`);
});

test('a write that took a part is no write', async () => {
  const writes = (await live({})).journal.filter((line) => / (writes|keeps|notes) /.test(line)).length + 10;
  for (let at = 1; at <= writes; at += 1) {
    const told = await live({ trouble: { partly: [at, at + 2] } });
    whole(told, PLAIN, `a part of write ${at}`);
    assert.equal(told.runs.length, 1);
  }
});

test('a worker that says something wrong hears once that it may leave, and is ended half a minute later', async () => {
  endedBy(await twice({ trouble: { liar: LIARS['says something wrong each time it is asked'] as Liar } }), 31_000, 'wrong');
});

test('a worker that stays after its whole result is ended half a minute later, and the result counts', async () => {
  const told = await twice({ trouble: { liar: stays } });
  assert.deepEqual([told.result, told.runs.length, told.left], ['whole', 1, false]);
  const ended = momentOf(told.journal.find((line) => line.endsWith(' worker 1 is gone')) as string);
  assert.ok(ended >= 31_000 && ended <= 33_000, `it was ended at ${ended}`);
});

test('a command that was over, when nobody could keep it, makes the run lost and not late', async () => {
  // It says so once, just when the disk is full, and then falls silent until its limit has passed. Or it says so when it is told to end.
  const script: Script = { ...PLAIN, job: { ...JOB, seconds: 20 } };
  for (const [atEnd, write] of [[false, 4], [true, 5]] as const) {
    const told = await twice({ script, trouble: { liar: isOverOnce(atEnd), full: [write] } });
    whole(told, script, 'the second run');
    assert.deepEqual([told.runs.length, told.runs[0]?.progress?.over, told.runs[0]?.progress?.by, told.runs[0]?.progress?.ending], [2, 'worker-gone', null, atEnd]);
    assert.ok(momentOf(told.journal.find((line) => / starts the job again as /.test(line)) as string) > 25_000);
  }
});
