import { isContainerNumber, type Bytes, type ContainerNumber } from '../../shared/domain/texts.ts';
import { fieldsOf, holds, isCount, isOneOf } from '../domain/fields.ts';
import { BY, FROM, readEnded, type By, type Ended, type From } from '../domain/progress.ts';

export const LARGEST = 65_536;

/** `at` counts all bytes that were printed before this piece, whatever their `from`. */
export type Report =
  | { readonly what: 'printed'; readonly from: From; readonly at: number; readonly bytes: Bytes }
  | { readonly what: 'container'; readonly number: ContainerNumber }
  | { readonly what: 'over'; readonly by: By }
  | { readonly what: 'ended' } & Ended
  | { readonly what: 'nothing' };
export type Reported = { readonly do: 'go-on' | 'end' };

/** Only what was printed has bytes. */
export function readReport(json: unknown, bytes: Bytes): Report | undefined {
  const said = fieldsOf(json);
  if (said?.what === 'printed') return isOneOf(said.from, FROM) && isCount(said.at, Number.MAX_SAFE_INTEGER - bytes.size) ? { what: 'printed', from: said.from, at: said.at, bytes } : undefined;
  if (bytes.size > 0) return undefined;
  if (said?.what === 'nothing') return { what: 'nothing' };
  if (said?.what === 'container') return holds(said.number, isContainerNumber) ? { what: 'container', number: said.number } : undefined;
  if (said?.what === 'over') return isOneOf(said.by, BY) ? { what: 'over', by: said.by } : undefined;
  const ended = said?.what === 'ended' ? readEnded(said) : undefined;
  return ended && { what: 'ended', ...ended };
}

export function readReported(json: unknown): Reported | undefined {
  const heard = fieldsOf(json);
  return isOneOf(heard?.do, ['go-on', 'end']) ? { do: heard.do } : undefined;
}
