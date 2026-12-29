import { isFileName, type Bytes, type FileName } from '../../shared/domain/texts.ts';
import { fieldsOf, holds, isCount } from '../domain/fields.ts';

/** For one message, and for all files of a job together: their JSON and their bytes, packed. */
export const LARGEST = 500_000_000;
/** All files of a job together, unpacked. */
export const LARGEST_UNPACKED = 2_000_000_000;

/** `length` is that of the unpacked file, `runs` whether it can be run. The bytes are packed with gzip. */
export type Files = { readonly name: FileName; readonly length: number; readonly runs: boolean; readonly bytes: Bytes };
export type Taken = { readonly do: 'go-on' };

/** The name of one file, and not another way to write it, or a pattern that ends in a folder. */
const isWritten = (name: FileName) => name.split('/').every((part) => part !== '' && part !== '.');

export function readFiles(json: unknown, bytes: Bytes): Files | undefined {
  const said = fieldsOf(json);
  return holds(said?.name, isFileName) && isWritten(said.name) && isCount(said.length) && typeof said.runs === 'boolean' ? { name: said.name, length: said.length, runs: said.runs, bytes } : undefined;
}
export const readTaken = (json: unknown): Taken | undefined => fieldsOf(json)?.do === 'go-on' ? { do: 'go-on' } : undefined;
