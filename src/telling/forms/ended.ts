// A line of the record, as it lies on the disk and as `lease report --json` prints it. Whoever measures the queue leans on it: a
// field keeps its name and its meaning, and new ones only come.
import { KINDS, type Kind } from '../../shared/domain/ways.ts';
import { readLastResort, type CeilingBy, type LastResort } from '../../line/offers.ts';
import { isCommandWord, isCommitNumber, isMark, isName, isSum, type CommandWord, type CommitNumber, type Instant, type Mark, type Name, type Sum } from '../../shared/domain/texts.ts';
import { BECAUSE, CEILING_BY, COULD_NOT, HOLDS_BACK, HOW, RUN_ENDED_BY, STAYS, WAITED_FOR, type Because, type CouldNot, type Fault, type How, type HoldsBack, type RunEndedBy, type Stays, type WaitedFor } from '../domain/codes.ts';
import { faultOf, type Ended, type HeldFor, type Known, type Nobody, type RanInShares, type Try, type Waited, type WouldBegin } from '../domain/ended.ts';
import { code, count, every, fieldsOf, list, moment, objectOf, or, text, yesOrNo } from '../domain/fields.ts';
import { isNumber, OUTSIDE, SYSTEMS, type JobNumber, type SeenOutside, type System } from '../domain/stands.ts';
import { instant, orNull } from './status.ts';

export const FORM = 1;

type Bare = { readonly form: number; readonly job: JobNumber; readonly cores_set_aside: number | null; readonly typed_at: Instant; readonly started_at: Instant | null; readonly ended_at: Instant };
type WaitedForm = { readonly why: WaitedFor; readonly seconds: number; readonly on: Name | null; readonly nobody?: readonly { readonly on: Name; readonly why: CouldNot }[] };
type HeldForm = {
  readonly why: HoldsBack; readonly on: Name | null; readonly from_at: Instant; readonly seconds: number; readonly free_cores: number | null; readonly needs_cores: number | null;
  readonly ceiling: number | null; readonly ceiling_by: CeilingBy | null; readonly free_memory_mb: number | null; readonly needs_memory_mb: number | null; /** So many entries were made into this one. */ readonly joined?: number;
};
/** `run`: what its programs had in `LEASE_RUN`, as `lease status --json` shows it while it runs. `null`: an older queue wrote it down. */
type RunForm = { /** Which one of a job in shares it was. */ readonly share?: number; readonly run: Mark | null; readonly on: Name; /** The system of `on`. Only for a job that has a way for each system. */ readonly on_system?: Kind; readonly given_at: Instant; readonly from_at: Instant | null; readonly to_at: Instant; readonly cores: number; readonly ended_by: RunEndedBy };
type Whole = Bare & {
  readonly mark: Mark; readonly area: Name; readonly seen_outside: SeenOutside; readonly project: Name; readonly command: CommandWord | null; readonly what: Name | null; readonly title: Name | null;
  readonly system: System; readonly landing: boolean; readonly folder: Sum | null; readonly thread: Sum | null; readonly loose: boolean | null;
  readonly typed_on: Name; readonly limit_minutes: number | null; readonly needs: readonly Name[]; readonly expected_seconds: number | null;
  readonly waited: readonly WaitedForm[]; readonly runs: readonly RunForm[];
  readonly cores_told: number | null; readonly cores_used: number | null; readonly cpu_seconds: number | null; readonly memory_mb: number | null;
  readonly how: How; readonly exit: number | null; readonly because: Because | null; readonly fault: Fault | null; readonly stays: Stays | null; readonly here_after_fence: boolean | null;
  readonly from_memory: JobNumber | null; readonly with: JobNumber | null; readonly tree: CommitNumber | null; readonly command_sum: Sum | null;
  /** Its computer had hardly any memory and disk left, and it held the most. Older queues do not say it. */
  readonly last_resort?: LastResort;
  /** It was cut into so many shares, ran these of them, and these did not run. `runs` are those of all. Only for a job in shares. */
  readonly shares?: { readonly of: number; readonly ran: readonly number[]; readonly red: readonly number[]; readonly did_not_run: readonly number[] };
  /** What held it while it waited. Older queues do not say it. */
  readonly held_by?: readonly HeldForm[];
  /** When it would have begun by what is really used, and where, while the limits of the settings decided. All null: later than it did. Only while that is on trial. */
  readonly by_use?: { readonly at: Instant | null; readonly on: Name | null; readonly cores: number | null };
};
/** Of work that the reader may not see, and of work that never left its computer, only numbers and moments. */
export type EndedForm = Bare | Whole;

const heldForm = ({ why, on, fromAt, seconds, freeCores, needsCores, ceiling, ceilingBy, freeMemoryMb, needsMemoryMb, joined }: HeldFor): HeldForm =>
  ({ why, on, from_at: instant(fromAt), seconds, free_cores: freeCores, needs_cores: needsCores, ceiling, ceiling_by: ceilingBy, free_memory_mb: freeMemoryMb, needs_memory_mb: needsMemoryMb, ...joined !== undefined && { joined } });
export function endedForm({ job, coresSetAside, typedAt, startedAt, endedAt, known }: Ended): EndedForm {
  const bare = { form: FORM, job, cores_set_aside: coresSetAside, typed_at: instant(typedAt), started_at: orNull(startedAt), ended_at: instant(endedAt) };
  return known === null ? bare : {
    ...bare, mark: known.mark, area: known.area, seen_outside: known.outside, project: known.project, command: known.command, what: known.what, title: known.title,
    system: known.system, landing: known.landing, folder: known.folder, thread: known.thread, loose: known.loose,
    typed_on: known.typedOn, limit_minutes: known.limitMinutes, needs: known.needs, expected_seconds: known.expectedSeconds, waited: known.waited,
    runs: known.runs.map(({ share, run, on, onSystem, givenAt, begunAt, endedAt: to, cores, endedBy }) => ({ ...share !== undefined && { share }, run, on, ...onSystem && { on_system: onSystem }, given_at: instant(givenAt), from_at: orNull(begunAt), to_at: instant(to), cores, ended_by: endedBy })),
    cores_told: known.coresTold, cores_used: known.coresUsed, cpu_seconds: known.cpuSeconds, memory_mb: known.memoryMb,
    how: known.how, exit: known.exit, because: known.because, fault: faultOf(known), stays: known.stays, here_after_fence: known.hereAfterFence,
    from_memory: known.fromMemory, with: known.runsWith, tree: known.tree, command_sum: known.commandSum, ...known.shares && { shares: { of: known.shares.of, ran: known.shares.ran, red: known.shares.red, did_not_run: known.shares.notRun } }, ...known.lastResort && { last_resort: known.lastResort },
    ...known.heldBy && { held_by: known.heldBy.map(heldForm) }, ...known.byUse && { by_use: { ...known.byUse, at: orNull(known.byUse.at) } },
  };
}

const called = (some: unknown) => isNumber(some) ? some : undefined;
const readTry = objectOf((one) => { const share = count(one.share), onSystem = code(KINDS)(one.on_system); const its = every<Try>({ run: one.run === undefined ? null : or(text(isMark))(one.run), on: text(isName)(one.on), givenAt: moment(one.given_at), begunAt: or(moment)(one.from_at), endedAt: moment(one.to_at), cores: count(one.cores), endedBy: code(RUN_ENDED_BY)(one.ended_by) }); return its && { ...its, ...share !== undefined && { share }, ...onSystem && { onSystem } }; });
const readShares = objectOf((one) => every<RanInShares>({ of: count(one.of), ran: list(count)(one.ran), red: list(count)(one.red), notRun: list(count)(one.did_not_run) }));
const readNobody = objectOf((one) => every<Nobody>({ on: text(isName)(one.on), why: code(COULD_NOT)(one.why) }));
const readWaited = objectOf((one) => {
  const [part, nobody] = [every<Waited>({ why: code(WAITED_FOR)(one.why), seconds: count(one.seconds), on: or(text(isName))(one.on) }), list(readNobody)(one.nobody)];
  return part && (one.nobody === undefined ? part : nobody && { ...part, nobody });
});

const readHeld = objectOf((one) => { const joined = count(one.joined); const its = every<HeldFor>({
  why: code(HOLDS_BACK)(one.why), on: or(text(isName))(one.on), fromAt: moment(one.from_at), seconds: count(one.seconds), freeCores: or(count)(one.free_cores), needsCores: or(count)(one.needs_cores),
  ceiling: or(count)(one.ceiling), ceilingBy: or(code(CEILING_BY))(one.ceiling_by), freeMemoryMb: or(count)(one.free_memory_mb), needsMemoryMb: or(count)(one.needs_memory_mb),
}); return its && { ...its, ...joined !== undefined && { joined } }; });
const readWould = objectOf((one) => every<WouldBegin>({ at: or(moment)(one.at), on: or(text(isName))(one.on), cores: or(count)(one.cores) }));
/** Nothing when it is no line of this number, such as the last one before a power cut. */
export function readEnded(some: unknown): Ended | undefined {
  const one = fieldsOf(some);
  if (one?.form !== FORM) return undefined;
  const counted = every({ job: called(one.job), coresSetAside: or(count)(one.cores_set_aside), typedAt: moment(one.typed_at), startedAt: or(moment)(one.started_at), endedAt: moment(one.ended_at) });
  if (!counted) return undefined;
  if (one.area === undefined) return { ...counted, known: null };
  const known = every<Known>({
    mark: text(isMark)(one.mark), area: text(isName)(one.area), outside: code(OUTSIDE)(one.seen_outside), project: text(isName)(one.project),
    command: or(text(isCommandWord))(one.command), what: or(text(isName))(one.what), title: or(text(isName))(one.title), system: code(SYSTEMS)(one.system), landing: yesOrNo(one.landing),
    folder: or(text(isSum))(one.folder), thread: or(text(isSum))(one.thread), loose: or(yesOrNo)(one.loose),
    typedOn: text(isName)(one.typed_on), limitMinutes: or(count)(one.limit_minutes), needs: list(text(isName))(one.needs), expectedSeconds: or(count)(one.expected_seconds),
    waited: list(readWaited)(one.waited), runs: list(readTry)(one.runs),
    coresTold: or(count)(one.cores_told), coresUsed: or(count)(one.cores_used), cpuSeconds: or(count)(one.cpu_seconds), memoryMb: or(count)(one.memory_mb),
    how: code(HOW)(one.how), exit: or(count)(one.exit), because: or(code(BECAUSE))(one.because), stays: or(code(STAYS))(one.stays), hereAfterFence: or(yesOrNo)(one.here_after_fence),
    fromMemory: or(called)(one.from_memory), runsWith: or(called)(one.with), tree: or(text(isCommitNumber))(one.tree), commandSum: or(text(isSum))(one.command_sum),
  });
  const lastResort = one.last_resort === undefined ? null : readLastResort(one.last_resort);
  // A row that only a newer version can say is no reason to lose the line.
  const heldBy = Array.isArray(one.held_by) ? one.held_by.flatMap((row) => readHeld(row) ?? []) : null;
  const byUse = readWould(one.by_use), shares = readShares(one.shares);
  return known && lastResort !== undefined ? { ...counted, known: { ...known, ...shares && { shares }, ...lastResort && { lastResort }, ...heldBy && { heldBy }, ...byUse && { byUse } } } : undefined;
}
