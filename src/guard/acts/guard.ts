import { isCommandWord, isWholePath, type WholePath } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { forced, MOST, standing, typedAs, type Ending, type Seen, type Stands, type Tree } from '../domain/judge.ts';
import { wordsOf } from '../domain/kind.ts';
import { FORM, type How, type Kept, type Noted } from '../forms/kept.ts';
import type { Heavy } from '../ports/heavy.ts';

export type Parts = {
  readonly heavy: Heavy; readonly clock: Clock;
  readonly kept: Kept | undefined;
  keeps(what: Kept): Promise<boolean>;
  /** Whether the settings of the project name this command. It is asked once for each program, when that has used too much. */
  isNamed(folder: WholePath, words: readonly string[]): Promise<boolean>;
  /** What the line that hands a command in has to say of the system, when no settings name it. */
  readonly system: Noted['system'];
  /** The text for whoever reads the output of the command. */
  says(what: Noted): string;
  /** For the log: something in the guard itself has failed. */
  fault(error: unknown): void;
};
export type Guard = {
  now(): Kept;
  /** What it has ended of this session in the last minute, and could not say into the output. It is given out once. */
  unsaid(session: string): readonly Noted[];
  turn(how: How | null): Promise<'done' | 'not kept'>;
};

const [LOOKS_EVERY, LOOKS_AT_END] = [5_000, 250];
const NOTED_MOST = 20;
/** The programs of a run have half a minute to put something back, and whoever has typed it hears of its end only then. */
const UNSAID_FOR = 60_000;

/** Looks at the programs of this account while it is on, and ends a run that an agent has started beside the queue. */
export function guard({ heavy, clock, kept, keeps, isNamed, system, says, fault }: Parts): Guard {
  let now: Kept = kept ?? { form: FORM, how: null, noted: [] };
  let [goes, hasFailed] = [false, false];
  let endings: readonly Ending[] = [];
  let unsaid: readonly { readonly at: number; readonly sessions: readonly string[]; readonly noted: Noted }[] = [];
  const signals = () => now.how === 'on';
  const rest = (ms: number) => new Promise<void>((resolve) => { clock.ring(ms, resolve); });
  let turn: Promise<unknown> = Promise.resolve();
  /** One after the other, or what a person orders is lost behind what the guard notes. */
  function puts(changes: (now: Kept) => Kept): Promise<boolean> {
    const mine = turn.then(async () => {
      const next = changes(now);
      const isKept = await keeps(next);
      if (isKept) now = next;
      return isKept;
    });
    turn = mine.catch(() => { /* Whoever asked hears it, and the next one still gets its turn. */ });
    return mine;
  }

  async function looks(): Promise<void> {
    let trees: readonly Tree[] = [];
    const named = new Map<string, boolean>();
    const askedOf = ({ number, start, words }: Seen) => JSON.stringify([number, start, words]);
    async function isRun({ top, kind }: Stands): Promise<boolean> {
      if (!named.has(askedOf(top))) named.set(askedOf(top), isWholePath(top.folder) && await isNamed(top.folder, wordsOf(top.words)));
      return kind === 'run' || named.get(askedOf(top)) === true;
    }
    async function ends({ top, below, apart, tree, sessions }: Stands): Promise<boolean> {
      if (now.how === null) return false;
      const [typed, ended] = [typedAs(top), now.how === 'on'];
      const noted: Noted = {
        at: clock.now(), words: typed.words.filter(isCommandWord), cut: typed.cut, folder: isWholePath(top.folder) ? top.folder : null, seconds: Math.floor(tree.used / 1_000),
        ended, system: named.get(askedOf(top)) ? null : system,
      };
      if (!await puts((its) => ({ ...its, noted: [...its.noted, noted].slice(-NOTED_MOST) }))) return false;
      if (!ended) return true;
      const all = [top, ...below];
      if (signals() && !await heavy.says(top, says(noted))) unsaid = [...unsaid, { at: clock.awake(), sessions, noted }];
      for (const one of all) if (signals()) await heavy.end(one, 'ask');
      if (signals()) endings = [...endings, { at: clock.awake(), asked: all, apart }];
      return true;
    }

    for (let isFirst = true; now.how !== null || endings.length; await rest(endings.length ? LOOKS_AT_END : LOOKS_EVERY)) {
      try {
        const seen = await heavy.look();
        if (seen === 'could not ask') continue;
        const [before, left]: [readonly Ending[], Ending[]] = [endings, []];
        for (const one of before) {
          const due = forced(one, seen, clock.awake());
          for (const its of due ?? []) if (signals()) await heavy.end(its, 'force');
          if (due) left.push(one);
        }
        // Switching it off meanwhile has emptied the list.
        if (endings === before) endings = left;
        const all = standing(seen, trees, isFirst);
        const [next, done]: [Tree[], Set<number>] = [all.map(({ tree }) => tree), new Set()];
        // Before anything can fail: what ran before the guard began keeps what stood on its clock then.
        [trees, isFirst] = [next, false];
        for (const [at, one] of all.entries()) {
          const { tree, top, below, watches, shows } = one;
          const isOver = tree.used >= MOST && !watches && shows && !tree.told && !done.has(top.number) && now.how !== null && await isRun(one) && await ends(one);
          const told = tree.told || isOver;
          if (told) for (const { number } of below) done.add(number);
          next[at] = { ...tree, told };
        }
        for (const known of named.keys()) if (!all.some(({ top }) => askedOf(top) === known)) named.delete(known);
      } catch (error) {
        // The receiver has other work than the guard, and the next look may well go through.
        if (!hasFailed) fault(error);
        hasFailed = true;
      }
    }
    goes = false;
  }
  function begins(): void {
    if (goes || now.how === null) return;
    goes = true;
    void looks();
  }
  begins();
  return {
    now: () => now,
    unsaid(session) {
      const fresh = unsaid.filter(({ at }) => clock.awake() - at < UNSAID_FOR);
      unsaid = fresh.filter(({ sessions }) => !sessions.includes(session));
      return fresh.filter(({ sessions }) => sessions.includes(session)).map(({ noted }) => noted);
    },
    async turn(how) {
      if (!await puts((its) => ({ ...its, how }))) return 'not kept';
      if (how !== 'on') [endings, unsaid] = [[], []];
      begins();
      return 'done';
    },
  };
}
