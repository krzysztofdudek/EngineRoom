import { answer, outputGone, workerGone, written, type End, type Heard, type Job, type Keeps, type Kept } from '../../passage/offers.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { endsAt, lastFor, overOf, SPEAKS, speaksBy, type RunOver, type Watched, type Watching, type Wish } from '../domain/watch.ts';

/** What starts the workers of one run, and what the system says of them. Nothing here is asked of a job. */
export type Opens = {
  /** Starts a worker and gives the other end of its connection. `nobody`: only somebody else could start it, and it is not there. */
  open(): Promise<End | 'nobody' | 'could not ask'>;
  /** Whether a program of the run is left, and whether somebody has the system hold it still. */
  runs(): Promise<'yes' | 'frozen' | 'no' | 'could not ask'>;
  /** Ends every program of the run. It can take a while, and it can fail: only `runs` says what came of it. */
  end(): Promise<unknown>;
};
/** Where the run is kept, and what the line and the code answer. */
export type Holds = Pick<Keeps, 'output' | 'cut' | 'file' | 'container' | 'fetched' | 'place'> & {
  /** In one move, before anybody hears of it. */
  keep(run: Watched): Promise<'kept' | 'not kept'>;
  /** Asked again and again, so a wish stays until the run is over. */
  wish(): Wish | null;
  /** Somebody had the system hold it still, and nobody can say of that time what it did. Said again and again meanwhile. */
  thawed?(): void;
  /** What happened, for whoever reads the log of this program. */
  notes?(what: Noted): void;
};
/** Beside what this program did, how each connection ended. */
export type Noted = Heard['how'] | 'cannot-open' | 'stood-still' | 'waits-no-longer' | 'ended-as-silent' | 'nobody-at-the-door' | 'nobody-waits';

/** How often it looks, and how long it waits before it opens a door again. */
const AGAIN = 1_000;
/** So often a new worker may find nobody at the door of the old one, while programs of the job are left. */
const NOBODY = 3;

/**
 * From the moment in which a place is kept until nothing of the run is left: opens the door, keeps what the worker says, and has
 * the run ended when nobody waits for it any more. `known` is what was kept of it, so a new program goes on where the last one was.
 */
export async function watch(job: Job, known: Watched, holds: Holds, opens: Opens, clock: Clock): Promise<RunOver> {
  // A sleep counts for nobody, and a clock that jumps ends no job.
  const [from, awake] = [clock.now(), clock.awake()];
  /** For so long the run was frozen. It counts for nobody either. */
  let frozen = 0;
  const now = () => from + clock.awake() - awake - frozen;
  const until = (after: number) => new Promise<void>((resolve) => { clock.ring(after, resolve); });
  const notes = holds.notes ?? (() => {});
  /** `kept` is what is on the disk, and `run` what this program knows beside it. */
  let [run, kept] = [known, known.progress];
  let watching: Watching = { back: from, refused: false, emptied: null, waits: null };
  const tell = <T>(how: T): T => { if (how === 'not kept') watching = { ...watching, refused: true }; return how; };
  const last = () => { run = { ...run, ends: endsAt(run, holds.wish(), job.seconds, now()) }; return lastFor(run, watching); };
  async function progress({ form: _, ...said }: Kept) {
    if (said.begun !== null) run = { ...run, began: run.began ?? now() };
    if (said.by !== null) run = { ...run, over: run.over ?? { by: said.by, at: now() } };
    const next = { ...run, progress: said };
    const how = tell(await holds.keep(next));
    if (how === 'kept') [run, kept] = [next, said];
    return how;
  }
  const keeps: Keeps = {
    output: async (printed) => tell(await holds.output(printed)),
    cut: async (at) => tell(await holds.cut(at)),
    file: async (file, parts) => tell(await holds.file(file, parts)),
    container: async (number) => tell(await holds.container(number)),
    progress, fetched: holds.fetched,
    async place() {
      if (!run.inLine) { run = { ...run, inLine: true }; tell(await holds.keep(run)); }
      return holds.place();
    },
    goesOn: () => { last(); return run.ends ? 'end' : 'go-on'; },
  };

  let [open, lines]: [End | undefined, number] = [undefined, 0];
  /** The worker has its turn while something is read here, so then its silence counts. */
  function watched(end: End): End {
    function inTime<T>(read: Promise<T>): Promise<T> {
      watching = { ...watching, waits: now() };
      return read.then((heard) => { watching = { ...watching, waits: null }; return heard; });
    }
    return {
      ...end,
      line: (most) => inTime(end.line(most)).then((heard) => { if (heard !== 'gone') lines += 1; return heard; }),
      some: (most) => inTime(end.some(most)),
    };
  }

  /** One order at a time. One that is still under way when the next run begins would end that one too. */
  let order: Promise<unknown> | undefined;
  const end = () => order ??= opens.end().finally(() => { order = undefined; });
  let calm = () => {};
  let looked = from;
  /** Whoever is frozen says nothing, so only a silent worker is asked for. Its time goes on where it spoke last. A run that nobody wants is not waited for. */
  async function thaws(waits: number) {
    if (run.ends?.why === 'withdrawn' || run.ends?.why === 'last-resort' || await opens.runs() !== 'frozen' || watching.waits !== waits) return;
    frozen += now() - waits;
    looked = waits;
    holds.thawed?.();
  }
  /** Everything that ends a run without its worker stands here, and first asks whether this program itself was away. */
  function looks() {
    const at = now();
    if (at - looked > SPEAKS) { notes('stood-still'); watching = { ...watching, back: at }; }
    looked = at;
    if (at >= last()) { notes('waits-no-longer'); void end(); open?.close(); }
    else if (watching.waits !== null && at >= speaksBy(run, watching, watching.waits)) { notes('ended-as-silent'); void end(); watching = { ...watching, waits: at }; }
    else if (watching.waits !== null && at - watching.waits > SPEAKS) void thaws(watching.waits);
    calm = clock.ring(AGAIN, looks);
  }
  calm = clock.ring(AGAIN, looks);

  /** Nothing of the run is left. What lies there of its output and was not counted goes now, because nobody comes back to do it. */
  async function lost() {
    const cut = await keeps.cut(kept.at);
    const gone = cut === 'lacks' ? outputGone(kept) : workerGone(kept);
    return cut !== 'not kept' && (gone === kept || await progress(written(gone)) === 'kept');
  }
  let nobody = 0;
  for (;;) {
    if (kept.over) watching = { ...watching, emptied: watching.emptied ?? now() };
    let how: Heard['how'] | undefined;
    if (now() < last() && !(kept.over && await opens.runs() === 'no')) {
      const end = await opens.open();
      if (end === 'could not ask') { notes('cannot-open'); how = 'stopped'; }
      else if (end === 'nobody') notes('nobody-waits');
      else {
        [open, lines] = [end, 0];
        ({ how } = await answer(watched(end), job, kept, keeps));
        open = undefined;
        notes(how);
      }
    }
    // Its old worker was ended, and only programs of the job are left in the group.
    nobody = how === 'gone' && kept.given && lines === 1 ? nobody + 1 : 0;
    if (nobody === NOBODY) notes('nobody-at-the-door');
    if (kept.over === 'worker-gone' || nobody >= NOBODY || now() >= last()) await end();
    if (how === 'over') watching = { ...watching, emptied: watching.emptied ?? now() };
    // Once it is over the worker goes by itself, and `looks` has it ended when it does not.
    let left: boolean;
    do { await until(AGAIN); left = await opens.runs() !== 'no'; } while (left && how === 'over');
    if (left) continue;
    // Nobody has got the run, because it could not be kept or no worker came. It can still go out.
    if (!kept.over && how === 'stopped' && !kept.given && now() < last()) continue;
    if (!await lost()) continue;
    const over = overOf({ ...run, progress: kept });
    if (!over) continue;
    await order;
    calm();
    return over;
  }
}
