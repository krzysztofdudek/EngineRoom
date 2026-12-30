import { isFileName, type Bytes, type FileName } from '../../shared/domain/texts.ts';
import type { Also } from '../../shared/domain/together.ts';
import { fieldsOf, holds, isCount, listOf } from '../domain/fields.ts';

/** For one message, and for all files of a job together: their JSON and their bytes, packed. */
export const LARGEST = 500_000_000;
/** All files of a job together, unpacked. */
export const LARGEST_UNPACKED = 2_000_000_000;

/** Name, length, whether it can be run, and how many of the bytes are its own. So short that files together never weigh more than each by itself, which is how they were counted. */
type Short = readonly [name: FileName, length: number, runs: boolean, size: number];
/** `length` is that of the unpacked file, `runs` whether it can be run. The bytes are packed with gzip, each file by itself. Those in `also` come behind the first, in their order. */
export type Files = { readonly name: FileName; readonly length: number; readonly runs: boolean; readonly also?: readonly Short[]; readonly bytes: Bytes };
export const shortOf = ({ name, length, runs, bytes }: Files): Short => [name, length, runs, bytes.size];
export const alsoIn = ({ also = [] }: Files): readonly Also[] => also.map(([name, length, runs, size]) => ({ name, length, runs, size }));
export type Taken = { readonly do: 'go-on' };

/** The name of one file, and not another way to write it, or a pattern that ends in a folder. */
const isWritten = (name: FileName) => name.split('/').every((part) => part !== '' && part !== '.');

const readName = (some: unknown) => holds(some, isFileName) && isWritten(some) ? some : undefined;
function readShort(some: unknown): Short | undefined {
  const [its, length, runs, size, ...more] = Array.isArray(some) ? some as readonly unknown[] : [];
  const name = readName(its);
  return name !== undefined && isCount(length) && typeof runs === 'boolean' && isCount(size) && !more.length ? [name, length, runs, size] : undefined;
}
export function readFiles(json: unknown, bytes: Bytes): Files | undefined {
  const said = fieldsOf(json);
  const name = readName(said?.name);
  const also = said?.also === undefined ? [] : listOf(said.also, readShort);
  if (!said || name === undefined || !isCount(said.length) || typeof said.runs !== 'boolean' || !also) return undefined;
  return { name, length: said.length, runs: said.runs, ...also.length && { also }, bytes };
}
export const readTaken = (json: unknown): Taken | undefined => fieldsOf(json)?.do === 'go-on' ? { do: 'go-on' } : undefined;
