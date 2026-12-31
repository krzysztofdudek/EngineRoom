// Judges a queue by what its computers really did, and by rules written down a second time. It shares no code with the line on purpose:
// a mistake in both would go unseen.
import type { Facts, Handed, Job, Over } from '../../src/line/offers.ts';
import type { Mark } from '../../src/shared/domain/texts.ts';

export type Judged = {
  readonly wrong: readonly string[];
  readonly typed: number; readonly ended: Readonly<Record<string, number>>;
  /** Runs that began, and those that were lost with their computer. */
  readonly began: number; readonly lost: number;
  /** The most cores that were taken at once on each computer. */
  readonly most: Readonly<Record<string, number>>;
  /** The longest time that a job waited while a computer that could take it stood empty, in seconds. */
  readonly idle: number;
  /** Core seconds that somebody lost on work beside the queue because jobs used the processors too, of all that it used. */
  readonly crowded: number; readonly beside: number;
  /** Seconds in which jobs and somebody's own work together wanted more memory than a computer has. */
  readonly full: number;
  /** The most MB by which that was too much. */
  readonly over_mb: number;
  /** Seconds that each job waited until it began. */
  readonly waits: readonly { readonly system: Handed['system']; readonly alone: boolean; readonly seconds: number }[];
};
type Seen = { readonly name: string; readonly programs: readonly { readonly mark: Mark; readonly run: Mark; readonly cores: number; readonly needs: number; readonly holds: number }[]; readonly beside: number; /** MB that this work holds. */ readonly memory: number; readonly isThere: boolean; readonly isAlone: boolean; /** Nothing keeps jobs away from it for a while. */ readonly isOpen: boolean };
type Its = Partial<Facts> & { readonly cores: number };

/** From one look at the computers to the next. Each of them speaks as often, and its line lets no more than this pass at once. */
export const LOOK_MS = 15_000;
/** So long everything has to have been calm before a computer that stands empty is a fault. */
const CALM_MS = 180_000;
const IDLE_MOST_MS = 180_000;
const JOB_MOST_MS = 1_800_000;
/** Work beside the queue that goes on for so long is known to it, and nothing may begin on what it uses. */
const BESIDE_MS = 1_200_000;

/** `byUse`: jobs count with what they use and not with what they were given, and one core in ten stays free whatever anybody has set. */
export function judge(computers: Readonly<Record<string, Its>>, byUse = false) {
  const wrong: string[] = [];
  const say = (what: string) => { if (wrong.length < 20) wrong.push(what); };
  const jobs = new Map<Mark, { readonly asks: Handed; readonly at: number; readonly memory: number; readonly cores: number; over: Over | null; runs: number }>();
  const waits: Judged['waits'][number][] = [];
  const steadyBeside = new Map<string, { readonly cores: number; readonly from: number }>();
  /** Since when others use so little beside the queue that half of any job fits, for all that share a processor. */
  const light = new Map<string, number>();
  let [beside, crowded, full, over_mb] = [0, 0, 0, 0];
  const records = new Map<Mark, number>();
  const most: Record<string, number> = {};
  const starts = new Map<Mark, number>();
  const [since, idle] = [new Map<string, number>(), new Map<string, number>()];
  let [began, lost, longest, queueSince] = [0, 0, 0, 0];
  /** After an older copy of its state the queue has to hear all of a group, and then each of them has to hear what the others run. Until then nobody can know it. */
  const forgotten = new Map<string, { readonly left: Set<string>; readonly toHear: Set<string> }>();
  const groupOf = (name: string) => Object.keys(computers).filter((one) => one === name || (computers[one]?.group && computers[one]?.group === computers[name]?.group));
  /** That of the one around the others is there for all of them, and of a group without it the most that one of them has. */
  const processorsOf = (name: string) => computers[name]?.processors ?? 12;
  const spareOf = (name: string) => Math.max(1, Math.round(processorsOf(name) / 10));
  const countOf = ({ cores, needs }: Seen['programs'][number]) => byUse ? needs : cores;
  const memoryOf = (names: readonly string[]) => {
    const around = names.filter((name) => computers[name]?.group?.alone === name);
    return Math.max(...(around.length > 0 ? around : names).map((name) => computers[name]?.memory_mb ?? 32_768));
  };
  /** The computers that were there for long enough, so that the queue knows it. One of a group waits for its head. */
  const isSteady = (name: string, now: number) => now - queueSince >= CALM_MS && groupOf(name).every((one) => now - (since.get(one) ?? now) >= CALM_MS);
  const fits = (asks: Handed, name: string) => {
    const its = computers[name];
    if (!its || (asks.system !== 'any' && asks.system !== (its.system ?? 'linux'))) return false;
    if (asks.runs !== 'copy' || asks.may_go === 'home') return asks.typed_on === name;
    return asks.may_go.computers.some((one) => one === name) && (asks.typed_on === name || its.of_others !== 0);
  };

  return {
    /** `memory`: how much it will hold, or 0 on a day that is not about that. `cores`: how many it uses. */
    typed(asks: Handed, now: number, memory = 0, cores = Infinity) { jobs.set(asks.mark, { asks, at: now, memory, cores, over: null, runs: 0 }); },
    began(name: string, mark: Mark, run: Mark, now: number) {
      began += 1;
      starts.set(run, now);
      const job = jobs.get(mark);
      if (!job) { say(`${name} began ${mark}, which nobody has typed`); return; }
      if (job.runs === 0) waits.push({ system: job.asks.system, alone: job.asks.alone, seconds: (now - job.at) / 1000 });
      job.runs += 1;
      if (!fits(job.asks, name)) say(`${name} began ${mark}, which may not run there`);
      if (job.asks.runs !== 'copy' && job.runs > 1) say(`${mark} began a second time in the folder of a person`);
      // Two that were lost keep it away from a computer, and nobody here sees which were.
      if (job.runs < 3 && computers[name]?.last && job.asks.may_go !== 'home' && job.asks.runs === 'copy') {
        const other = Object.keys(computers).find((one) => one !== name && !computers[one]?.last && fits(job.asks, one) && isSteady(one, now));
        // While its own line decides it knows of no other.
        if (other && isSteady(name, now)) say(`${name} computes last and began ${mark} as ${run} at ${now / 1000}, although ${other} could`);
      }
    },
    lost(_name: string, _run: Mark) { lost += 1; },
    forgets() { for (const [name, { group }] of Object.entries(computers)) if (group) forgotten.set(group.name, { left: new Set(groupOf(name)), toHear: new Set(groupOf(name)) }); },
    over(mark: Mark, over: Over, before: Over | undefined, now: number) {
      const job = jobs.get(mark);
      if (!job) { say(`${mark} is over, and nobody has typed it`); return; }
      if (before && before !== over && JSON.stringify(before) !== JSON.stringify(over)) say(`${mark} has two results at ${now / 1000}: ${JSON.stringify(before)} and ${JSON.stringify(over)}`);
      job.over = over;
    },
    recorded(job: Job, _now: number) { records.set(job.asks.mark, (records.get(job.asks.mark) ?? 0) + 1); },
    looks(now: number, all: readonly Seen[], queueIsThere: boolean) {
      if (!queueIsThere) queueSince = now;
      const taken = new Map<string, number>();
      for (const names of new Set(Object.keys(computers).map((name) => groupOf(name).join(' ')))) {
        const here = all.filter(({ name }) => names.split(' ').includes(name));
        const number = here.length > 1 ? computers[here[0]?.name ?? '']?.group?.cores ?? 0 : computers[names]?.cores ?? 0;
        const his = here.reduce((sum, one) => sum + one.beside, 0);
        beside += his;
        const used = here.reduce((sum, one) => sum + one.programs.reduce((so, { needs }) => so + needs, 0), 0);
        const processors = computers[here[0]?.name ?? '']?.processors ?? 12;
        crowded += Math.min(his, used, Math.max(0, his + used - processors));
        const holdOf = (one: Seen) => one.memory + one.programs.reduce((so, some) => so + some.holds, 0);
        const over = Math.max(here.reduce((sum, one) => sum + holdOf(one), 0) - memoryOf(names.split(' ')), ...here.map((one) => holdOf(one) - (computers[one.name]?.memory_mb ?? 32_768)));
        if (over > 0) { full += 1; over_mb = Math.max(over_mb, over); }
        if (steadyBeside.get(names)?.cores !== his) steadyBeside.set(names, { cores: his, from: now });
        if (his > 0 && here.some((one) => one.beside > processors - (computers[one.name]?.cores ?? 0) / 2 - 1 || his > processors - number / 2 - 1)) light.delete(names); else if (!light.has(names)) light.set(names, now);
        const from = steadyBeside.get(names)?.from ?? now;
        const programs = here.flatMap((one) => one.programs);
        const sum = programs.reduce((so, one) => so + countOf(one), 0);
        if (his >= 1 && programs.length > 1 && sum + his > processors && programs.some(({ run }) => (starts.get(run) ?? 0) > from + BESIDE_MS) && here.every(({ name }) => isSteady(name, now))) say(`${names} runs on ${sum} of ${processors} cores at ${now / 1000}, and ${his} are used beside the queue`);
      }
      // A job that is there for longer than any may be was asleep with its computer, and nobody could know that it is still there.
      const isShort = (run: Mark) => now - (starts.get(run) ?? now) < JOB_MOST_MS;
      for (const { name, programs, isThere, isAlone } of all) {
        const cores = programs.reduce((sum, one) => sum + countOf(one), 0);
        taken.set(name, programs.reduce((sum, one) => sum + (isShort(one.run) ? countOf(one) : 0), 0));
        most[name] = Math.max(most[name] ?? 0, cores);
        if (cores > (byUse ? processorsOf(name) - spareOf(name) : computers[name]?.cores ?? 0)) say(`${name} runs on ${cores} cores at ${now / 1000}`);
        if (!isThere || isAlone) since.delete(name); else if (!since.has(name)) since.set(name, now);
        if (queueIsThere && isThere && !isAlone) for (const { left } of forgotten.values()) left.delete(name);
        const alone = programs.find(({ mark }) => jobs.get(mark)?.asks.alone);
        if (alone && programs.length > 1) say(`${alone.mark} has to be alone on ${name}, and ${programs.length - 1} more run at ${now / 1000}`);
      }
      for (const group of new Set(Object.values(computers).flatMap((its) => its.group ? [its.group] : []))) {
        const sum = Object.entries(computers).reduce((so, [name, its]) => so + (its.group === group ? taken.get(name) ?? 0 : 0), 0);
        most[group.name] = Math.max(most[group.name] ?? 0, sum);
        const after = forgotten.get(group.name);
        const allowed = byUse ? processorsOf(group.alone) - spareOf(group.alone) : group.cores;
        if (after?.left.size === 0 && after.toHear.size > 0) forgotten.set(group.name, { left: after.toHear, toHear: new Set() });
        else if (sum <= allowed && after?.left.size === 0) forgotten.delete(group.name);
        if (sum > allowed && !forgotten.has(group.name)) say(`the group ${group.name} runs on ${sum} cores at ${now / 1000}`);
      }
      const runs = new Set(all.flatMap(({ programs }) => programs.map(({ mark }) => mark)));
      const landings = new Map([...jobs.values()].filter(({ asks, over }) => asks.landing && !over && runs.has(asks.mark)).map(({ asks }) => [asks.project, asks.tree]));
      const waiting = [...jobs.values()].filter(({ asks, over, at }) => !over && !runs.has(asks.mark) && !asks.alone && now - at >= CALM_MS && isSteady(asks.typed_on, now));
      const steady = all.every(({ name }) => isSteady(name, now));
      const isEmpty = (name: string) => all.every((one) => (one.name !== name && (!computers[name]?.group || computers[one.name]?.group !== computers[name]?.group)) || one.programs.length === 0);
      const isLight = (name: string) => now - (light.get(groupOf(name).join(' ')) ?? now) >= BESIDE_MS || (light.get(groupOf(name).join(' ')) ?? now) === 0;
      /** Or what they use has been the same for long, and leaves room for this job. One that never ran counts for two cores. */
      const isRoomFor = (name: string, cores: number) => {
        const { cores: his, from } = steadyBeside.get(groupOf(name).join(' ')) ?? { cores: 0, from: now };
        return now - from >= BESIDE_MS && Math.max(2, cores) <= (computers[name]?.processors ?? 12) - his - 1;
      };
      const idles = new Set<string>();
      const closed = new Set(all.flatMap(({ name, isOpen }) => isOpen ? [] : [name]));
      /** The last one counts only for a job that no other computer could ever run. */
      const isFor = (asks: Handed, name: string) => !closed.has(name) && (!computers[name]?.last || !Object.keys(computers).some((one) => !computers[one]?.last && fits(asks, one)));
      const hasMemory = (name: string, memory: number) => memory === 0 || (computers[name]?.memory_mb ?? 32_768) >= memory + 2048 && memoryOf(groupOf(name)) - all.reduce((sum, one) => sum + (groupOf(name).includes(one.name) ? one.memory : 0), 0) >= memory + 2048;
      if (steady) for (const { asks, memory, cores } of waiting) {
        const free = Object.keys(computers).find((name) => fits(asks, name) && isFor(asks, name) && isEmpty(name) && (isLight(name) || isRoomFor(name, cores)) && hasMemory(name, memory));
        const behind = asks.landing && landings.has(asks.project) && landings.get(asks.project) !== asks.tree;
        const twin = asks.exactly !== null && [...jobs.values()].some((one) => one.asks !== asks && one.asks.exactly === asks.exactly && runs.has(one.asks.mark));
        if (free && !behind && !twin) idles.add(`${asks.mark}`);
      }
      for (const mark of idle.keys()) if (!idles.has(mark)) idle.delete(mark);
      for (const mark of idles) {
        const from = idle.get(mark) ?? now;
        idle.set(mark, from);
        longest = Math.max(longest, now - from);
        // What work beside the queue holds is an average there, which takes a while to come down.
        if (now - from === (jobs.get(mark as Mark)?.memory ? BESIDE_MS : IDLE_MOST_MS)) say(`${mark} waits at ${now / 1000}, and a computer that could take it stands empty`);
      }
    },
    open: () => [...jobs.values()].filter(({ over }) => !over).length,
    says(): Judged {
      const ended: Record<string, number> = {};
      for (const [mark, { over }] of jobs) { if (!over) say(`${mark} never ended`); const how = over?.how ?? 'never'; ended[how] = (ended[how] ?? 0) + 1; }
      return { wrong, typed: jobs.size, ended, began, lost, most, idle: longest / 1000, beside: beside * LOOK_MS / 1000, crowded: crowded * LOOK_MS / 1000, full: full * LOOK_MS / 1000, over_mb, waits };
    },
  };
}
