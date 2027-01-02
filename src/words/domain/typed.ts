// Reads what a person or an agent typed after `lease`. Nothing is asked here, and nothing is guessed: what does not fit is said.
import { secretInWords } from '../../code/offers.ts';
import type { GuardOrder } from '../../talk/offers.ts';
import { SESSIONS } from '../../shared/domain/sessions.ts';
import { rentTyped, type RentTyped } from './rent.ts';
import { setTyped, type SetTyped } from './settings.ts';
import { hourOrDay, type When } from './hours.ts';
import { isCommandWord, isName, isWholePath, type CommandWord, type Name, type WholePath } from '../../shared/domain/texts.ts';

export type Options = {
  readonly system?: 'any' | 'linux' | 'macos'; readonly needs: readonly ('arm' | 'memory')[]; readonly minutes?: number;
  readonly here: boolean; readonly landing: boolean; readonly short: boolean; readonly alone: boolean; readonly again: boolean; readonly clean: boolean; readonly now: boolean;
  readonly pair: Name | null; readonly what: Name | null; readonly as: Name | null;
};
/** Why the words are no command. `option` and `said` are what stands there. */
export type WrongWords =
  | { readonly why: 'nothing' | 'no-command' | 'names-a-computer' | 'pair-without-alone' | 'minutes' | 'max' | 'json-needs-since' | 'for-and-because' }
  | { readonly why: 'system' | 'need' | 'since' | 'days'; readonly said: string }
  | { readonly why: 'option'; readonly option: string }
  | { readonly why: 'without-value'; readonly option: string }
  | { readonly why: 'red' }
  | { readonly why: 'number'; readonly of: 'wait' | 'cancel' | 'first' }
  | { readonly why: 'usage'; readonly of: Later | 'guard' | 'report' | 'project' | 'rent' | 'settings' | 'set' | 'out' | 'in' | 'pause' | 'go' | 'full' | 'shared' | 'first' | 'avoid' | 'leave' | 'status' | 'check' | 'help' };
/** Commands of the design that this program does not have yet. */
export const LATER = ['key', 'share', 'join'] as const;
export type Later = (typeof LATER)[number];
/** The programs in which agents work. `null` is one that this version does not know. */
export const HOSTS = ['claude', 'codex', 'copilot'] as const;
/** `failed`: a command of the agent has just ended red. Codex tells no hook that alone. */
const MOMENTS = ['start', 'child', 'failed'] as const;
export type Moment = (typeof MOMENTS)[number];
export type Host = { readonly name: (typeof HOSTS)[number]; readonly moment: Moment };
export type Typed =
  | { readonly do: 'job'; readonly resource: 'cpu' | 'gpu'; readonly command: readonly string[]; readonly options: Options }
  | { readonly do: 'wait'; readonly number: Name; /** Milliseconds, or nothing for as long as it takes. */ readonly most: number | null }
  | { readonly do: 'cancel' | 'first'; readonly number: Name }
  /** Once more what was red in that job, on the files as they are now. */
  | { readonly do: 'red'; readonly number: Name }
  /** `all`: every job and computer, and not only what matters to whoever asks. */
  | { readonly do: 'status'; readonly as: 'short' | 'all' | 'json' }
  | { readonly do: 'check'; readonly json: boolean }
  /** `of` is a computer or a group, and nothing for this one. `lasts` is in milliseconds. `as` is the program that asks. */
  | { readonly do: 'out'; readonly of: Name | null; readonly lasts: number | null; readonly because: Name | null; readonly as: Name | null }
  | { readonly do: 'in'; readonly of: Name | null; readonly as: Name | null }
  /** What a person says for a while. `json`: a program reads the answer. */
  | ByHandTyped
  /** `of`: a silent computer that somebody at the queue lets go of, and nothing for this one. */
  | { readonly do: 'leave'; readonly of: Name | null }
  | { readonly do: 'help'; readonly about: 'all' | 'agents' | 'trust' | 'fault' }
  /** The start of a session, or of an agent that another one has started, or a command that failed. Nobody is told off here: a session never stops for this. */
  | { readonly do: 'hook'; readonly host: Host | null }
  | { readonly do: 'report'; readonly days: number; readonly project: Name | null }
  /** One line for each job that has ended since that moment. */
  | { readonly do: 'report-lines'; readonly since: number }
  | { readonly do: 'format' }
  | { readonly do: 'try'; readonly command: readonly string[] }
  /** `null`: how renting stands. */
  | { readonly do: 'rent'; readonly rent: RentTyped | null }
  | { readonly do: 'settings'; readonly json: boolean }
  | { readonly do: 'set'; readonly set: SetTyped }
  /** Nothing: how it stands. */
  | { readonly do: 'guard'; readonly how: GuardOrder }
  | { readonly do: 'later'; readonly word: Later }
  | { readonly do: 'wrong'; readonly wrong: WrongWords };

export type ByHandTyped =
  | { readonly do: 'pause'; readonly until: When | null; readonly because: Name | null; readonly json: boolean }
  | { readonly do: 'go-on'; readonly json: boolean }
  /** `ends`: it goes first no more. */
  | { readonly do: 'project-first'; readonly project: Name; readonly until: When | null; readonly ends: boolean; readonly json: boolean }
  /** `of`: as below. `anyway`: also when no other computer could run the jobs of that project. */
  | { readonly do: 'avoid'; readonly of: Name; readonly project: Name; readonly until: When; readonly because: Name; readonly anyway: boolean; readonly json: boolean }
  | { readonly do: 'avoid-ends'; readonly of: Name; readonly project: Name; readonly json: boolean }
  /** `of` is a computer or a group. `ends`: the word is over now. */
  | { readonly do: 'mode'; readonly is: 'full' | 'shared'; readonly of: Name; readonly until: When | null; readonly ends: boolean; readonly json: boolean };

const wrong = (what: WrongWords): Typed => ({ do: 'wrong', wrong: what });
const isOf = <T extends string>(some: string | undefined, of: readonly T[]): some is T => (of as readonly (string | undefined)[]).includes(some);

const FLAGS = ['here', 'landing', 'short', 'alone', 'again', 'clean', 'now'] as const;
const VALUES = ['system', 'need', 'minutes', 'pair', 'what', 'as'] as const;
export const MINUTES_MOST = 600;
const NONE: Options = { needs: [], here: false, landing: false, short: false, alone: false, again: false, clean: false, now: false, pair: null, what: null, as: null };

/** What a person calls a job: `412`, or `Heron-1` for one of the line of that computer. */
export const isNumber = (text: string | undefined): text is Name => text !== undefined && isName(text) && /^(?:\S.*-)?[1-9]\d{0,14}$/.test(text);

/** `10m`, `90s` or `1h`; a number alone means minutes. */
export function lasting(text: string | undefined): number | undefined {
  const [, many, unit = 'm'] = /^(\d{1,6})(s|m|h)?$/.exec(text ?? '') ?? [];
  return many === undefined ? undefined : Number(many) * { s: 1_000, m: 60_000, h: 3_600_000 }[unit as 's' | 'm' | 'h'];
}

/** The options may stand before `cpu` or after it, up to `--` or to the first word that is none. */
function job(words: readonly string[]): Typed {
  const left = [...words];
  let resource: 'cpu' | 'gpu' | undefined;
  let options = NONE;
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    if (word === '--') break;
    if (!resource && isOf(word, ['cpu', 'gpu'])) { resource = word; continue; }
    if (!word.startsWith('--')) return wrong({ why: 'no-command' });
    const [name = '', beside] = word.slice(2).split(/=(.*)/s);
    if (name === 'on') return wrong({ why: 'names-a-computer' });
    if (isOf(name, FLAGS) && beside === undefined) { options = { ...options, [name]: true }; continue; }
    if (!isOf(name, VALUES)) return wrong({ why: 'option', option: word });
    const value = beside ?? left.shift();
    if (value === undefined || value === '--' || !isName(value)) return wrong({ why: 'without-value', option: `--${name}` });
    if (name === 'system') { if (!isOf(value, ['any', 'linux', 'macos'])) return wrong({ why: 'system', said: value }); options = { ...options, system: value }; }
    else if (name === 'need') {
      const needs = value.split(',').map((one) => one.trim());
      const odd = needs.find((one) => !isOf(one, ['arm', 'memory']));
      if (odd !== undefined) return wrong({ why: 'need', said: odd });
      options = { ...options, needs: needs.filter((one) => isOf(one, ['arm', 'memory'])) };
    } else if (name === 'minutes') {
      const minutes = /^\d{1,4}$/.test(value) ? Number(value) : 0;
      if (minutes < 1 || minutes > MINUTES_MOST) return wrong({ why: 'minutes' });
      options = { ...options, minutes };
    } else options = { ...options, [name]: value };
  }
  if (!resource || !left.length || !left[0]) return wrong({ why: 'no-command' });
  if (options.pair !== null && !options.alone) return wrong({ why: 'pair-without-alone' });
  return { do: 'job', resource, command: left, options: options.short ? { ...options, minutes: 1 } : options };
}

/** A program that takes a computer out can end before it has put it back, so it always says for how long. */
function outOrIn(does: 'out' | 'in', words: readonly string[]): Typed {
  const left = [...words];
  const said: { of?: Name; for?: Name; because?: Name; as?: Name } = {};
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    const [name = '', beside] = word.startsWith('--') ? word.slice(2).split(/=(.*)/s) : ['of', word];
    if (!isOf(name, does === 'out' ? ['of', 'for', 'because', 'as'] : ['of', 'as']) || said[name] !== undefined || (name === 'of' && word.startsWith('--'))) return wrong({ why: 'usage', of: does });
    const value = beside ?? left.shift();
    if (value === undefined || !isName(value)) return name === 'of' ? wrong({ why: 'usage', of: does }) : wrong({ why: 'without-value', option: `--${name}` });
    said[name] = value;
  }
  const { of = null, because = null, as = null } = said;
  if (does === 'in') return { do: does, of, as };
  const lasts = said.for === undefined ? null : lasting(said.for);
  if (!lasts && lasts !== null) return wrong({ why: 'usage', of: does });
  return (lasts === null) !== (because === null) || (as !== null && lasts === null) ? wrong({ why: 'for-and-because' }) : { do: does, of, lasts, because, as };
}

/** Which options each of these takes beside `--json`. What stands alone is `of`. */
const WITH = { pause: ['until', 'because'], first: ['project', 'until'], full: ['of', 'until'], shared: ['of', 'until'], avoid: ['of', 'project', 'until', 'because'] } as const;
function byHand(first: 'pause' | 'go' | 'full' | 'shared' | 'first' | 'avoid', words: readonly string[]): Typed {
  const usage = wrong({ why: 'usage', of: first });
  if (first === 'go') return words[0] !== 'on' || words.length > 2 || (words.length === 2 && words[1] !== '--json') ? usage : { do: 'go-on', json: words.length === 2 };
  const left = [...words];
  let [json, ends, anyway, until]: [boolean, boolean, boolean, When | null] = [false, false, false, null];
  const said: { of?: Name; because?: Name; project?: Name } = {};
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    if (word === '--json') { json = true; continue; }
    if (word === '--end' && first !== 'pause') { ends = true; continue; }
    if (word === '--anyway' && first === 'avoid') { anyway = true; continue; }
    const [name = '', beside] = word.startsWith('--') ? word.slice(2).split(/=(.*)/s) : ['of', word];
    if (!isOf(name, WITH[first]) || (name === 'of' && (word.startsWith('--') || said.of !== undefined))) return usage;
    const value = beside ?? left.shift();
    if (value === undefined || !isName(value)) return name === 'of' ? usage : wrong({ why: 'without-value', option: `--${name}` });
    if (name !== 'until') { said[name] = value; continue; }
    const when = hourOrDay(value);
    if (!when) return usage;
    until = when;
  }
  if (first === 'pause') return { do: first, until, because: said.because ?? null, json };
  if (first === 'first') return said.project === undefined || (ends && until !== null) ? usage : { do: 'project-first', project: said.project, until, ends, json };
  if (first === 'avoid') {
    const { of, project, because } = said;
    if (of === undefined || project === undefined) return usage;
    if (ends) return until !== null || because !== undefined || anyway ? usage : { do: 'avoid-ends', of, project, json };
    return until === null || because === undefined ? usage : { do: 'avoid', of, project, until, because, anyway, json };
  }
  return said.of === undefined || (ends && until !== null) ? usage : { do: 'mode', is: first, of: said.of, until, ends, json };
}

/** The record keeps no more. */
const DAYS_MOST = 90;
const MOMENT = /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/;
function report(words: readonly string[]): Typed {
  const left = [...words];
  let [json, days, project, since]: [boolean, number | undefined, Name | undefined, number | undefined] = [false, undefined, undefined, undefined];
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    if (word === '--json') { json = true; continue; }
    const [name = '', beside] = word.startsWith('--') ? word.slice(2).split(/=(.*)/s) : [];
    if (!isOf(name, ['days', 'project', 'since'])) return wrong({ why: 'usage', of: 'report' });
    const value = beside ?? left.shift();
    if (value === undefined || !isName(value)) return wrong({ why: 'without-value', option: `--${name}` });
    if (name === 'project') { project = value; continue; }
    const number = name === 'days' ? Number(/^\d{1,3}$/.exec(value)?.[0] ?? Number.NaN) : MOMENT.test(value) ? Date.parse(value) : Number.NaN;
    if (Number.isNaN(number) || (name === 'days' && (number < 1 || number > DAYS_MOST))) return wrong({ why: name, said: value });
    if (name === 'days') days = number; else since = number;
  }
  if (json) return since === undefined ? wrong({ why: 'json-needs-since' }) : days === undefined && project === undefined ? { do: 'report-lines', since } : wrong({ why: 'usage', of: 'report' });
  return since === undefined ? { do: 'report', days: days ?? 1, project: project ?? null } : wrong({ why: 'json-needs-since' });
}
function project([what, ...words]: readonly string[]): Typed {
  if (what === 'format' && !words.length) return { do: 'format' };
  const command = words[0] === '--' ? words.slice(1) : words;
  return what === 'try' && command[0] && !command[0].startsWith('--') ? { do: 'try', command } : wrong({ why: 'usage', of: 'project' });
}

export function typed(words: readonly string[]): Typed {
  const [first, second, ...more] = words;
  if (first === undefined) return wrong({ why: 'nothing' });
  if (first === 'help' || first === '--help' || first === '-h') {
    if (second === undefined) return { do: 'help', about: 'all' };
    return isOf(second, ['agents', 'trust', 'fault']) && !more.length ? { do: 'help', about: second } : wrong({ why: 'usage', of: 'help' });
  }
  if (first === '--red') return isNumber(second) && !more.length ? { do: 'red', number: second } : wrong({ why: 'red' });
  if (first === 'hook') return { do: 'hook', host: isOf(second, MOMENTS) && isOf(more[0], HOSTS) && !(more[0] === 'codex' && second === 'failed') ? { name: more[0], moment: second } : null };
  if (first === 'check') return second === undefined ? { do: first, json: false } : second === '--json' && !more.length ? { do: first, json: true } : wrong({ why: 'usage', of: first });
  if (first === 'status') return second === undefined ? { do: first, as: 'short' } : isOf(second, ['--all', '--json']) && !more.length ? { do: first, as: second === '--all' ? 'all' : 'json' } : wrong({ why: 'usage', of: first });
  if (first === 'first' && second?.startsWith('--')) return byHand(first, words.slice(1));
  if (isOf(first, ['wait', 'cancel', 'first'])) {
    if (!isNumber(second)) return wrong({ why: 'number', of: first });
    if (first !== 'wait') return more.length ? wrong({ why: 'number', of: first }) : { do: first, number: second };
    if (!more.length) return { do: 'wait', number: second, most: null };
    const most = more[0] === '--max' && more.length === 2 ? lasting(more[1]) : undefined;
    return most === undefined ? wrong({ why: 'max' }) : { do: 'wait', number: second, most };
  }
  if (isOf(first, ['out', 'in'])) return outOrIn(first, words.slice(1));
  if (isOf(first, ['pause', 'go', 'full', 'shared', 'avoid'])) return byHand(first, words.slice(1));
  if (first === 'leave') return second === undefined ? { do: first, of: null } : more.length || second.startsWith('--') || !isName(second) ? wrong({ why: 'usage', of: first }) : { do: first, of: second };
  if (first === 'report') return report(words.slice(1));
  if (first === 'rent') {
    const rent = rentTyped(words.slice(1));
    return rent === undefined ? wrong({ why: 'usage', of: first }) : { do: first, rent };
  }
  if (first === 'settings') return second === undefined ? { do: first, json: false } : second === '--json' && !more.length ? { do: first, json: true } : wrong({ why: 'usage', of: first });
  if (first === 'set') { const set = setTyped(words.slice(1)); return set ? { do: first, set } : wrong({ why: 'usage', of: first }); }
  if (first === 'guard') {
    const how = second === undefined ? null : !isOf(second, ['on', 'off']) ? undefined : !more.length ? second : second === 'on' && more.length === 1 && more[0] === '--only-says' ? 'only-says' : undefined;
    return how === undefined ? wrong({ why: 'usage', of: first }) : { do: first, how };
  }
  if (first === 'project') return project(words.slice(1));
  return isOf(first, LATER) ? { do: 'later', word: first } : job(words);
}

/** Where a name leads that somebody typed in a folder. */
function from(folder: string, name: string): string {
  const out: string[] = [];
  for (const part of `${name.startsWith('/') ? '' : folder}/${name}`.split('/')) { if (part === '..') out.pop(); else if (part !== '' && part !== '.') out.push(part); }
  return `/${out.join('/')}`;
}
/**
 * What stands around the command: whose job it is, whether the job ends with the command, and whether it was typed inside a job,
 * which has its place already. `result` is the file in which somebody wants to read how it ended.
 */
export type Own = { readonly title: Name | null; readonly tied: boolean; readonly inside: boolean; readonly result: WholePath | null; /** What the program of an agent calls its session. It never leaves this command. */ readonly session: string | null };
export const ownOf = ({ LEASE_WHO: who = '', LEASE_TIED: tied, LEASE_RUN: run = '', LEASE_RESULT: result = '', ...rest }: Readonly<Record<string, string | undefined>>, folder: WholePath): Own => {
  const file = from(folder, result);
  return { title: isName(who) ? who : null, tied: tied === 'yes', inside: run !== '', result: result !== '' && isWholePath(file) ? file : null, session: SESSIONS.map((one) => rest[one]).find(Boolean) ?? null };
};

const NAME_MOST = 200;
/** The name in what a program printed that was asked who types: its first line. */
export function whoIn(printed: string): Name | null {
  const [line = ''] = printed.split('\n', 1);
  const name = line.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, NAME_MOST).toWellFormed();
  return isName(name) ? name : null;
}

const SHOWN_MOST = 120;
/** The whole command, for a program on this computer that looks for a name in it. Nothing when something in it looks like a password. */
export function wholeOf(command: readonly string[]): CommandWord | null {
  const whole = command.join(' ');
  return isCommandWord(whole) && !secretInWords(command) ? whole : null;
}
/** All that was typed behind `lease`, word by word, so that the same can be typed once more. Nothing when something in it looks like a password. */
export function wordsOf(words: readonly string[]): readonly CommandWord[] | null {
  const all = words.filter(isCommandWord);
  return all.length === words.length && !secretInWords(words) ? all : null;
}
/** The same as `lease status` shows it to a person. Nothing when no line can hold it. */
export function shownOf(command: CommandWord | null): Name | null {
  const whole = (command ?? '').replace(/\s+/g, ' ').trim();
  const text = whole.length > SHOWN_MOST ? `${whole.slice(0, SHOWN_MOST).toWellFormed()}...` : whole;
  return isName(text) ? text : null;
}
