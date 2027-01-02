import { isCommandWord, isFileName, isFolderName, isName, isVariable, isVolumeName, type CommandWord, type FileName, type FolderName, type Name, type Variable, type VolumeName } from '../../shared/domain/texts.ts';
import { KINDS, type Kind } from '../../shared/domain/ways.ts';
import { actsOutside } from './command.ts';
import type { InShares, Need, Prepare, Program, System, Wants, Wrong } from './found.ts';
import { isObject, listOf } from './json.ts';
import { secretIn } from './secrets.ts';
import { ownCommand, type Own } from './ways.ts';

/** What an entry says of how its job is done, and what it may say anew for one system. */
type Done = {
  readonly programs: readonly Program[]; readonly prepare: Prepare | null; readonly keep: readonly FileName[]; readonly bring: readonly FileName[]; readonly variables: readonly Variable[];
  /** Docker volumes that jobs share and that stay. */
  readonly volumes: readonly VolumeName[];
};
/** `command`: in place of what was typed. `null`: as it was typed. */
export type NamedWay = Done & { readonly command: Own | null };
export type Named = Done & {
  /** As it stands in the file, a star at its end included. */
  readonly command: CommandWord; readonly name: Name | null; readonly system: System; readonly needs: readonly Need[];
  /** A way for each system, with what the entry says wherever the way says nothing. */
  readonly on?: Readonly<Record<Kind, NamedWay>>;
  readonly minutes: number | null; readonly quiet_minutes: number | null; readonly cores: number | null; readonly remember: boolean; readonly gap: number | null;
  /** `no`: it cannot work on a rented computer. `null`: it does not say. */
  readonly rent: 'no' | 'default' | 'large' | null;
  /** How the command takes one of several shares of its work, and how many there may be. */
  readonly shares: InShares | null;
};
export type Settings = { readonly not_secret: readonly FileName[]; readonly history: readonly FolderName[]; readonly jobs: readonly Named[] };

const LONGEST = 600;
const WIDEST = 64;
const SHARES_MOST = 64;
/** Above this a number says how the program was ended, and not what it found. */
const EXITS = 124;
const STAR = /[*?[\]!\\]/;
const text = (json: unknown) => typeof json === 'string' && json.trim() !== '' && isCommandWord(json) && !/[\0-\x08\x0b-\x1f]/.test(json) ? json : undefined;
const inside = (json: unknown) => typeof json === 'string' && isFileName(json) && !json.split('/').includes('.git') ? json : undefined;
const plain = (json: unknown) => { const name = inside(json); return name && !STAR.test(name) && name.split('/').some((one) => one !== '' && one !== '.') ? name : undefined; };
const minutes = (json: unknown) => Number.isInteger(json) && (json as number) > 0 && (json as number) <= LONGEST ? json as number : undefined;
const yes = (json: unknown) => typeof json === 'boolean' ? json : undefined;
const rent = (json: unknown): Named['rent'] | undefined => json === 'large' ? json : json === true ? 'default' : json === false ? 'no' : undefined;
const shares = (json: unknown): InShares | undefined => {
  if (!isObject(json) || Object.keys(json).some((one) => one !== 'words' && one !== 'most')) return undefined;
  const [words, most] = [text(json.words), json.most];
  const isCut = words !== undefined && ['{k}', '{n}'].every((sign) => words.includes(sign)) && !/['"\\]/.test(words);
  return isCut && Number.isInteger(most) && (most as number) >= 2 && (most as number) <= SHARES_MOST ? { words, most: most as number } : undefined;
};
const oneOf = <T extends string>(all: readonly T[]) => (json: unknown) => all.find((one) => one === json);
const branch = (json: unknown) => typeof json === 'string' && isFolderName(json) && /^[\w./-]+$/.test(json) && !json.startsWith('-') ? json : undefined;
const program = (json: unknown): Program | undefined => {
  const [, name, least] = typeof json === 'string' ? /^([^<>=]+?)(?:\s*>=\s*(\d[\w.]*))?$/.exec(json) ?? [] : [];
  return name !== undefined && isName(name) && !secretIn(name) ? { name, least: least !== undefined && isName(least) ? least : null } : undefined;
};
const volume = (json: unknown) => typeof json === 'string' && isVolumeName(json) ? json : undefined;
const lists = <T>(one: (json: unknown) => T | undefined) => (json: unknown) => listOf(json, one);
const variables = (json: unknown) => isObject(json) ? listOf(Object.entries(json).map(([name, value]) => typeof value === 'string' ? `${name}=${value}` : null), (one) => typeof one === 'string' && isVariable(one) ? one : undefined) : undefined;

const FIELDS = ['command', 'name', 'system', 'needs', 'programs', 'prepare', 'prepareAgainFor', 'keep', 'volumes', 'bring', 'env', 'minutes', 'quietMinutes', 'cores', 'remember', 'gap', 'rent', 'shares', 'on'];
/** What may differ on a system. No Mac is ever rented. */
const DIFFERS = ['command', 'programs', 'prepare', 'prepareAgainFor', 'keep', 'volumes', 'bring', 'env'];
const IN_WAY: Readonly<Record<Kind, readonly string[]>> = { linux: [...DIFFERS, 'rent'], macos: DIFFERS };
const OUTER = ['form', 'notSecret', 'history', 'jobs'];
const field = (name: string) => isName(name) ? name : null;

/** Everything that is wrong comes at once, because whoever mends the file is waiting. */
export function settingsOf(said: { readonly [field: string]: unknown }): { readonly settings: Settings } | { readonly wrong: readonly Wrong[] } {
  const wrong: Wrong[] = [];
  const take = <T, U>(from: { readonly [field: string]: unknown }, name: string, reads: (json: unknown) => T | undefined, wants: Wants, without: U, where: Partial<Wrong> = {}): T | U => {
    const json = from[name];
    if (json === undefined) return without;
    const got = reads(json);
    if (got !== undefined && !secretIn(JSON.stringify(json))) return got;
    wrong.push({ ...where, field: field(name), ...got === undefined ? { why: 'wrong-value', wants } : { why: 'looks-like-password' } });
    return without;
  };
  const known = (from: object, names: readonly string[], where: Partial<Wrong> = {}) => { for (const name of Object.keys(from)) if (!names.includes(name)) wrong.push({ ...where, why: 'no-such-field', field: field(name) }); };

  /** What the entry says, or a way, where the entry is what holds for all that the way does not say. */
  type Said = { readonly text: CommandWord | null; readonly again_for: readonly FileName[]; readonly rent: Named['rent'] } & Omit<Done, 'prepare'>;
  const NOTHING: Said = { text: null, again_for: [], rent: null, programs: [], keep: [], bring: [], variables: [], volumes: [] };
  const done = (json: { readonly [field: string]: unknown }, { text: prepare, again_for, ...from }: Said, where: Partial<Wrong>): Said => {
    for (const name of ['command', 'prepare']) if (text(json[name]) !== undefined && actsOutside(text(json[name]) as string)) wrong.push({ ...where, why: 'acts-outside', field: field(name) });
    const its = {
      text: take(json, 'prepare', text, 'text', prepare, where), again_for: take(json, 'prepareAgainFor', lists(plain), 'files-inside', again_for, where),
      programs: take(json, 'programs', lists(program), 'texts', from.programs, where), volumes: take(json, 'volumes', lists(volume), 'volumes', from.volumes, where),
      keep: take(json, 'keep', lists(plain), 'folders-inside', from.keep, where), bring: take(json, 'bring', lists(inside), 'files-that-come', from.bring, where),
      variables: take(json, 'env', variables, 'variables', from.variables, where), rent: take(json, 'rent', rent, 'rent', from.rent, where),
    };
    if (json.programs !== undefined && its.programs.some(({ name, least }) => name.startsWith('/') && least !== null)) wrong.push({ ...where, why: 'version-of-path', field: field('programs') });
    return its;
  };
  const isWrong = (name: string, where: Partial<Wrong>) => wrong.some((one) => one.job === where.job && (one.on === undefined || one.on === where.on) && one.field === name);
  const hasDocker = ({ programs }: Pick<Done, 'programs'>) => programs.some(({ name }) => name === 'docker');
  /** Asked of each way, or of the entry when it has none. */
  const volumesNeedDocker = (its: Said, where: Partial<Wrong>) => { if (its.volumes.length && !hasDocker(its) && !isWrong('programs', where)) wrong.push({ ...where, why: 'without-docker', field: field('volumes') }); };
  const doneAs = ({ text: prepare, again_for, rent: _, ...its }: Said): Done => ({ ...its, prepare: prepare === null ? null : { text: prepare, again_for } });
  function wayOn(kind: Kind, json: unknown, entry: Said, command: CommandWord | undefined, job: Partial<Wrong>): { readonly way: NamedWay; readonly rent: Named['rent'] } {
    const where = { ...job, on: kind };
    const own = isObject(json) ? json : {};
    if (json !== undefined && !isObject(json)) wrong.push({ ...job, why: 'wrong-value', field: field(kind), wants: 'object' });
    known(own, IN_WAY[kind], where);
    const its = done(own, entry, where);
    volumesNeedDocker(its, where);
    if (kind === 'macos' && hasDocker(its)) wrong.push({ ...where, why: 'docker-on-a-mac', field: field('programs') });
    const written = take(own, 'command', text, 'text', null, where);
    const read = written === null || command === undefined ? null : ownCommand(written, command);
    if (typeof read === 'string') wrong.push({ ...where, why: read, field: field('command') });
    return { way: { ...doneAs(its), command: typeof read === 'string' ? null : read }, rent: its.rent };
  }

  known(said, OUTER);
  const settings = {
    not_secret: take(said, 'notSecret', lists(inside), 'files-inside', []), history: take(said, 'history', lists(branch), 'branches', []),
  };
  // Each job is looked at by itself, so that a password is named where it stands.
  if (said.jobs !== undefined && !Array.isArray(said.jobs)) wrong.push({ why: 'wrong-value', field: field('jobs'), wants: 'jobs' });
  const jobs = (Array.isArray(said.jobs) ? said.jobs as readonly unknown[] : []).flatMap((json, at): Named[] => {
    const job = at + 1;
    if (!isObject(json)) { wrong.push({ why: 'wrong-value', field: null, job, wants: 'object' }); return []; }
    const command = text(json.command);
    const where = { job, command: command === undefined ? null : field(command) };
    known(json, FIELDS, where);
    if (json.command === undefined) wrong.push({ ...where, why: 'missing', field: field('command') });
    const entry = done(json, NOTHING, where);
    const hasWays = json.on !== undefined;
    const docker = !hasWays && hasDocker(entry);
    const system = take(json, 'system', oneOf<System>(docker ? ['any', 'linux'] : ['any', 'linux', 'macos']), 'system', 'any', where);
    if (!hasWays) volumesNeedDocker(entry, where);
    else if (system !== 'any') wrong.push({ ...where, why: 'only-with-any', field: field('on') });
    // Each field of a way is looked at by itself, so a password is named where it stands.
    const ways = isObject(json.on) ? json.on : null;
    if (hasWays && !ways) wrong.push({ ...where, why: 'wrong-value', field: field('on'), wants: 'ways' });
    if (ways) known(ways, KINDS, where);
    const [linux, macos] = ways ? KINDS.map((kind) => wayOn(kind, ways[kind], entry, command, where)) : [];
    const called = {
      name: take(json, 'name', (one) => typeof one === 'string' && isName(one) && one.length <= 60 ? one : undefined, 'short-text', null, where),
      needs: take(json, 'needs', lists(oneOf<Need>(['arm', 'memory'])), 'needs', [], where),
      minutes: take(json, 'minutes', minutes, 'minutes', null, where),
      quiet_minutes: take(json, 'quietMinutes', minutes, 'minutes', null, where),
      cores: take(json, 'cores', (one) => Number.isInteger(one) && (one as number) > 0 && (one as number) <= WIDEST ? one as number : undefined, 'cores', null, where),
      remember: take(json, 'remember', yes, 'yes-or-no', true, where),
      shares: take(json, 'shares', shares, 'shares', null, where),
      gap: take(json, 'gap', (one) => Number.isInteger(one) && (one as number) > 0 && (one as number) < EXITS ? one as number : undefined, 'exit-code', null, where),
    };
    const written = take(json, 'command', text, 'text', null, where);
    if (written === null) return [];
    return [{ ...called, ...doneAs(entry), command: written, system: docker ? 'linux' : system, rent: (linux ?? { rent: entry.rent }).rent, ...linux && macos && { on: { linux: linux.way, macos: macos.way } } }];
  });
  return wrong.length ? { wrong } : { settings: { ...settings, jobs } };
}
