// The card of an area, as House Rules lays it. A brick reads what it needs and passes over the rest, so a field that this one does
// not know is no fault. What is wrong here is read in the way that lets nothing out.
import { isName, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { asFolder, asPattern, asWord, type Broken, type Card } from '../domain/cards.ts';
import type { Wants, Wrong } from '../domain/found.ts';
import { isObject, listOf, readJson } from '../domain/json.ts';

export const FORM = 1;

const wrongs = (field: string, wants: Wants): Wrong => ({ why: 'wrong-value', field: isName(field) ? field : null, wants });

/** Nobody sees a blank before or after a name, and with it the name would be that of another one. */
function asName(some: unknown): Name | undefined { const its = typeof some === 'string' ? some.trim() : ''; return isName(its) ? its : undefined; }

/** `called` is the name of its file without the ending, which counts when the card cannot be read. */
export function readCard(text: string, called: string, home: WholePath): Card | Broken {
  const name = isName(called) ? called : null;
  const read = readJson(text);
  if (!('json' in read)) return { name, broken: { why: 'not-json', field: null, line: read.line, ...read.wants && { wants: read.wants } } };
  const [twice] = read.twice;
  if (twice) return { name, broken: { why: 'said-twice', field: isName(twice.field) ? twice.field : null, line: twice.line } };
  const said = read.json;
  if (!isObject(said)) return { name, broken: { why: 'wrong-value', field: null, wants: 'object' } };
  if (said.area === undefined) return { name, broken: { why: 'missing', field: 'area' as Name } };
  if (said.area !== FORM) return { name, broken: { why: 'unknown-form', field: 'area' as Name } };
  const mine = asName(said.name) ?? name;
  if (mine === null) return { name, broken: wrongs('name', 'text') };

  const recognise = said.recognise ?? {};
  if (!isObject(recognise)) return { name: mine, broken: wrongs('recognise', 'object') };
  const repositories = listOf(recognise.repositories, asPattern);
  if (!repositories) return { name: mine, broken: wrongs('recognise.repositories', 'addresses') };
  const folders = listOf(recognise.folders, (one) => asFolder(one, home));
  if (!folders) return { name: mine, broken: wrongs('recognise.folders', 'folders') };

  const wrong: Wrong[] = [];
  const or = <T>(field: string, wants: Wants, got: T | undefined, strict: T): T => { if (got !== undefined) return got; wrong.push(wrongs(field, wants)); return strict; };
  if (said.name !== undefined && asName(said.name) === undefined) wrong.push(wrongs('name', 'text'));
  const words = or('recognise.words', 'texts', listOf(recognise.words, asWord), []);
  const kind = or('kind', 'kind', said.kind === undefined ? 'client' : said.kind === 'own' || said.kind === 'client' ? said.kind : undefined, 'client');
  const rented = or('rented', 'yes-or-no', said.rented === undefined ? false : typeof said.rented === 'boolean' ? said.rented : undefined, false);
  return {
    name: mine, repositories, folders,
    words: words.length ? words : null,
    kind,
    heavy_on: said.heavy_on === undefined ? null : or('heavy_on', 'names', listOf(said.heavy_on, asName), []),
    // Read in one place, so that nobody who asks a card can forget whose code it is.
    rented: kind === 'own' && rented,
    stays: or('stays', 'addresses', listOf(said.stays, asPattern), ['*' as Name]),
    as_you: or('as_you', 'addresses', listOf(said.as_you, asPattern), []),
    seen_outside: or('seen_outside', 'seen-outside', said.seen_outside === undefined ? 'nothing' : said.seen_outside === 'nothing' || said.seen_outside === 'counts' || said.seen_outside === 'all' ? said.seen_outside : undefined, 'nothing'),
    wrong,
  };
}
