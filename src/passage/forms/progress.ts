import { isContainerNumber, isFileName } from '../../shared/domain/texts.ts';
import { fieldsOf, holds, isCount, isOneOf } from '../domain/fields.ts';
import { BY, OVER, readEnded, readNotReady, type Progress } from '../domain/progress.ts';

/** The number of how far a run has come, as it lies in the state of the line. The line carries it and does not read it. */
export const FORM = 1;
export type Kept = { readonly form: number } & Progress;

export const written = (progress: Progress): Kept => ({ form: FORM, ...progress });

/** What was kept, or nothing when it is no such form or one of another number. */
export function readKept(some: unknown): Progress | undefined {
  const kept = fieldsOf(some);
  if (kept?.form !== FORM) return undefined;
  const { given, begun, ending, at, by, over } = kept;
  const notReady = orNull(kept.notReady, readNotReady);
  const ended = orNull(kept.ended, readEnded);
  const files = readSums(kept.files);
  const containers = readContainers(kept.containers);
  const last = orNull(kept.last, readLast);
  if (typeof given !== 'boolean' || typeof ending !== 'boolean' || !isCount(at) || !files || !containers || notReady === undefined || ended === undefined || last === undefined) return undefined;
  if ((begun !== null && (!isCount(begun) || begun === 0)) || (by !== null && !isOneOf(by, BY)) || (over !== null && !isOneOf(over, OVER))) return undefined;
  return { given, begun, ending, at, containers, notReady, by, ended, files, last, over };
}

type Fields = NonNullable<ReturnType<typeof fieldsOf>>;
/** `null` stands for what has not happened yet. A field that is missing is wrong. */
function orNull<T>(some: unknown, read: (fields: Fields) => T | undefined): T | null | undefined {
  const fields = fieldsOf(some);
  return some === null ? null : fields && read(fields);
}
function readSums(some: unknown): Progress['files'] | undefined {
  const { came, packed, unpacked } = fieldsOf(some) ?? {};
  return isCount(came) && isCount(packed) && isCount(unpacked) ? { came, packed, unpacked } : undefined;
}
function readContainers(some: unknown): Progress['containers'] | undefined {
  const { came, last } = fieldsOf(some) ?? {};
  return isCount(came) && (last === null || holds(last, isContainerNumber)) ? { came, last } : undefined;
}
const readLast = ({ name, packed }: Fields): Progress['last'] | undefined => holds(name, isFileName) && isCount(packed) ? { name, packed } : undefined;
