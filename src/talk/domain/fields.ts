// Judges what stood in the JSON of a message, piece by piece. What nobody has asked for is left behind, on the way in and on the way out.

/** Gives back what it was given when it is what it should be, with the fields it knows and no others. */
export type Read<T> = (some: unknown) => T | undefined;

/** The one of several shapes whose code can be this one. */
export type With<T, Field extends string, Code> = T extends { readonly [F in Field]: infer Codes } ? Code extends Codes ? T : never : never;

export const fieldsOf = (some: unknown) => typeof some === 'object' && some !== null && !Array.isArray(some) ? some as Readonly<Record<string, unknown>> : undefined;

/** A whole number from nothing up. */
export const count: Read<number> = (some) => Number.isSafeInteger(some) && (some as number) >= 0 ? some as number : undefined;
export const whole: Read<number> = (some) => Number.isSafeInteger(some) ? some as number : undefined;
/** Milliseconds, seconds or percent, with what stands behind the point. */
export const amount: Read<number> = (some) => typeof some === 'number' && Number.isFinite(some) && some >= 0 ? some : undefined;
export const yesOrNo: Read<boolean> = (some) => typeof some === 'boolean' ? some : undefined;
export const text = <T extends string>(is: (text: string) => text is T): Read<T> => (some) => typeof some === 'string' && is(some) ? some : undefined;
export const oneOf = <const T extends readonly (string | null)[]>(...codes: T): Read<T[number]> => (some) => (codes as readonly unknown[]).includes(some) ? some as T[number] : undefined;
export const orNull = <T>(read: Read<T>): Read<T | null> => (some) => some === null ? null : read(some);
/** Not said by an earlier version, which is as good as `null`. */
export const orUnsaid = <T>(read: Read<T>): Read<T | null> => (some) => some === undefined || some === null ? null : read(some);

export const listOf = <T>(read: Read<T>): Read<readonly T[]> => (some) => {
  if (!Array.isArray(some)) return undefined;
  const out: T[] = [];
  for (const one of some) {
    const value = read(one);
    if (value === undefined) return undefined;
    out.push(value);
  }
  return out;
};

type Reads<T> = { readonly [K in keyof T]-?: Read<T[K]> };
/** For a field that came later. A version from before does not say it, and a later one can say a code that nobody here knows. */
export const later = <T>(read: Read<T>, otherwise: T): Read<T> => (some) => read(some) ?? otherwise;
/** An object with all of these fields. One that is wrong makes the whole wrong, and so does a missing one, unless its reader knows what that means. */
export function record<T extends object>(reads: Reads<T>): Read<T> {
  const fields = Object.entries(reads) as [string, Read<unknown>][];
  return (some) => {
    const said = fieldsOf(some);
    if (!said) return undefined;
    const out: Record<string, unknown> = {};
    for (const [name, read] of fields) {
      const value = read(Object.hasOwn(said, name) ? said[name] : undefined);
      if (value === undefined) return undefined;
      out[name] = value;
    }
    return out as T;
  };
}

/** The same with fields that came later. Whoever does not say one of them is read as before, without it. */
export function withLater<T extends object, M extends object>(read: Read<T>, reads: Reads<M>): Read<T & Partial<M>> {
  const fields = Object.entries(reads) as [string, Read<unknown>][];
  return (some) => {
    const [out, said] = [read(some), fieldsOf(some)];
    if (!out || !said) return undefined;
    const more: Record<string, unknown> = {};
    for (const [name, its] of fields) {
      if (!Object.hasOwn(said, name)) continue;
      const value = its(said[name]);
      if (value === undefined) return undefined;
      more[name] = value;
    }
    return { ...out, ...more } as T & Partial<M>;
  };
}

/** The first that takes it. */
export const either = <T extends readonly Read<unknown>[]>(...reads: T): Read<Exclude<ReturnType<T[number]>, undefined>> => (some) => {
  for (const read of reads) {
    const value = read(some);
    if (value !== undefined) return value as Exclude<ReturnType<T[number]>, undefined>;
  }
  return undefined;
};
