// The invented worker: what a worker has to do so that nothing is lost, without a real program, file or repository behind it.
import { calls, FORM, mayGo, type Calls, type End, type Files, type From, type Job, type Lost, type Report } from '../../src/passage/offers.ts';
import { isCommitNumber, isFileName, type Mark } from '../../src/shared/domain/texts.ts';
import { given, type Script } from '../worlds/one-job.ts';
import { inventedBytes, lookedAt } from './bytes.ts';
import type { Clock } from './clock.ts';
import { heldBy, type Life } from './life.ts';

const EVERY = 5_000;
/** A worker that nobody asks waits so much longer than its job may take. */
const ALONE = 600_000;
const PIECE = 60_000;

/** What of the outside a worker has in this world. */
export type Around = {
  readonly script: Script; readonly clock: Clock;
  /** Hangs a door for whoever comes to this run. */
  hang(run: Mark, life: Life, comes: (end: End) => void): void;
  /** Knocks there. */
  knock(run: Mark): End | undefined;
  /** The copies that somebody has, on a computer with one for each folder. */
  readonly copies?: Set<Mark>;
  /** The job as it has heard it. */
  hears?(job: Job): void;
  /** What the programs of the job have really done. The judge reads it. */
  really(what: { readonly from: From; readonly bytes: Uint8Array } | 'began'): void;
};

/** One worker, from the moment the system has started it on a connection. */
export async function worker(life: Life, end: End, around: Around): Promise<void> {
  const link = calls(end);
  const asked = await link.ask({ form: around.script.speaks ?? FORM });
  if (typeof asked !== 'string' && asked.do === 'pass-on') {
    const old = await life.step(() => around.knock(asked.run));
    if (old) await passedOn(end, heldBy(life, old));
  }
  if (typeof asked !== 'string' && asked.do === 'run') { around.hears?.(asked); await atWork(life, link, end, asked.run, asked.seconds, around, asked.copy); }
  life.end();
}

/** One that a command has started. It waits at its door until a receiver has said the job. */
export async function waiting(life: Life, hang: (comes: (end: End) => void) => () => void, { really, ...around }: Omit<Around, 'really'> & { really(run: Mark): Around['really'] }): Promise<void> {
  const came: End[] = [];
  let wake = () => {};
  const shuts = await life.step(() => hang((end) => { came.push(end); wake(); }));
  for (;;) {
    const next = came.shift();
    if (!next) { await life.step(() => came.length ? undefined : new Promise<void>((resolve) => { wake = resolve; })); continue; }
    const end = heldBy(life, next);
    const link = calls(end);
    const asked = await link.ask({ form: around.script.speaks ?? FORM });
    if (typeof asked === 'string') { end.close(); continue; }
    shuts();
    for (const one of came) one.close();
    if (asked.do === 'run') { around.hears?.(asked); await atWork(life, link, end, asked.run, asked.seconds, { ...around, really: really(asked.run) }); }
    life.end();
    return;
  }
}

/** Only copies bytes, both ways, until one side is gone. */
async function passedOn(one: End, other: End) {
  const copy = async (from: End, to: End) => {
    for (;;) {
      const piece = await from.some(PIECE);
      if (piece === 'gone' || await to.write(piece) === 'gone') { from.close(); to.close(); return; }
    }
  };
  await Promise.all([copy(one, other), copy(other, one)]);
}

async function atWork(life: Life, first: Calls, firstEnd: End, run: Mark, seconds: number, around: Around, copy: Mark | null = null) {
  const { script, clock, copies } = around;
  const isTaken = script.oneCopy === true && copy !== null && copies?.has(copy) === true;
  if (script.oneCopy && copy !== null && !isTaken) { copies?.add(copy); life.atEnd(() => copies?.delete(copy)); }
  let link = first;
  let end = firstEnd;
  let next: End | undefined;
  let came = () => {};
  around.hang(run, life, (one) => { next?.close(); next = heldBy(life, one); end.close(); came(); });

  const printed: { from: From; bytes: Uint8Array; at: number }[] = [];
  let [all, reported, ends, stops] = [0, 0, false, false];
  function print(from: From, text: string) {
    const bytes = new TextEncoder().encode(text);
    if (!bytes.length) return;
    around.really({ from, bytes });
    printed.push({ from, bytes, at: all });
    all += bytes.length;
  }

  /** Waits for whoever comes to the door, and learns how much of the output is kept. */
  async function again() {
    for (;;) {
      if (!next) {
        const goesHome = clock.ring(clock.now() + seconds * 1_000 + ALONE, () => life.end());
        await life.step(() => next ? undefined : new Promise<void>((resolve) => { came = resolve; }));
        goesHome();
      }
      if (!next) continue;
      end = next;
      next = undefined;
      link = calls(end);
      const heard = await link.ask({ form: around.script.speaks ?? FORM, run });
      if (typeof heard === 'string') continue;
      if (heard.do === 'go-on') { reported = heard.at; return; }
      stops = true;
      return;
    }
  }
  /** Says a call until its answer has come. What it says is made anew each time, because more may be kept by then. */
  async function said<T extends { readonly do: string }>(make: () => Promise<T | Lost>): Promise<T | undefined> {
    while (!stops) {
      const heard = await make();
      if (typeof heard === 'string') { await again(); continue; }
      if (heard.do === 'leave') stops = true;
      if (heard.do === 'end') ends = true;
      return heard;
    }
    return undefined;
  }
  const report = (make: () => Report) => said(async () => {
    const piece = make();
    const heard = await link.report(piece);
    if (typeof heard !== 'string' && piece.what === 'printed') reported = piece.at + piece.bytes.size;
    return heard;
  });
  /** The next piece that is not reported, or a sign of life. */
  function owed(): Report {
    const one = printed.find(({ at, bytes }) => at + bytes.length > reported);
    if (!one) return { what: 'nothing' };
    const bytes = one.bytes.subarray(reported - one.at, reported - one.at + PIECE);
    return { what: 'printed', from: one.from, at: reported, bytes: { size: bytes.length, async *pieces() { yield bytes; } } };
  }
  const tell = async () => { while (reported < all && !stops) await report(owed); };
  const rest = async (ms: number) => {
    for (let until = clock.now() + ms; clock.now() < until && !stops && !ends;) {
      await life.step(() => clock.until(Math.min(until, clock.now() + EVERY)));
      await report(owed);
    }
  };
  const fetched = async (what: 'code' | 'packages', key: number) => {
    await said(async () => {
      const heard = await link.fetch(what === 'code' ? { what, has: [given(isCommitNumber, '9'.repeat(40))] } : { what });
      if (typeof heard === 'string' || heard.do === 'leave') return heard;
      const how = await lookedAt(key, heard.bytes);
      if (how === 'other bytes') throw new Error(`the ${what} came with other bytes`);
      return how === 'gone' ? how : heard;
    });
  };

  /** Everything up to `begin`; whether the command may start. */
  async function ready(): Promise<boolean> {
    if (isTaken) { await said(() => link.place({ ready: false, why: 'no-room', taken: true })); return false; }
    if (script.job.code) await fetched('code', 1);
    if (script.job.packages && !stops) await fetched('packages', 2);
    if (script.job.prepare && !stops) { print('prepare', script.prepares.prints); await rest(script.prepares.rest); await tell(); }
    if (ends || stops) return false;
    if (script.notReady) { const why = script.notReady; await said(() => link.place({ ready: false, why })); return false; }
    if (script.prepares.exit) { await said(() => link.place({ ready: false, why: 'did-not-prepare', exit: script.prepares.exit })); return false; }
    for (;;) {
      const heard = await said(() => link.place({ ready: true }));
      if (heard?.do !== 'wait') return heard?.do === 'begin';
      await rest(1_000);
      if (ends || stops) return false;
    }
  }

  /** Whether it was told to end while something of the job still ran. A command that has done all its steps has ended by itself. */
  let isCut = true;
  if (await ready()) {
    around.really('began');
    isCut = false;
    for (const step of script.steps) {
      if (ends || stops) { isCut = true; break; }
      if ('print' in step) print(step.print, step.text);
      else if ('container' in step) await report(() => ({ what: 'container', number: step.container }));
      else { const until = clock.now() + step.rest; await rest(step.rest); isCut = clock.now() < until; }
      if ('print' in step) await tell();
    }
  }
  if (stops) return;
  if (isCut) print('programs', script.left);
  await tell();
  await report(() => ({ what: 'over', by: isCut ? 'cut' : 'itself' }));
  for (const until = clock.now() + (script.tidies ?? 0); clock.now() < until && !stops;) {
    await life.step(() => clock.until(Math.min(until, clock.now() + EVERY)));
    await report(owed);
  }
  const files: Files[] = script.made.map(({ name, packed, length, runs }, at) => ({ name: given(isFileName, name), length, runs, bytes: inventedBytes(10 + at, packed) }));
  if (script.packs) { await life.step(() => clock.until(clock.now() + (script.packs as number))); await report(owed); }
  const how = script.noRoom ? 'no-room' : mayGo(files) ? files.length : 'too-large';
  await report(() => ({ what: 'ended', exit: script.exit, files: how }));
  for (let rest = typeof how === 'number' ? files : []; rest.length && !stops;) {
    let count = 0;
    await said(() => { count = link.together(rest); return link.files(...rest.slice(0, count) as [Files, ...Files[]]); });
    rest = rest.slice(count);
  }
}
