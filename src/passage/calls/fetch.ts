import { isCommitNumber, type Bytes, type CommitNumber } from '../../shared/domain/texts.ts';
import { fieldsOf, listOf, text } from '../domain/fields.ts';

export const LARGEST = 2_000_000_000;
/** The most commits that a worker names as lying here already. */
export const HAS_MOST = 64;

export type Fetch = { readonly what: 'code'; readonly has: readonly CommitNumber[] } | { readonly what: 'packages' };
/** No bytes when nothing is missing. */
export type Fetched = { readonly do: 'go-on'; readonly bytes: Bytes } | { readonly do: 'leave' };

export function readFetch(json: unknown): Fetch | undefined {
  const said = fieldsOf(json);
  if (said?.what === 'packages') return { what: 'packages' };
  const has = said?.what === 'code' ? listOf(said.has, text(isCommitNumber)) : undefined;
  return has && has.length <= HAS_MOST ? { what: 'code', has } : undefined;
}

export function readFetched(json: unknown, bytes: Bytes): Fetched | undefined {
  const heard = fieldsOf(json);
  if (heard?.do === 'go-on') return { do: 'go-on', bytes };
  return heard?.do === 'leave' && bytes.size === 0 ? { do: 'leave' } : undefined;
}
