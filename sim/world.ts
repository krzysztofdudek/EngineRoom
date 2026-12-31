import type { End, From, Kept } from '../src/passage/offers.ts';
import { settled } from './pace.ts';
import { invented, inventedDoors } from './ports/passage/end.ts';
import { chanceOf, piecesOf } from './things/chance.ts';
import { inventedClock, stoppedClock } from './things/clock.ts';
import { heldBy, lifeOf, type Life } from './things/life.ts';
import { lying, type Lie } from './things/liar.ts';
import { saysOf, type Liar } from './things/liars.ts';
import { newDisk, type Disk, type Run } from './things/line.ts';
import { receiver } from './things/receiver.ts';
import { worker, type Around } from './things/worker.ts';
import { PLAIN, type Script } from './worlds/one-job.ts';

/** What goes wrong in a world. A step is anything that a program does outside itself. */
export type Trouble = {
  /** The step at which each receiver vanishes, the first one first. A new one starts a moment later, or after `away`. */
  readonly receivers?: readonly number[];
  /** For how long nobody starts another receiver. */
  readonly away?: number;
  /** The same for each worker that the door of the system starts. */
  readonly workers?: readonly number[];
  /** After so many receivers nobody starts another. */
  readonly receiversAtMost?: number;
  readonly lie?: Lie;
  /** The first worker is this one. */
  readonly liar?: Liar;
  /** After so many receivers have vanished, the last piece of the output is not there any more. */
  readonly tornAfter?: number;
  /** How long `end-jobs` takes, and how often it fails before it ends anything. */
  readonly endJobs?: { readonly takes: number; readonly fails: number };
  /** Which writes find the disk full, counted from 1. */
  readonly full?: readonly number[];
  /** Which of them take only a part of what they are given. */
  readonly partly?: readonly number[];
  /** Which tries to open the door fail, counted from 1. */
  readonly doors?: readonly number[];
  /** From when to when every receiver stands still. */
  readonly still?: { readonly from: number; readonly until: number };
};
/** Other workers than the invented one, and what of their programs the system shows. */
export type Workers = {
  start(life: Life, end: End, around: Around): Promise<void>;
  runs(): boolean;
  endAll(): void;
};
export type Ask = { readonly seed?: number; readonly script?: Script; readonly trouble?: Trouble; readonly workers?: Workers };

type Printed = readonly { readonly from: From; readonly bytes: Uint8Array }[];
/** What is kept of a run, and beside it what its programs have really done. */
export type Lived = Pick<Run, 'name' | 'files' | 'containers'> & { readonly progress: Kept | null; readonly printed: Printed; readonly really: { printed: Printed; began: number } };
export type Told = {
  readonly journal: readonly string[]; readonly result: Disk['result'];
  /** The runs of the job, the last one last, and that one once more. */
  readonly runs: readonly Lived[]; readonly run: Lived;
  readonly steps: { readonly receivers: readonly number[]; readonly workers: readonly number[] };
  /** What the lying worker said in place of the truth. */
  readonly lied: readonly string[];
  /** Whether a program of the run was left at the end. */
  readonly left: boolean;
  readonly took: number;
};

const LONGEST = 100 * 3_600_000;
const RESTART = 2_000;

const INVENTED: Workers = { start: worker, runs: () => false, endAll() {} };

/** Lives through one job, and holds the world to what must always be true. */
export async function live({ seed = 1, script = PLAIN, trouble = {}, workers: others = INVENTED }: Ask): Promise<Told> {
  const chance = chanceOf(seed);
  const invents = others === INVENTED;
  const clock = inventedClock();
  const disk = newDisk();
  const journal: string[] = [];
  const note = (who: string, what: string) => { journal.push(`${clock.now()} ${who} ${what}`); };
  const [receivers, workers]: [Life[], Life[]] = [[], []];
  let [writes, over, ended] = [0, false, 0];
  const really = new Map<string, Lived['really']>();
  const did = (run: string) => really.get(run) ?? { printed: [], began: 0 };
  const lied: string[] = [];
  let broken: string | undefined;
  const cut = piecesOf(chance);
  const doors = inventedDoors(cut);
  const atWork = new Map<string, Life>();
  /** A fault in a program ends the world. */
  const faults: unknown[] = [];
  const goes = (program: Promise<void>) => { program.catch((error: unknown) => { faults.push(error); }); };

  function around(own: Life): Around {
    let mine: Lived['really'] = { printed: [], began: 0 };
    return {
      script, clock,
      hang(run, life, comes) {
        if ([...atWork.values()].some((one) => one.alive())) broken ??= 'two workers are at work on one job';
        if (atWork.has(run)) broken ??= `${run} went out twice`;
        atWork.set(run, life);
        life.atEnd(doors.open(run, comes));
        really.set(run, mine);
        note(own.name, `is at work on ${run}`);
      },
      knock: doors.knocked,
      really(what) { if (what === 'began') { mine.began += 1; note(own.name, 'starts the command'); } else mine.printed = [...mine.printed, what]; },
    };
  }
  let [liar, doorsOpened] = [undefined as Life | undefined, 0];
  let tries = 0;
  function open(): End | 'cannot open' {
    tries += 1;
    if (trouble.doors?.includes(tries)) return 'cannot open';
    const [mine, theirs] = invented(cut);
    doorsOpened += 1;
    note(`receiver ${receivers.length}`, 'opens the door');
    if (trouble.liar && (!liar || liar.alive())) {
      if (!liar) { liar = lifeOf('worker 1'); workers.push(liar); liar.atEnd(() => note('worker 1', 'is gone')); }
      goes(trouble.liar(saysOf(heldBy(liar, theirs), clock), doorsOpened));
      return mine;
    }
    const life = lifeOf(`worker ${workers.length + 1}`, trouble.workers?.[workers.length]);
    workers.push(life);
    life.atEnd(() => note(life.name, 'is gone'));
    const end = heldBy(life, theirs);
    goes(others.start(life, trouble.lie && workers.length === 1 ? lying(end, trouble.lie, (said) => { lied.push(said); note(life.name, 'lies'); }) : end, around(life)));
    return mine;
  }
  const alive = () => workers.some((one) => one.alive()) || others.runs();
  function start() {
    if (over || receivers.length >= (trouble.receiversAtMost ?? Infinity)) return;
    const { still } = trouble;
    // Its alarms ring before it hears what came meanwhile. So does a real program that was stopped.
    const stands = still && (() => clock.now() >= still.from && clock.now() < still.until ? clock.until(still.until).then(() => clock.until(still.until)) : undefined);
    const life = lifeOf(`receiver ${receivers.length + 1}`, trouble.receivers?.[receivers.length], stands);
    receivers.push(life);
    life.atEnd(() => { if (!over) { note(life.name, 'is gone'); if (receivers.length === trouble.tornAfter) disk.runs.at(-1)?.output.pop(); clock.ring(clock.now() + (trouble.away ?? RESTART), start); } });
    goes(receiver(life, {
      script, clock: still ? stoppedClock(clock, still) : clock, disk, open, runs: alive,
      async endJobs() {
        const nth = ended += 1;
        if (trouble.endJobs) await clock.until(clock.now() + trouble.endJobs.takes);
        if (nth > (trouble.endJobs?.fails ?? 0)) { for (const one of workers) one.end(); others.endAll(); }
        else note('the system', 'could not end the jobs');
      },
      room: () => { writes += 1; return trouble.full?.includes(writes) ? 'none' : trouble.partly?.includes(writes) ? 'a part' : 'all'; },
      said(what) { note(life.name, what); if (what.startsWith('keeps')) broken ??= held(disk.runs.at(-1) as Run, did, trouble.tornAfter !== undefined, invents ? flat : ofTheJob); },
    }).then(() => { over = true; note(life.name, `has the result ${disk.result}`); life.end(); }));
  }
  start();
  for (;;) {
    await settled();
    if (faults.length) throw faults[0];
    if (broken) throw new Error(`${broken}\nseed ${seed}\n${journal.join('\n')}`);
    if (!clock.next()) break;
    if (clock.now() > LONGEST) throw new Error(`the world does not end\nseed ${seed}\n${journal.slice(-40).join('\n')}`);
  }
  const runs = disk.runs.map((run): Lived => ({ name: run.name, progress: kept(run), printed: run.output, files: run.files, containers: run.containers, really: did(run.name) }));
  return { journal, result: disk.result, runs, run: runs.at(-1) as Lived, steps: { receivers: receivers.map((one) => one.steps()), workers: workers.map((one) => one.steps()) }, lied, left: alive(), took: clock.now() };
}

/** What was printed as one row of bytes, and beside it where each came from. */
export function flat(printed: Printed): { readonly bytes: Uint8Array; readonly from: Uint8Array } {
  const size = printed.reduce((sum, { bytes }) => sum + bytes.length, 0);
  const [bytes, from] = [new Uint8Array(size), new Uint8Array(size)];
  let at = 0;
  for (const piece of printed) { bytes.set(piece.bytes, at); from.fill(piece.from.charCodeAt(0), at, at += piece.bytes.length); }
  return { bytes, from };
}

/** Without the names of programs and files, which the worker writes and not the job. */
export const ofTheJob = (printed: Printed) => flat(printed.filter(({ from }) => from !== 'programs' && from !== 'files'));

/** It looks at what lies there, and never asks the code that is judged. */
const kept = ({ state }: Run) => state === null ? null : JSON.parse(state) as Kept;

/** What must be true whenever something was kept. */
function held(run: Run, did: (run: string) => Lived['really'], torn: boolean, seen: typeof flat): string | undefined {
  const all = flat(run.output);
  const [size, counted] = [all.bytes.length, kept(run)?.at ?? 0];
  if (size !== counted && !(torn && size < counted)) return `${size} bytes of output are kept, and ${counted} are counted`;
  const [there, truth] = [seen === flat ? all : seen(run.output), seen(did(run.name).printed)];
  // Asked after every write, and nearly always the two are the same.
  if (Buffer.compare(there.bytes, truth.bytes.subarray(0, there.bytes.length)) === 0 && Buffer.compare(there.from, truth.from.subarray(0, there.from.length)) === 0) return undefined;
  const at = there.bytes.findIndex((byte, index) => byte !== truth.bytes[index] || there.from[index] !== truth.from[index]);
  return at < 0 ? undefined : `byte ${at} of the kept output is not what the job printed there`;
}
