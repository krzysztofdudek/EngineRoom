// Judges what stood in a line of the record. Nothing of it is believed before a check here has said yes.
import { isInstant } from '../../shared/domain/texts.ts';

export type Fields = Readonly<Record<string, unknown>>;
export type Reads<T> = (some: unknown) => T | undefined;
export const fieldsOf: Reads<Fields> = (some) => typeof some === 'object' && some !== null && !Array.isArray(some) ? some as Fields : undefined;
export const count: Reads<number> = (some) => typeof some === 'number' && Number.isFinite(some) && some >= 0 ? some : undefined;
export const yesOrNo: Reads<boolean> = (some) => typeof some === 'boolean' ? some : undefined;
export const text = <T extends string>(is: (one: string) => one is T): Reads<T> => (some) => typeof some === 'string' && is(some) ? some : undefined;
export const code = <T extends string>(all: readonly T[]): Reads<T> => (some) => all.find((one) => one === some);
export const moment: Reads<number> = (some) => typeof some === 'string' && isInstant(some) ? Date.parse(some) : undefined;
export const or = <T>(read: Reads<T>): Reads<T | null> => (some) => some === null ? null : read(some);
export const list = <T>(read: Reads<T>): Reads<readonly T[]> => (some) => {
  const all = Array.isArray(some) ? some.map(read) : [undefined];
  return all.every((one) => one !== undefined) ? all : undefined;
};
/** All of them, or nothing when one is missing. */
export const every = <T extends Fields>(some: { readonly [K in keyof T]: T[K] | undefined }): T | undefined => Object.values(some).includes(undefined) ? undefined : some as T;
/** Reads an object by its fields. */
export const objectOf = <T>(read: (fields: Fields) => T | undefined): Reads<T> => (some) => { const fields = fieldsOf(some); return fields && read(fields); };
