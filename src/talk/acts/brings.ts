import type { Bell } from '../../shared/domain/bell.ts';
import type { Mark } from '../../shared/domain/texts.ts';
import { partsOf, type Lies } from '../../shared/domain/together.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import type { Shelf } from '../../shared/ports/shelf.ts';
import { follows } from '../domain/output.ts';
import type { Files } from '../domain/told.ts';
import type { Brought } from '../forms/taken.ts';
import { outputOf } from './last.ts';
import type { ToQueue } from './to-queue.ts';

const filesOf = (run: Mark) => `runs/${run}/files`;
/** Where the bytes of one message lie on the shelf, which begins with the file of this number and has so many in all. */
export const fileOf = (run: Mark, nth: number, all = 1) => `${filesOf(run)}/${nth}${all > 1 ? `-${all}` : ''}`;
/** One file of a run, wherever it lies there. */
export const fileOn = (shelf: Pick<Shelf, 'get'>, run: Mark, nth: number, lies?: Lies) => shelf.get(lies ? fileOf(run, lies.first, lies.all) : fileOf(run, nth), lies);

const SECOND = 1_000;
/** So long after a refusal that may pass the same is asked again. */
export const LATER = 5 * SECOND;
/** The queue answers a question about output within so long, also when there is none. */
const ANSWERS_WITHIN = 20 * SECOND;
/** Output that cannot come for so long is said to the person. A queue that only begins again takes less. */
export const LATE_AFTER = 10 * SECOND;

/** A job that waits for a run. */
export type Waits = {
  readonly mark: Mark; readonly news: Bell;
  /** Its output cannot come from the other computer. */
  late: boolean;
  /** It was taken back because its output would fill the disk here. */
  readonly full: boolean;
};
type Last = 'whole' | 'as it is';
/** What one job still wants of a run. */
export type Pull = {
  readonly run: Mark; readonly files: Promise<Files | null>;
  /** The queue had given its computer up, and nobody has said that the job is over. Its computer may come back with the same run. */
  readonly broke: boolean;
  /** The queue itself has less of the output than the job has printed. */
  readonly isShort: boolean;
  /** The job is over, and wants only what there is until the end, or right now. */
  ends(last: Last): void;
  stops(): void;
};
type Wish = { readonly one: Waits; last: Last | null; isStopped: boolean; done(files: Files | null, how?: Pick<Pull, 'isShort' | 'broke'>): void };
export type Came = Brought & { readonly nth: number };

export type Brings = {
  /** Its output, piece by piece, until its end is known. */
  output(one: Waits, run: Mark): Pull;
  /** Its files, onto the shelf. They stay there until `lets`. */
  files(one: Waits, run: Mark, count: number): Promise<readonly Came[] | 'no room'>;
  /** Nobody here waits for this run any more. */
  lets(run: Mark): void;
  /** Takes the files of a run away, and with `all` its output too. Whoever asks for it meanwhile waits until that is done. `false`: something of it is still on its way here. */
  drops(run: Mark, all: boolean): Promise<boolean>;
};
export type AroundBrings = {
  readonly queue: ToQueue; readonly shelf: Shelf; readonly clock: Clock;
  /** Whether there is hardly any room left for output here. */
  isFull(): Promise<boolean>;
  /** The output of this job would fill the disk here. */
  fills(one: Waits): void;
};

/** Brings here what runs on other computers print and make, once for each run. Two that fetched the same would lay it twice into one file. */
export function newBrings({ queue, shelf, clock, isFull, fills }: AroundBrings): Brings {
  const rest = (ms: number) => new Promise<void>((resolve) => { clock.ring(ms, resolve); });
  const outputs = new Map<Mark, Set<Wish>>();
  const files = new Map<Mark, Promise<readonly Came[] | 'no room'>>();
  let cleared: Promise<void> = Promise.resolve();

  async function fetches(run: Mark, wishes: Set<Wish>): Promise<void> {
    await cleared;
    let calm: (() => void) | null = null;
    const isLate = (late: boolean) => { for (const { one, isStopped } of wishes) if (!isStopped && one.late !== late) { one.late = late; one.news.ring(); } };
    const leaves = (wish: Wish, ...how: Parameters<Wish['done']>) => { wishes.delete(wish); wish.done(...how); };
    for (;;) {
      for (const wish of wishes) if (wish.isStopped || (wish.one.full && wish.last === 'as it is')) leaves(wish, null);
      if (!wishes.size) { calm?.(); outputs.delete(run); return; }
      const asks = [...wishes].find(({ one, last }) => !one.full || last);
      if (!asks) { await rest(SECOND); continue; }
      const at = await shelf.length(outputOf(run));
      const asked = clock.awake();
      const said = await queue.outputDown({ mark: asks.one.mark, run, at });
      if (said === 'no answer') {
        calm ??= clock.ring(LATE_AFTER - Math.max(0, Math.min(LATE_AFTER, clock.awake() - asked - ANSWERS_WITHIN)), () => isLate(true));
        await rest(SECOND);
        continue;
      }
      calm?.();
      calm = null;
      isLate(false);
      if ('refused' in said || said.what === 'nothing yet') {
        if (asks.last === 'as it is') { leaves(asks, null); continue; }
        if ('refused' in said && asks.last) { leaves(asks, null, { isShort: true, broke: false }); continue; }
        if ('refused' in said) await rest(SECOND);
        continue;
      }
      if (said.what === 'end') { leaves(asks, said.files, { isShort: at !== said.printed, broke: !said.files && !asks.last }); continue; }
      const fresh = follows(at, said.at, said.bytes.length);
      if (fresh === 'gap') { await rest(SECOND); continue; }
      const isShort = await isFull();
      const how = await shelf.add(outputOf(run), said.from, said.bytes.subarray(fresh.skip));
      if (isShort || how === 'no room') for (const { one, last } of wishes) if (!last) fills(one);
      if (how === 'no room') { await rest(LATER); continue; }
      for (const { one } of wishes) one.news.ring();
    }
  }

  async function fetched({ mark }: Waits, run: Mark, count: number): Promise<readonly Came[] | 'no room'> {
    await cleared;
    const came: Came[] = [];
    for (let nth = 0; nth < count;) {
      const said = await queue.fileDown({ mark, run, nth, several: true });
      if (said === 'no answer') { await rest(SECOND); continue; }
      const parts = 'refused' in said ? undefined : partsOf(said.file, said.file.also ?? [], said.bytes.size);
      if (parts && !('refused' in said)) {
        const how = await shelf.put(fileOf(run, nth, parts.length), said.bytes);
        if (how === 'no room') return how;
        if (how === 'gone') { await rest(SECOND); continue; }
        for (const [index, { name, length, runs, at, size }] of parts.entries()) came.push({ name, length, runs, nth: nth + index, lies: { first: nth, all: parts.length, at, size } });
      }
      nth += parts?.length ?? 1;
    }
    return came;
  }

  return {
    output(one, run) {
      const { promise, resolve } = Promise.withResolvers<Files | null>();
      let how: Pick<Pull, 'isShort' | 'broke'> = { isShort: false, broke: false };
      const wish: Wish = { one, last: null, isStopped: false, done(files, its = how) { how = its; resolve(files); } };
      one.late = false;
      const wishes = outputs.get(run);
      if (wishes) wishes.add(wish);
      else { const first = new Set([wish]); outputs.set(run, first); void fetches(run, first); }
      return {
        run, files: promise, get broke() { return how.broke; }, get isShort() { return how.isShort; },
        ends(last) { wish.last = last; },
        stops() { wish.isStopped = true; },
      };
    },
    files(one, run, count) {
      const its = files.get(run) ?? fetched(one, run, count);
      files.set(run, its);
      return its;
    },
    lets(run) { if (files.delete(run)) cleared = cleared.then(() => shelf.drop(filesOf(run))); },
    async drops(run, all) {
      if (outputs.has(run) || files.has(run)) return false;
      await (cleared = cleared.then(() => shelf.drop(all ? `runs/${run}` : filesOf(run))));
      return true;
    },
  };
}
