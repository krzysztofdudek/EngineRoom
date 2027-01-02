// Reads what was kept or sent, part by part. `undefined` means that it is not what it should be. An unknown field is passed over.
export type Read<T> = (some: unknown) => T | undefined;

export const count: Read<number> = (some) => Number.isSafeInteger(some) && (some as number) >= 0 ? some as number : undefined;
export const amount: Read<number> = (some) => typeof some === 'number' && Number.isFinite(some) && some >= 0 ? some : undefined;
/** A moment, or an exit code: it may lie below zero. */
export const whole: Read<number> = (some) => typeof some === 'number' && Number.isFinite(some) ? some : undefined;
export const flag: Read<boolean> = (some) => typeof some === 'boolean' ? some : undefined;
export const text = <T extends string>(is: (one: string) => one is T): Read<T> => (some) => typeof some === 'string' && is(some) ? some : undefined;
export const one = <const T extends string | number>(...codes: readonly T[]): Read<T> => (some) => codes.find((code) => code === some);
export const orNull = <T>(read: Read<T>): Read<T | null> => (some) => some === null ? null : read(some);
/** What an older version did not say yet. */
export const orUnsaid = <T>(read: Read<T>): Read<T | null> => (some) => some === undefined || some === null ? null : read(some);
export const list = <T>(read: Read<T>): Read<readonly T[]> => (some) => {
  if (!Array.isArray(some)) return undefined;
  const all: T[] = [];
  for (const each of some) { const it = read(each); if (it === undefined) return undefined; all.push(it); }
  return all;
};
export function shape<T extends object>(parts: { readonly [K in keyof T]-?: Read<T[K]> }): Read<T> {
  const names = Object.keys(parts) as (keyof T)[];
  return (some) => {
    if (typeof some !== 'object' || some === null || Array.isArray(some)) return undefined;
    const it: Partial<T> = {};
    for (const name of names) {
      const part = parts[name]((some as Partial<Record<keyof T, unknown>>)[name]);
      if (part === undefined) return undefined;
      it[name] = part;
    }
    return it as T;
  };
}
/** The same with one more field that came later. Whoever does not say it is read as before, without it. */
export const withLater = <T extends object, M extends object>(read: Read<T>, name: keyof M, part: Read<M[keyof M]>): Read<T & Partial<M>> => (some) => {
  const it = read(some);
  const said = (some as Partial<Record<keyof M, unknown>> | null | undefined)?.[name];
  if (it === undefined || said === undefined) return it as (T & Partial<M>) | undefined;
  const more = part(said);
  return more === undefined ? undefined : { ...it, [name]: more } as T & Partial<M>;
};
/** The first that fits. */
export const either = <T>(...reads: readonly Read<T>[]): Read<T> => (some) => {
  for (const read of reads) { const it = read(some); if (it !== undefined) return it; }
  return undefined;
};
/** All that can be read, and how many of them cannot. */
export function sift<T>(some: readonly unknown[], read: Read<T>): { readonly all: readonly T[]; readonly wrong: number } {
  const all = some.flatMap((each) => { const it = read(each); return it === undefined ? [] : [it]; });
  return { all, wrong: some.length - all.length };
}
