// A message that comes late, after a newer one, or a second time, is not heard again.
import { isMark, type Mark } from '../../shared/domain/texts.ts';
import { count, record, text } from './fields.ts';

/** A number in a series. Whoever starts anew begins a new series. */
export type Place = { readonly series: Mark; readonly at: number };
export const readPlace = record<Place>({ series: text(isMark), at: count });

/** The newest that came from one computer, of each kind, and the series that are over. */
export type Latest = { readonly series: Mark; readonly look: number; readonly order: number; readonly over: readonly Mark[] };

/** What is the newest now, or nothing when this one came too late to count. */
export function newer(latest: Latest | undefined, kind: 'look' | 'order', { series, at }: Place): Latest | undefined {
  if (latest?.over.includes(series)) return undefined;
  const now = latest?.series === series ? latest : { series, look: 0, order: 0, over: latest ? [...latest.over, latest.series] : [] };
  return at > now[kind] ? { ...now, [kind]: at } : undefined;
}
