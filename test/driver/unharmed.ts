// Judges at every move whether a fault that some jobs bring harms another one: the same line is asked once more, with jobs that bring none.
import { standing, step, type Handed, type Job, type Line, type Moment, type Settings } from '../../src/line/offers.ts';
import type { Mark } from '../../src/shared/domain/texts.ts';
import type { Watch } from '../../sim/worlds/queue-days.ts';

/** So many looks of the queue at the time a healthy job may wait beside an empty computer that could take it. */
const LOOKS_MOST = 4;
const isPlaceless = ({ over, run, split }: Job) => !over && !run && !split;

/** `bad`: the jobs that bring it. */
export function unharmed(bad: ReadonlySet<string>) {
  const wrong = new Set<string>();
  const clean = new WeakMap<Handed, Handed>();
  // What was written out and read again throws nowhere.
  const healed = (asks: Handed): Handed => { const its = clean.get(asks) ?? JSON.parse(JSON.stringify(asks)) as Handed; clean.set(asks, its); return its; };
  const isBad = ({ asks, share, with: of }: Job) => bad.has(asks.mark) || (share !== undefined && bad.has(share.of)) || (of !== null && bad.has(of));
  const whole = (line: Line): Line => ({ ...line, jobs: line.jobs.map(({ aside: _, asides: __, ...job }) => isBad(job) ? { ...job, asks: healed(job.asks) } : job) });
  const waits = new Map<Mark, number>();

  const hears: Watch['hears'] = (line, now, settings, to, tells) => {
    const ends = tells.flatMap((tell) => tell.tell === 'end' ? [tell.run] : []);
    if (ends.length === 0) return;
    const usual = new Set(standing(whole(line), to, now, settings).flatMap((tell) => tell.tell === 'end' ? [tell.run] : []));
    for (const run of ends) if (!usual.has(run)) wrong.add(`${to} is told to end ${run}, which would go on without the fault`);
  };
  /** Who would get a place on one of these computers with the next look. */
  function wouldBegin(line: Line, now: Moment, settings: Settings, empty: ReadonlySet<string>): ReadonlySet<Mark> {
    const { state } = step(line, { what: 'time' }, now, settings);
    return new Set(state.jobs.flatMap(({ asks: { mark }, run }) => run && empty.has(run.on) && !line.jobs.some((one) => one.asks.mark === mark && one.run) ? [mark] : []));
  }
  const looks: Watch['looks'] = (line, now, settings) => {
    const healthy = line.jobs.filter((job) => isPlaceless(job) && !isBad(job) && job.with === null);
    const taken = new Set(line.jobs.flatMap(({ run, before }) => (run ? [run, ...before] : before).flatMap(({ on, gone }) => gone ? [] : [on])));
    const empty = new Set<string>(healthy.length ? line.computers.flatMap(({ name, there }) => there.length || taken.has(name) ? [] : [name]) : []);
    const its = empty.size ? whole(line) : line;
    // One before it that could begin as well may keep the computer for a while, and then nobody begins there.
    const some = empty.size ? wouldBegin(its, now, settings, empty) : new Set<Mark>();
    const mine = some.size ? wouldBegin({ ...its, jobs: its.jobs.filter((job) => !isBad(job) || !isPlaceless(job)) }, now, settings, empty) : some;
    for (const mark of waits.keys()) if (!mine.has(mark)) waits.delete(mark);
    for (const { asks: { mark } } of healthy) if (mine.has(mark)) {
      const many = (waits.get(mark) ?? 0) + 1;
      waits.set(mark, many);
      if (many > LOOKS_MOST) wrong.add(`${mark} waits beside an empty computer that could take it`);
    }
  };
  return { watch: { hears, looks } satisfies Watch, wrong: (): readonly string[] => [...wrong] };
}
