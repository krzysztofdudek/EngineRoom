// `lease.json`, in the root of a repository or outside of it. Whoever can mend it is waiting, so nothing runs while it is wrong.
import { isName, type Name } from '../../shared/domain/texts.ts';
import type { Wrong } from '../domain/found.ts';
import { isObject, readJson } from '../domain/json.ts';
import { settingsOf, type Settings } from '../domain/settings.ts';

export const FORM = 1;

export function readProject(text: string): { readonly settings: Settings } | { readonly wrong: readonly Wrong[] } {
  const read = readJson(text);
  if (!('json' in read)) return { wrong: [{ why: 'not-json', field: null, line: read.line, ...read.wants && { wants: read.wants } }] };
  if (read.twice.length) return { wrong: read.twice.map(({ field, line }) => ({ why: 'said-twice', field: isName(field) ? field : null, line })) };
  const said = read.json;
  if (!isObject(said)) return { wrong: [{ why: 'wrong-value', field: null, wants: 'object' }] };
  if (said.form === undefined) return { wrong: [{ why: 'missing', field: 'form' as Name }] };
  return said.form === FORM ? settingsOf(said) : { wrong: [{ why: 'unknown-form', field: 'form' as Name }] };
}
