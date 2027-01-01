import { isCommandWord, isFileName, isFolderName, isName, isVariable, isVolumeName, type CommandWord, type FileName, type FolderName, type Name, type Variable, type VolumeName } from '../../shared/domain/texts.ts';
import { actsOutside } from './command.ts';
import type { InShares, Need, Prepare, Program, System, Wants, Wrong } from './found.ts';
import { isObject, listOf } from './json.ts';
import { secretIn } from './secrets.ts';

export type Named = {
  /** As it stands in the file, a star at its end included. */
  readonly command: CommandWord; readonly name: Name | null; readonly system: System; readonly needs: readonly Need[]; readonly programs: readonly Program[];
  readonly prepare: Prepare | null; readonly keep: readonly FileName[]; readonly bring: readonly FileName[]; readonly variables: readonly Variable[];
  /** Docker volumes that jobs share and that stay. */
  readonly volumes: readonly VolumeName[];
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

const FIELDS = ['command', 'name', 'system', 'needs', 'programs', 'prepare', 'prepareAgainFor', 'keep', 'volumes', 'bring', 'env', 'minutes', 'quietMinutes', 'cores', 'remember', 'gap', 'rent', 'shares'];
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
    for (const name of ['command', 'prepare']) if (text(json[name]) !== undefined && actsOutside(text(json[name]) as string)) wrong.push({ ...where, why: 'acts-outside', field: field(name) });
    const prepare = take(json, 'prepare', text, 'text', null, where);
    const again_for = take(json, 'prepareAgainFor', lists(plain), 'files-inside', [], where);
    const many = wrong.length;
    const programs = take(json, 'programs', lists(program), 'texts', [], where);
    const isRead = wrong.length === many;
    if (programs.some(({ name, least }) => name.startsWith('/') && least !== null)) wrong.push({ ...where, why: 'version-of-path', field: field('programs') });
    const docker = programs.some(({ name }) => name === 'docker');
    const volumes = take(json, 'volumes', lists(volume), 'volumes', [], where);
    if (volumes.length && isRead && !docker) wrong.push({ ...where, why: 'without-docker', field: field('volumes') });
    const system = take(json, 'system', oneOf<System>(docker ? ['any', 'linux'] : ['any', 'linux', 'macos']), 'system', 'any', where);
    const called = {
      name: take(json, 'name', (one) => typeof one === 'string' && isName(one) && one.length <= 60 ? one : undefined, 'short-text', null, where),
      needs: take(json, 'needs', lists(oneOf<Need>(['arm', 'memory'])), 'needs', [], where),
      keep: take(json, 'keep', lists(plain), 'folders-inside', [], where),
      bring: take(json, 'bring', lists(inside), 'files-that-come', [], where),
      variables: take(json, 'env', variables, 'variables', [], where),
      minutes: take(json, 'minutes', minutes, 'minutes', null, where),
      quiet_minutes: take(json, 'quietMinutes', minutes, 'minutes', null, where),
      cores: take(json, 'cores', (one) => Number.isInteger(one) && (one as number) > 0 && (one as number) <= WIDEST ? one as number : undefined, 'cores', null, where),
      remember: take(json, 'remember', yes, 'yes-or-no', true, where),
      rent: take(json, 'rent', rent, 'rent', null, where),
      shares: take(json, 'shares', shares, 'shares', null, where),
      gap: take(json, 'gap', (one) => Number.isInteger(one) && (one as number) > 0 && (one as number) < EXITS ? one as number : undefined, 'exit-code', null, where),
    };
    const written = take(json, 'command', text, 'text', null, where);
    if (written === null) return [];
    return [{ ...called, command: written, system: docker ? 'linux' : system, programs, volumes, prepare: prepare === null ? null : { text: prepare, again_for } }];
  });
  return wrong.length ? { wrong } : { settings: { ...settings, jobs } };
}
