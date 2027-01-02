// How each part of a line is read again, from the disk or from another computer.
import { isCommandWord, isCommitNumber, isMark, isName, isWholePath, type Mark, type Name } from '../../shared/domain/texts.ts';
import { readOn, type Kind } from '../../shared/domain/ways.ts';
import type { Group, Ended, Facts, Out, There } from './computer.ts';
import { BARS, CEILING_BY, REFUSED, RESULTS, type Alone, type Aside, type Bar, type Brakes, type Because, type ByUse, type Ceiling, type Handed, type HeldBy, type HeldTo, type Holds, type InVain, type Job, type KnownAs, type KnownBy, type LastResort, type Late, type Measured, type NamedAs, type Note, type NoCores, type NoResult, type OnCard, type Over, type Program, type RanShares, type Reason, type Refused, type Resort, type Result, type Run, type Share, type Shares, type Split, type Used, type Waited, type WayNeeds, type Why, type ToRented } from './job.ts';
import type { AtQueue, Known, Meanwhile, RunBeside } from './line.ts';
import { amount, count, either, flag, list, one, orNull, orUnsaid, shape, sift, text, whole, withLater, type Read } from './read.ts';

const [mark, name, command] = [text(isMark), text(isName), text(isCommandWord)];
const names = list(name);
const system = one('any', 'linux', 'macos');
const program = shape<Program>({ name, least: orNull(name) }), programs = list(program), kind = one('linux', 'macos');
const readNumbers = shape<Required<Omit<Measured, 'guess' | 'reckoned'>>>({ cores: orNull(amount), memory_mb: orNull(amount), seconds: orNull(amount) });
export const readMeasured: Read<Measured> = (some) => {
  const numbers = readNumbers(some);
  if (!numbers) return undefined;
  const { guess, reckoned } = some as Partial<Measured>;
  return guess === true ? { ...numbers, guess, ...reckoned === true && { reckoned } } : numbers;
};

/** What nobody here can read keeps the job from rented computers. */
export const readToRented = (some: unknown): ToRented => one('no', 'unknown', 'packages', 'client-file', 'not-compared', 'default', 'large')(some) ?? 'unknown';
type Since = 'also' | 'known_as' | 'shares' | 'on' | 'way';
const readRentable = withLater<Omit<Handed, 'to_rented' | Since>, Required<Pick<Handed, 'to_rented'>>>(shape<Omit<Handed, 'to_rented' | Since>>({
  mark, typed_on: name, typed_at: whole, gpu: flag, project: orNull(name), command: orNull(command), entry: orUnsaid(command), title: orNull(name), what: orNull(name),
  folder: orNull(text(isWholePath)), tree: orNull(text(isCommitNumber)), area: orNull(name), client: flag,
  may_go: either<Handed['may_go']>(one('home'), shape<Exclude<Handed['may_go'], 'home'>>({ computers: names, rented: flag })),
  seen_outside: one('nothing', 'counts', 'all'), runs: one('copy', 'asked', 'card'), no_job: flag, agent: orNull(mark), system,
  needs: shape<Handed['needs']>({ programs, arm: flag, memory: flag, docker: flag }),
  limits: withLater<Omit<Handed['limits'], 'cores'>, { readonly cores: number }>(shape<Omit<Handed['limits'], 'cores'>>({ minutes: orNull(amount), quiet_minutes: orNull(amount) }), 'cores', count),
  rent: one('no', 'default', 'large'), gap: orNull(count), same: orNull(mark), exactly: orNull(mark),
  landing: flag, short: flag, alone: flag, pair: orNull(name), again: flag, now: flag, measured: orNull(readMeasured),
}), 'to_rented', readToRented);
const ks = list(count);
export const readShares: Read<Shares> = withLater<Omit<Shares, 'only'>, Required<Pick<Shares, 'only'>>>(shape<Omit<Shares, 'only'>>({ words: command, most: count }), 'only', withLater<Omit<NonNullable<Shares['only']>, 'on'>, { readonly on: NonNullable<NonNullable<Shares['only']>['on']> }>(shape<Omit<NonNullable<Shares['only']>, 'on'>>({ n: count, ks }), 'on', readOn(ks)));
const readNameless = withLater<Omit<Handed, 'known_as' | 'on' | 'way'>, Required<Pick<Handed, 'on'>>>(withLater<Omit<Handed, 'known_as' | 'shares' | 'on' | 'way'>, Required<Pick<Handed, 'shares'>>>(withLater<Omit<Handed, Since>, Required<Pick<Handed, 'also'>>>(readRentable, 'also', names), 'shares', readShares), 'on', readOn(withLater<Omit<WayNeeds, 'to_rented'>, Required<Pick<WayNeeds, 'to_rented'>>>(shape<Omit<WayNeeds, 'to_rented'>>({ programs, docker: flag }), 'to_rented', readToRented)));
const readNamedAs = shape<NamedAs>({ project: name, area: name, command: orNull(command), title: orNull(name), what: orNull(name), seen_outside: one('nothing', 'counts', 'all'), programs: names });
const readKnownBy = shape<KnownBy>({ project: name, area: name, seen_outside: one('nothing', 'counts', 'all') });
const OF_COMMAND = ['command', 'title', 'what', 'programs'] as const;
/** With anything of its command it has to have all of it: what is left of names that nobody can read is no project alone. */
export const readKnownAs: Read<KnownAs> = (some) => readNamedAs(some) ?? (typeof some === 'object' && some !== null && OF_COMMAND.some((field) => field in some) ? undefined : readKnownBy(some));
/** Names that nobody here can read are left out, and the job is read all the same. */
export const readHanded: Read<Handed> = (some) => {
  const [asks, known_as] = [readNameless(some), readKnownAs((some as Partial<Handed> | null | undefined)?.known_as)];
  return asks && known_as ? { ...asks, known_as } : asks;
};

export const readLastResort = shape<LastResort>({ memory_free_mb: amount, disk_free_mb: amount, held_mb: amount });
const orResort = <T extends object>(read: Read<T>): Read<T & Resort> => withLater<T, Required<Resort>>(read, 'last_resort', readLastResort);
export const readResult: Read<Result> = orResort(shape<Omit<Result, 'last_resort'>>({ how: one(...RESULTS), exit: whole }));
export const readNoResult: Read<NoResult> = either<NoResult>(
  shape<Extract<NoResult, { how: 'withdrawn' }>>({ how: one('withdrawn') }), shape<Extract<NoResult, { how: 'lost' }>>({ how: one('lost') }),
  shape<Extract<NoResult, { how: 'not-prepared' }>>({ how: one('not-prepared'), exit: whole }),
  shape<Extract<NoResult, { behind: unknown }>>({ how: one('no-room'), behind: list(mark) }),
  shape<Extract<NoResult, { at_queue: unknown }>>({ how: one('no-code'), at_queue: one('full', 'gone') }),
  shape<Exclude<Extract<NoResult, { how: 'no-code' | 'no-docker' | 'no-room' | 'no-memory' }>, { behind: unknown } | { at_queue: unknown }>>({ how: one('no-code', 'no-docker', 'no-room', 'no-memory') }), shape<Extract<NoResult, { how: 'not-believed' }>>({ how: one('not-believed') }),
  shape<Extract<NoResult, { how: 'lacks' }>>({ how: one('lacks'), program: name, exit: whole }),
);
export const readUsed = shape<Used>({ core_seconds: amount, memory_mb: amount, still_seconds: orUnsaid(amount) });
const end = either<NonNullable<Run['end']>>(readResult, readNoResult, shape<{ readonly how: 'silent' | 'not-taken' }>({ how: one('silent', 'not-taken') }));
export const readRun: Read<Run> = withLater<Omit<Run, 'sooner'>, { readonly sooner: true }>(shape<Omit<Run, 'sooner'>>({
  run: mark, on: name, cores: amount, told: count, wants: amount, given_at: whole, begun_at: orNull(whole), ended_at: orNull(whole), given: whole, begun: orNull(whole), ended: orNull(whole),
  heard: flag, asked: whole, fills: flag, ends: orNull(one('withdrawn', 'not-counting')), end: orNull(end), used: orNull(readUsed), gone: flag,
}), 'sooner', (some) => some === true || undefined);
export const readCeiling = shape<Ceiling>({ idle: amount, most: amount, used: amount, by: one(...CEILING_BY) });

const readHolds = shape<Holds>({ number: orNull(name), project: orNull(name), cores: amount, runs_seconds: whole, usual_seconds: orNull(amount) });
/** An older version has not said it. */
const readHeldTo = orUnsaid(shape<HeldTo>({ jobs: orNull(count), cores: orNull(count) }));
const bars = [...BARS.never, ...BARS.away, ...BARS.busy].filter((code) => !['system', 'lacks', 'kept-off', 'out', 'silent', 'cores', 'busy-beside', 'gpu-busy', 'short-memory', 'only-own-jobs', 'group-waits', 'with-its-pair', 'needs-quiet', 'kept-for-another', 'no-jobs'].includes(code)) as readonly Bar[];
const readShortest = shape<Required<Omit<Extract<Reason, { why: 'short-memory' }>, 'card' | 'brake'>>>({ on: name, why: one('short-memory'), free_mb: orNull(amount), needs_mb: orNull(amount), kept_mb: orUnsaid(amount) });
const readCard = shape<OnCard>({ spare_mb: amount, has_mb: orNull(amount), guess: flag });
const readBrakes = shape<Brakes>({ since: whole, minutes: amount });
/** Only a job for the graphics card, and one that the brake holds back, have more, and an older version never says it. */
const readShort: Read<Reason> = (some) => {
  const more = (some ?? {}) as { readonly card?: unknown; readonly brake?: unknown };
  const [short, card, brake] = [readShortest(some), readCard(more.card), readBrakes(more.brake)];
  return short && { ...short, ...card && { card }, ...brake && { brake } };
};
type By = { readonly by: Name };
export const readReason: Read<Reason> = either<Reason>(
  withLater<Omit<Extract<Reason, { why: 'cores' }>, 'ceiling'>, { readonly ceiling: Ceiling }>(shape<Omit<Extract<Reason, { why: 'cores' }>, 'ceiling'>>({ on: name, why: one('cores'), free: amount, needs: amount, holds: list(readHolds), tuned: readHeldTo }), 'ceiling', readCeiling),
  withLater<Omit<Extract<Reason, { why: 'busy-beside' }>, 'late'>, { readonly late: Late }>(shape<Omit<Extract<Reason, { why: 'busy-beside' }>, 'late'>>({ on: name, why: one('busy-beside'), free: amount, needs: amount, uses: amount, of: amount, spare: amount }), 'late', shape<Late>({ on: orNull(name), until: whole })),
  readShort,
  shape<Extract<Reason, { why: 'only-own-jobs' }>>({ on: name, why: one('only-own-jobs'), free_mb: amount }),
  shape<Extract<Reason, { why: 'group-waits' }>>({ on: name, why: one('group-waits'), head: orUnsaid(name) }),
  shape<Extract<Reason, { why: 'with-its-pair' }>>({ on: name, why: one('with-its-pair'), pair: name }),
  withLater<Omit<Extract<Reason, { why: 'needs-quiet' | 'kept-for-another' }>, 'by'>, By>(shape<Omit<Extract<Reason, { why: 'needs-quiet' | 'kept-for-another' }>, 'by'>>({ on: name, why: one('needs-quiet', 'kept-for-another'), alone: orUnsaid(shape<Alone>({ on: orNull(name), number: orNull(name), project: orNull(name), since: orNull(whole) })) }), 'by', name),
  withLater<Omit<Extract<Reason, { why: 'gpu-busy' }>, 'by'>, By>(shape<Omit<Extract<Reason, { why: 'gpu-busy' }>, 'by'>>({ on: name, why: one('gpu-busy') }), 'by', name),
  withLater<{ readonly on: Name; readonly why: 'no-jobs' }, { readonly tuned: NoCores }>(shape<{ readonly on: Name; readonly why: 'no-jobs' }>({ on: name, why: one('no-jobs') }), 'tuned', shape<NoCores>({ until: orNull(whole) })),
  shape<Extract<Reason, { why: 'system' }>>({ on: name, why: one('system'), has: one('linux', 'macos') }),
  shape<Extract<Reason, { why: 'out' | 'silent' }>>({ on: name, why: one('out', 'silent'), since: orNull(whole) }),
  shape<Extract<Reason, { why: 'kept-off' }>>({ on: name, why: one('kept-off'), project: name, until: whole, because: name }),
  shape<Extract<Reason, { why: 'lacks' }>>({ on: name, why: one('lacks'), program: name, least: orNull(name), has: orNull(name) }),
  shape<Extract<Reason, { why: Bar }>>({ on: name, why: one(...bars) }),
);
/** Of a code that only a newer version knows it is still true that nobody else may have it. */
const readRefused: Read<Refused | null> = (some) => typeof some === 'string' ? REFUSED.find((code) => code === some) ?? 'stays-home' : orUnsaid<Refused>(() => undefined)(some);
const because = one<Because>('nobody-can', 'lost-twice', 'not-prepared', 'in-own-folder', 'not-believed', 'stays-home', 'looks-like-password');
const readReasons = list(readReason);
const readNotNow: Read<Over> = (some) => {
  const [over, reasons] = [shape<{ readonly how: 'not-now' }>({ how: one('not-now') })(some), readReasons((some as { readonly reasons?: unknown } | null)?.reasons)];
  return over && reasons ? { ...over, reasons } : over;
};
type OnePlain = Omit<Extract<Over, { on: unknown }>, 'last_resort' | 'in_order' | 'shares' | 'system'>;
type NotRun = Omit<Extract<Over, { how: 'did-not-run' }>, 'in_vain' | 'shares' | 'gathered'>;
export const readRanShares: Read<RanShares> = withLater<Omit<RanShares, 'on'>, Required<Pick<RanShares, 'on'>>>(shape<Omit<RanShares, 'on'>>({ n: count, ks, red: ks, not_run: ks }), 'on', readOn(ks));
export const readInVain = shape<InVain>({ how: one('no-code', 'no-room'), times: count });
export const readOver: Read<Over> = either<Over>(
  withLater<OnePlain & Resort & { readonly in_order?: boolean; readonly shares?: RanShares }, { readonly system: Kind }>(withLater<OnePlain & Resort & { readonly in_order?: boolean }, { readonly shares: RanShares }>(withLater<OnePlain & Resort, { readonly in_order: boolean }>(orResort(shape<OnePlain>({ how: one(...RESULTS), exit: whole, on: name, run: mark, of: orNull(name), from_memory: flag, missing: orUnsaid(name), had_company: orUnsaid(flag), still_seconds: orUnsaid(amount) })), 'in_order', flag), 'shares', readRanShares), 'system', kind),
  shape<{ readonly how: 'withdrawn' | 'not-for-here' }>({ how: one('withdrawn', 'not-for-here') }), readNotNow, shape<Extract<Over, { how: 'replaced' }>>({ how: one('replaced'), by: name }),
  withLater<NotRun & { readonly in_vain?: InVain; readonly shares?: RanShares }, { readonly gathered: Mark }>(withLater<NotRun & { readonly in_vain?: InVain }, { readonly shares: RanShares }>(withLater<NotRun, { readonly in_vain: InVain }>(
    shape<NotRun>({ how: one('did-not-run'), because, reasons: list(readReason), stays: readRefused }), 'in_vain', readInVain), 'shares', readRanShares), 'gathered', mark),
);
export const readWhy = one<Why>('no-free-cores', 'no-free-mac', 'no-free-memory', 'one-computer-only', 'after-other-work', 'needs-quiet', 'starts-now', 'nobody-can', 'listens', 'code-on-its-way');
const readWaited = shape<Waited>({ why: readWhy, on: orNull(name), since: whole });
export const readNote: Read<Note> = either<Note>(
  shape<Extract<Note, { note: 'back' }>>({ note: one('back'), on: name, run: mark, end, there_is: orUnsaid(name) }),
  shape<Extract<Note, { note: 'red-before' }>>({ note: one('red-before'), number: name, title: orNull(name), on: name, exit: whole, at: whole }),
  shape<Extract<Note, { note: 'joins' }>>({ note: one('joins'), number: name, title: orNull(name), typed_on: name, runs: flag }),
  shape<Extract<Note, { note: 'older-runs' }>>({ note: one('older-runs'), number: name }), shape<Extract<Note, { note: 'without-its-pair' }>>({ note: one('without-its-pair'), number: name, on: name }),
);
const readHeld = withLater<Omit<HeldBy, 'joined'>, { readonly joined: number }>(shape<Omit<HeldBy, 'joined'>>({
  why: either<HeldBy['why']>(one('system', 'lacks', 'out', 'silent', 'cores', ...BARS.never, ...BARS.away, ...BARS.busy, 'rented-only'), readWhy), on: orNull(name), from: whole, from_at: whole,
  free_cores: orNull(amount), needs_cores: orNull(amount), ceiling: orNull(amount), ceiling_by: orNull(one(...CEILING_BY)), free_memory_mb: orNull(amount), needs_memory_mb: orNull(amount),
}), 'joined', count);
/** It is only for the record, so a row that a newer version wrote is left out, and the job is read all the same. */
const readRows: Read<readonly HeldBy[]> = (some) => Array.isArray(some) ? sift(some, readHeld).all : [];
type Plain = Omit<Job, 'held' | 'by_use' | 'split' | 'share' | 'turn' | 'aside' | 'asides'>;
const readPlain = withLater<Plain & Pick<Job, 'held'>, { readonly by_use: ByUse }>(withLater<Plain, { readonly held: readonly HeldBy[] }>(shape<Plain>({
  number: name, asks: readHanded, since: whole, code_here: flag, code_since: whole, refused: readRefused, first: orNull(whole), with: orNull(mark), run: orNull(readRun), missed: count, before: list(readRun),
  also_needs: list(withLater<Program, { readonly system: Kind }>(program, 'system', kind)), waited: list(readWaited), notes: list(readNote), over: orNull(readOver), over_at: orNull(whole), let_go: flag,
}), 'held', readRows), 'by_use', shape<ByUse>({ from: orNull(whole), from_at: orNull(whole), on: orNull(name), cores: orNull(amount) }));
export const readJob: Read<Job> = withLater<Omit<Job, 'asides'>, { readonly asides: number }>(withLater<Omit<Job, 'aside' | 'asides'>, { readonly aside: Aside }>(withLater<Omit<Job, 'turn' | 'aside' | 'asides'>, { readonly turn: number }>(withLater<Omit<Job, 'share' | 'turn' | 'aside' | 'asides'>, { readonly share: Share }>(
  withLater<Omit<Job, 'split' | 'share' | 'turn' | 'aside' | 'asides'>, { readonly split: Split }>(readPlain, 'split', shape<Split>({ n: count, ks, run: mark, on: name, at: whole, got: ks })), 'share', shape<Share>({ of: mark, k: count, n: count })), 'turn', whole), 'aside', shape<Aside>({ since: whole, at: orNull(name), tried: names, again: whole })), 'asides', count);

const readAside = list(readReason);
/** As it lies on the disk. Some reasons can stand beside the job, and then those are all of them. */
export const readKept: Read<Job> = (some) => {
  const [job, reasons] = [readJob(some), readAside((some as { readonly reasons?: unknown } | null)?.reasons)];
  return job?.over?.how === 'did-not-run' && reasons ? { ...job, over: { ...job.over, reasons } } : job;
};

/** What a computer of an earlier version does not say. */
const UNSAID = { tools: true, memory_spent: false, inside_cores: null, inside_memory_mb: null, used_cores: null, used_memory_mb: null } satisfies Partial<Facts>;
const old: Read<true> = (some) => some === true ? true : undefined;
const readAll = withLater<Omit<Facts, 'blind'>, { readonly blind: true }>(shape<Omit<Facts, 'blind'>>({
  system: one('linux', 'macos'), arm: flag, gpu: flag, gpu_unsure: orUnsaid(flag), cores: orNull(count), processors: count, group: orNull(withLater<Omit<Group, 'placed'>, Required<Pick<Group, 'placed'>>>(shape<Omit<Group, 'placed'>>({ name, cores: count, alone: name }), 'placed', flag)),
  last: flag, of_others: orNull(count), areas: orNull(names), docker: flag, tools: flag, programs: list(shape<Facts['programs'][number]>({ name, version: orNull(name) })),
  memory_mb: orNull(amount), memory_free_mb: orNull(amount), memory_short: flag, memory_spent: flag, kept_memory: orUnsaid(shape<NonNullable<Facts['kept_memory']>>({ will_mb: amount, held_mb: amount })), disk_free_mb: orNull(amount), battery: flag, hot: flag, untouched_minutes: orUnsaid(amount), t3: orUnsaid(list(shape<NonNullable<Facts['t3']>[number]>({ on: orNull(name), ms: orNull(amount), late: flag }))), load_percent: orNull(amount), load: orUnsaid(amount), outside_cores: orNull(amount), outside_memory_mb: orNull(amount),
  inside_cores: orNull(amount), inside_memory_mb: orNull(amount), used_cores: orNull(amount), used_memory_mb: orNull(amount), understands: flag, asleep: flag,
}), 'blind', old);
export const readFacts: Read<Facts> = (some) => typeof some === 'object' && some !== null && !Array.isArray(some) ? readAll({ ...UNSAID, ...some }) : undefined;
export const readThere: Read<There> = withLater<Omit<There, 'blind'>, { readonly blind: true }>(shape<Omit<There, 'blind'>>({ run: mark, mark, begun: flag, cores: amount, alone: flag, gpu: flag, most_seconds: amount, core_seconds: orNull(amount), memory_mb: orNull(amount) }), 'blind', old);
export const readOut = shape<Out>({ since: whole, until: orNull(whole), as: orNull(name), because: orNull(name), of_group: orUnsaid(flag), by: orUnsaid(name) });
export const readEnded = shape<Ended>({ as: name, at: whole, of_group: orUnsaid(flag) });
const readByCores: Read<NonNullable<Known['by_cores']>> = (some) => Array.isArray(some) ? sift(some, shape<NonNullable<Known['by_cores']>[number]>({ cores: amount, memory_mb: amount, on: name })).all : undefined;
export const readKnown: Read<Known> = withLater<Omit<Known, 'system'>, Required<Pick<Known, 'system'>>>(withLater<Omit<Known, 'uses' | 'system'>, Required<Pick<Known, 'uses'>>>(withLater<Omit<Known, 'uses' | 'by_cores' | 'system'>, Required<Pick<Known, 'by_cores'>>>(withLater<Omit<Known, 'lasted' | 'uses' | 'by_cores' | 'system'>, { readonly lasted: readonly number[] }>(shape<Omit<Known, 'lasted' | 'uses' | 'by_cores' | 'system'>>({ project: name, command, arm: flag, at: whole, seconds: list(amount), red_seconds: list(amount), cores: list(amount), given: list(amount), memory_mb: list(amount) }), 'lasted', list(amount)), 'by_cores', readByCores), 'uses', list(amount)), 'system', kind);
export const readMeanwhile = shape<Meanwhile>({ number: name, asks: readHanded, run: readRun });
export const readAtQueue = shape<Omit<AtQueue, 'said'>>({ mark, kept: flag, on: orNull(name), agreed: flag });
export const readBeside = shape<RunBeside>({ run: mark, cores: amount, gpu: orUnsaid(flag), alone: orUnsaid(flag), until: whole });
