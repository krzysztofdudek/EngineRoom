// Invented computers around one line. They tell it what a real one would, and obey what it says. The numbers of a day come from outside.
import { besideOf, DEFAULTS, newLine, NOTHING_KNOWN, standing, step, type Facts, type Had, type Handed, type Happened, type Line, type Moment, type NoResult, type Result, type Settings, type Step, type Tell, type There, type Used } from '../../src/line/offers.ts';
import type { CommandWord, Fresh, Mark, Name } from '../../src/shared/domain/texts.ts';

export const called = (text: string) => text as Name;
export const facts = (some: Partial<Facts> = {}): Facts => ({
  ...NOTHING_KNOWN, cores: 8, processors: 12, areas: null, docker: true, memory_mb: 32_768, memory_free_mb: 24_576, disk_free_mb: 204_800, ...some,
});
/** A job as somebody typed it, with nothing special about it but what is named. */
export function asked(mark: string, some: Partial<Omit<Handed, 'mark' | 'typed_on' | 'project' | 'command' | 'may_go'>> & { readonly typed_on?: string; readonly project?: string | null; readonly command?: string; readonly may_go?: readonly string[] | 'home' } = {}): Handed {
  const { typed_on = 'Heron', project = 'brook/tidebook', command = 'npm test', may_go = ['Heron', 'Anvil', 'Gable', 'Kettle', 'Skiff'], ...rest } = some;
  return {
    typed_at: 0, gpu: false, entry: null, title: null, what: null, folder: null, tree: null, area: null, client: false, seen_outside: 'all', runs: 'copy', no_job: false, agent: null, system: 'any',
    needs: { programs: [], arm: false, memory: false, docker: false }, limits: { minutes: null, quiet_minutes: null }, rent: 'default', gap: null, same: null, exactly: null,
    landing: false, short: false, alone: false, pair: null, again: false, now: false, measured: null, ...rest,
    mark: mark as Mark, typed_on: called(typed_on), project: project === null ? null : called(project), command: command as CommandWord,
    may_go: may_go === 'home' ? 'home' : { computers: may_go.map(called), rented: true },
  };
}

/** A line in the hand of a test: one move after another, with the moment and the names of runs made up. */
export function hand(settings: Settings = DEFAULTS, start: Line = newLine(null)) {
  // Two lines never give the same name to a run.
  const salt = start.of === null ? '1' : '2';
  let [state, awake, moves] = [start, start.awake, 0];
  const moment = (): Moment => ({ now: 1_000_000_000 + awake, awake, key: `${salt}${(moves += 1).toString(16).padStart(7, '0')}${'0'.repeat(32)}` as Fresh });
  const own = {
    get state() { return state; },
    get awake() { return awake; },
    /** Seconds in which nothing happens to the line. */
    pass(seconds: number) { awake += seconds * 1000; return own; },
    move(happened: Happened): Step { const done = step(state, happened, moment(), settings); state = done.state; return done; },
    says(computer: string, its: Partial<Facts> = {}, there: readonly There[] = [], more: { readonly open?: readonly string[]; readonly highest?: number; readonly knows?: readonly string[]; readonly changes?: number | null; readonly had?: readonly Had[] | null } = {}) {
      return own.move({ what: 'said', computer: called(computer), facts: facts(its), there, open: more.open as readonly Mark[] | undefined ?? null, highest: more.highest ?? 0, knows: more.knows as readonly Mark[] | undefined ?? [], changes: more.changes ?? null, had: more.had ?? null });
    },
    hands(mark: string, some: Parameters<typeof asked>[1] = {}, code_here = true) { return own.move({ what: 'handed-in', asks: asked(mark, some), code_here }); },
    begins(...expects: readonly string[]) { return own.move({ what: 'begins', expects: expects.map(called) }); },
    job(mark: string) { const job = state.jobs.find(({ asks }) => asks.mark === mark); if (!job) throw new Error(`no job ${mark}`); return job; },
    runOf(mark: string) { const { run } = own.job(mark); if (!run) throw new Error(`${mark} has no place`); return run; },
    on: (mark: string): string | null => own.job(mark).run?.on ?? null,
    /** Its computer keeps the run and begins it. */
    starts(mark: string) { const { run, on: computer } = own.runOf(mark); return own.move({ what: 'begun', computer, run }); },
    /** It comes to its end, and nothing of it is left. */
    ends(mark: string, end: Result | NoResult = { how: 'ran', exit: 0 }, used: Omit<Used, 'still_seconds'> & Partial<Used> | null = null) {
      const { run, on: computer } = own.runOf(mark);
      own.move({ what: 'over', computer, run, end, used: used && { still_seconds: null, ...used } });
      return own.move({ what: 'gone', computer, run });
    },
    beside: (computer: string) => besideOf(state, called(computer), moment(), settings),
    stands: (computer: string): readonly Tell[] => standing(state, called(computer), moment(), settings),
    /** What is there of a run, as its computer says it. */
    there: (mark: string, some: Partial<There> = {}): There => ({ run: own.runOf(mark).run, mark: mark as Mark, begun: true, cores: own.runOf(mark).cores, alone: own.job(mark).asks.alone, gpu: own.job(mark).asks.gpu, most_seconds: 1800, core_seconds: null, memory_mb: null, ...some }),
  };
  return own;
}
export const setting = (some: Partial<Settings>, everywhere: Partial<Settings['everywhere']> = {}): Settings => ({ ...DEFAULTS, ...some, everywhere: { ...DEFAULTS.everywhere, ...everywhere } });
