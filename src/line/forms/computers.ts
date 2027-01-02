// The file that says all that is said of computers. It holds only what differs from the defaults, a person and programs write it, and each value is judged by itself.
import { isCommandWord, isName, isSettingsText, isWholePath, type Name, type SettingsText } from '../../shared/domain/texts.ts';
import { placed, type NoJson } from '../../shared/domain/placed-json.ts';
import { flag, list, one, text } from '../domain/read.ts';
import { entryOf, fieldsOf, readerOf, type May } from '../domain/timed.ts';
import { FIELDS, LIMITS, within, type Entry, type Places, type Tuned, type Wrong } from '../domain/tuning.ts';

export const FORM = 1;
/** Programs of the person that take much memory, as the computer itself reads them. */
export type OwnPrograms = readonly { readonly program: Name; readonly with?: readonly Name[]; readonly memory_gb: number }[];
/** A computer that is named, and the way to where that is. */
export type Names = { readonly name: Name; readonly path: Entry['path']; readonly line: number };
/** What is said of the rented ones, which are all alike. `day` and `month` are dollars, and `null` while nobody has said both. `empty_minutes` is `null` without a word. */
export type SaidOfRented = { readonly name: Name; readonly most: number | null; /** Somebody has tried to say `most`, and nobody can tell which number. */ readonly unsure_most: boolean; readonly money: { readonly day: number; readonly month: number } | null; readonly empty_minutes: number | null; /** Where each number stands, or its entry. */ readonly lines: Readonly<Record<'most' | 'day' | 'month', number>> };
export type Said = { readonly tuned: Tuned; readonly own_programs: ReadonlyMap<Name, OwnPrograms>; readonly rented: SaidOfRented | null; readonly wait_seconds: number | null; /** Where the entry of each computer begins. */ readonly lines: ReadonlyMap<Name, number>; /** Every computer of which something is said, and every one inside which another one runs. */ readonly names: readonly Names[] };

/** What judges one value. */
type Judges = NonNullable<ReturnType<typeof readerOf>>;
const pick = (...names: readonly string[]) => Object.fromEntries(names.map((name) => [name, { ...FIELDS.computer, ...FIELDS.only, ...FIELDS.whole }[name as keyof typeof FIELDS.computer] as Judges]));
/** Goes with the switch `room`: see `LIMITS`. */
const LIMITS_FOR_ALL = pick(...LIMITS.filter((name) => name !== 'setAside' && name !== 'cores' && name !== 'jobs'));
const LIMITS_OF_ONE = { ...LIMITS_FOR_ALL, ...pick('cores', 'jobs') };
/** Values of before that will be fixed in the program. Until then they hold as they did. */
const OLDER_FOR_ALL = pick('minutes', 'quietMinutes', 'silentSeconds', 'guestDiskGb', 'fullDiskGb', 'copies', 'lastMemoryGb', 'lastDiskGb', 'agedMinutes', 'unknownSeconds', 'fillSeconds');
const OLDER_OF_ONE = { ...pick('minutes', 'quietMinutes', 'silentSeconds', 'guestDiskGb', 'fullDiskGb', 'copies', 'lastMemoryGb', 'lastDiskGb', 'told'), takes: FIELDS.only.takes };
const TAKES = one('all', 'own', 'last');
const names = list(text(isName));
const [most, wait, minutes] = [within(0, 100), within(0, 86_400), within(0, 43_200)];
const dollars = (some: unknown) => typeof some === 'number' && some >= 0 && some <= 1_000_000 ? some : undefined;
const ownPrograms = list((some: unknown): OwnPrograms[number] | undefined => {
  const its = fieldsOf(some) && some as { readonly program?: unknown; readonly with?: unknown; readonly memory_gb?: unknown };
  const [program, words, memory_gb] = [text(isName)(its?.program), its?.with === undefined ? [] : names(its.with), within(1, 1024)(its?.memory_gb)];
  // `~` means nothing to the queue, which does not know whose folder that is.
  if (!its || program === undefined || (program.includes('/') && !isWholePath(program)) || !words || memory_gb === undefined || (its.with !== undefined && words.length === 0) || Object.keys(its).some((name) => !['program', 'with', 'memory_gb'].includes(name))) return undefined;
  return { program, ...words.length > 0 && { with: words }, memory_gb };
});
/** What could send a computer something that it must not get. With a mistake in one of these nothing begins there. */
const GUARDS = ['inside', 'only_for', 'takes'] as const;
const FIELDS_OF_ONE = new Set([...GUARDS, 'person', 'gives', 'cores', 'own_programs', 'rented', 'room', 'last_resort', 'limits', 'older'] as const);
/** A name of which at most so many letters are wrong, too many or too few. */
function isNear(name: string, meant: string, most = 2): boolean {
  let row = Array.from({ length: meant.length + 1 }, (_, at) => at);
  for (const [at, letter] of [...name.toLowerCase()].entries()) row = row.reduce<number[]>((next, above, to) => [...next, to === 0 ? at + 1 : Math.min(above + 1, (next[to - 1] ?? 0) + 1, (row[to - 1] ?? 0) + (letter === meant[to - 1] ? 0 : 1))], []);
  return (row.at(-1) ?? 0) <= most;
}
/** One letter is wrong, too many or too few, or two that stand side by side have changed places. */
const isSlip = (name: string, meant: string) => isNear(name, meant, 1) || [...meant].some((letter, at) => name.toLowerCase() === `${meant.slice(0, at)}${meant[at + 1] ?? ''}${letter}${meant.slice(at + 2)}`);
/** `takes` is so short that two wrong letters make another word of it, such as `tags`. */
const guardMeantBy = (field: string) => field.toLowerCase().startsWith('only') ? 'only_for' : GUARDS.find((guard) => guard === 'takes' ? isSlip(field, guard) : isNear(field, guard));
/** Something that keeps work away from a computer stands in it, however deep. */
const guards = (some: unknown): boolean => fieldsOf(some)?.some(([field, its]) => guardMeantBy(field) !== undefined || isNear(field, 'cores', 1) || guards(its)) === true;

/** `line`: nobody can read it from there on. */
export function read(written: string, now: number): Said | NoJson {
  const file = placed(written);
  if (!('value' in file)) return file;
  const all = fieldsOf(file.value);
  if (!all || Object.fromEntries(all).form !== FORM) return { line: file.line(['form']) };
  const [entries, wrong]: [Entry[], Wrong[]] = [[], []];
  const [inside, only_for, shut, own_programs] = [new Map<Name, Name>(), new Map<Name, readonly Name[]>(), new Map<Name, number>(), new Map<Name, OwnPrograms>()];
  let [all_shut, rented, wait_seconds]: [number | null, SaidOfRented | null, number | null] = [null, null, null];

  const lineOf = (path: readonly string[]) => 'value' in file ? file.line(path) : 1;
  const lines = new Map<Name, number>();
  const names_: Names[] = [];
  const shownWay = (path: readonly string[]) => path.filter((name): name is Name => isName(name));
  function bad(path: readonly string[], why: Wrong['why'], on?: Name | null, more: Pick<Wrong, 'meant' | 'keeps'> & { readonly holds?: number } = {}): void {
    if (wrong.some((one) => one.path.join('\n') === shownWay(path).join('\n'))) return;
    if (on === null) all_shut = now; else if (on !== undefined) shut.set(on, now);
    wrong.push({ path: shownWay(path), why, holds: null, line: lineOf(path), ...more, ...on !== undefined && { shuts: { on } } });
  }
  const isTwice = (path: readonly string[]) => 'value' in file && file.twice.some((one) => one.join('\n') === path.join('\n'));
  const each = (path: readonly string[], some: unknown, does: (path: readonly string[], value: unknown, name: string) => void) => {
    const those = fieldsOf(some);
    if (!those) return bad(path, 'wrong-value');
    for (const [name, value] of those) if (isTwice([...path, name])) bad([...path, name], 'wrong-value'); else does([...path, name], value, name);
  };
  /** `as`: the way under which the rest of the program knows it. */
  const take = (path: readonly string[], as: Entry['path'], value: unknown, reads: Judges | undefined, may: May = {}, on?: Name) => {
    if (!reads) return bad(path, 'unknown-field', on);
    const entry = entryOf(as, value, reads, { nests: true, ...may });
    if (entry) entries.push(entry); else bad(path, 'wrong-value', on);
  };
  const lastResort = (path: readonly string[], of: readonly Name[], value: unknown) => {
    const lets = flag(value);
    if (lets === undefined) bad(path, 'wrong-value');
    else if (!lets) entries.push({ path: [...of, 'lastMemoryGb' as Name], value: 0, until: null, then: null, on: null });
  };

  function forAll(path: readonly string[], value: unknown, name: string): void {
    if (name === 'room') take(path, [name as Name], value, FIELDS.computer.room);
    else if (name === 'last_resort') lastResort(path, [], value);
    else if (name === 'limits') each(path, value, (way, its, field) => {
      if (field !== 'setAside') return take(way, [field as Name], its, readerOf(LIMITS_FOR_ALL, field));
      each(way, its, (project, commands, called) => each(project, commands, (command, cores, words) =>
        isName(called) && isCommandWord(words) ? take(command, [field as Name, called, words], cores, FIELDS.setAside, { names: true }) : bad(command, 'wrong-value')));
    });
    else if (name === 'older') each(path, value, (way, its, field) => {
      if (field !== 'waitSeconds') return take(way, [field as Name], its, readerOf(OLDER_FOR_ALL, field));
      const seconds = wait(its);
      if (seconds === undefined) bad(way, 'wrong-value'); else wait_seconds = seconds;
    });
    else bad(path, 'unknown-field');
  }
  function ofRented(path: readonly string[], value: unknown, name: Name): void {
    if (rented) return bad(path, 'wrong-value');
    const its: { most: number | null; empty_minutes: number | null; day: number | null; month: number | null } = { most: null, empty_minutes: null, day: null, month: null };
    const reads = { most, day: dollars, month: dollars, empty_minutes: minutes };
    const fields = fieldsOf(value);
    const isSaid = fields?.some(([field]) => field === 'most') === true;
    const isOther = (field: string) => ['service', 'day', 'month', 'empty_minutes'].some((one) => isSlip(field, one) || field.toLowerCase().startsWith(one));
    let unsure_most = false;
    const unsure = (way: readonly string[], why: Wrong['why'], meant?: Name) => { unsure_most = true; bad(way, why, undefined, { keeps: true, ...meant && { meant } }); };
    if (!fields) unsure(path, 'wrong-value'); else if (isTwice([...path, 'most'])) unsure([...path, 'most'], 'wrong-value');
    if (fields) each(path, value, (way, some, field) => {
      if (field === 'service') { if (some !== 'boat') bad(way, 'wrong-value'); return; }
      // Without a word on `most` the default holds, and that can be more than what somebody has tried to say.
      if (!(field in reads)) return isSaid || isOther(field) ? bad(way, 'unknown-field') : unsure(way, 'unknown-field', isSlip(field, 'most') ? 'most' as Name : undefined);
      const number = reads[field as keyof typeof reads](some);
      if (number !== undefined) its[field as keyof typeof reads] = number; else if (field === 'most') unsure(way, 'wrong-value'); else bad(way, 'wrong-value');
    });
    const { day, month } = its;
    if ((day === null) !== (month === null)) bad(path, 'wrong-value');
    rented = { name, most: its.most, unsure_most, lines: { most: lineOf([...path, 'most']), day: lineOf([...path, 'day']), month: lineOf([...path, 'month']) }, empty_minutes: its.empty_minutes, money: day !== null && month !== null ? { day, month } : null };
  }
  function ofOne(path: readonly string[], value: unknown, name: Name): void {
    const as = (...rest: readonly string[]) => ['computers', name, ...rest] as readonly string[] as Entry['path'];
    if (!fieldsOf(value) || isTwice(path)) return bad(path, 'wrong-value', name);
    const ofRentedOnes = fieldsOf(value)?.some(([field]) => field === 'rented') === true;
    const isGuard = (field: string) => (GUARDS as readonly string[]).includes(field);
    let isCoresWrong = false;
    const coresWrong = (way: readonly string[], why: Wrong['why'], meant?: Name) => { isCoresWrong = true; bad(way, why, undefined, { holds: 0, ...meant && { meant } }); };
    for (const [field, its] of fieldsOf(value) ?? []) {
      const way = [...path, field];
      // The rented ones are all alike and nobody knows them by a name before, so none of these can hold for them.
      if (isGuard(field) && (ofRentedOnes || isTwice(way))) bad(way, 'wrong-value', name);
      else if (field === 'cores' && isTwice(way)) coresWrong(way, 'wrong-value');
      else if (isTwice(way)) bad(way, 'wrong-value');
      else if (field === 'inside') { const on = text(isName)(its); if (on === undefined || on === name) bad(way, 'wrong-value', name); else { inside.set(name, on); names_.push({ name: on, path: as('inside'), line: lineOf(way) }); } }
      else if (field === 'only_for') { const those = names(its); if (!those?.length) bad(way, 'wrong-value', name); else only_for.set(name, those); }
      // What it says goes before the word of the computer itself, whether it is the last one.
      else if (field === 'takes') for (const one of [field, 'last']) take(way, as(one), its, TAKES, {}, name);
      else if (field === 'person') take(way, as(field), its, FIELDS.only.person);
      else if (field === 'gives') each(way, its, (deep, share, mode) => take(deep, as(field, mode), share, readerOf(FIELDS.gives, mode)));
      else if (field === 'own_programs') { const those = ownPrograms(its); if (those) own_programs.set(name, those); else bad(way, 'wrong-value'); }
      else if (field === 'rented') ofRented(way, its, name);
      else if (field === 'room') take(way, as(field), its, FIELDS.computer.room);
      else if (field === 'last_resort') lastResort(way, ['computers' as Name, name], its);
      else if (field === 'limits') each(way, its, (deep, some, limit) => take(deep, as(limit), some, readerOf(LIMITS_OF_ONE, limit)));
      else if (field === 'older') each(way, its, (deep, some, called) => take(deep, as(called), some, readerOf(OLDER_OF_ONE, called), {}, called === 'takes' ? name : undefined));
      else if (field !== 'cores') {
        const guard = guardMeantBy(field);
        if (!guard && isNear(field, 'cores', 1)) coresWrong(way, 'unknown-field', 'cores' as Name);
        else bad(way, 'unknown-field', guard && name, guard && { meant: guard as Name });
      }
    }
    // Goes before any number under `limits`, so it is read last. Whoever writes it means a computer that should give nothing.
    const { cores } = value as { readonly cores?: unknown };
    const way = [...path, 'cores'];
    const entry = cores === undefined || isTwice(way) ? null : entryOf(as('cores'), cores, (some) => some === 0 ? some : undefined, { nests: true, ends: true });
    if (entry === undefined) coresWrong(way, 'wrong-value');
    if (isCoresWrong) entries.push({ path: as('cores'), value: 0, until: null, then: null, on: null }); else if (entry) entries.push(entry);
  }

  /** Something beside the two blocks. What stands in it may keep something away from a computer. */
  function besides(name: string, its: ReturnType<typeof fieldsOf>): void {
    if (isNear(name, 'computers')) return bad([name], 'unknown-field', null, { meant: 'computers' as Name });
    if (!its?.length || isNear(name, 'all', 1)) return bad([name], 'unknown-field');
    // Whoever writes a computer beside the others meant it to be one of them. Of another block nobody can tell of which ones it speaks, and that harms only when it keeps something away.
    const isComputer = its.some(([field]) => (FIELDS_OF_ONE as ReadonlySet<string>).has(field) || guardMeantBy(field));
    bad([name], 'unknown-field', isComputer ? isName(name) ? name : null : its.some(([, one]) => guards(one)) ? null : undefined);
  }
  for (const [name, value] of all) {
    if (name === 'form') continue;
    if (name === 'computers') {
      const those = fieldsOf(value);
      if (!those || isTwice([name])) { bad([name], 'wrong-value', null); continue; }
      for (const [called, its] of those) if (isName(called)) { lines.set(called, lineOf([name, called])); names_.push({ name: called, path: [name as Name, called], line: lineOf([name, called]) }); ofOne([name, called], its, called); } else bad([name], 'wrong-value');
    } else if (name === 'all' && !isTwice([name])) each([name], value, forAll);
    else if (name === 'all') bad([name], 'wrong-value');
    else besides(name, fieldsOf(value));
  }
  // One that runs inside another one speaks for nobody, so nothing runs inside it.
  const inner = [...inside].filter(([, on]) => inside.has(on)).map(([name]) => name);
  for (const name of inner) { inside.delete(name); bad(['computers', name, 'inside'], 'wrong-value', name); }
  const places: Places = { inside, only_for, shut, rented: (rented as SaidOfRented | null)?.name ?? null, all_shut };
  return { tuned: { entries, wrong: wrong.toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)), places }, own_programs, rented, wait_seconds, lines, names: names_ };
}

/** The same file with these numbers of the rented ones. Nothing when nobody can read it. */
export function withRented(written: string, numbers: { readonly most?: number; readonly day?: number; readonly month?: number }): SettingsText | undefined {
  const all = placed(written);
  if (!('value' in all)) return undefined;
  const computers = fieldsOf((all.value as { readonly computers?: unknown } | null)?.computers) ?? [];
  const [name = computers.some(([called]) => called === 'Rented') ? 'Rented ones' : 'Rented'] = computers.flatMap(([called, its]) => fieldsOf(its)?.some(([field]) => field === 'rented') ? [called] : []);
  const isNew = !computers.some(([called, its]) => called === name && fieldsOf(its)?.some(([field]) => field === 'rented'));
  let text = written;
  for (const [field, value] of isNew ? [['', { service: 'boat', ...numbers }] as const] : Object.entries(numbers)) {
    const next = placed(text);
    if (!('value' in next)) return undefined;
    text = isNew ? next.with(['computers', name], { rented: value }) : next.with(['computers', name, 'rented', field], value);
  }
  return isSettingsText(text) ? text : undefined;
}
