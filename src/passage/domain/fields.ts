// Judges what stood in the JSON of a message. Nothing of it is believed before a check here has said yes.

/** The fields of an object, or nothing when the JSON was something else. */
export const fieldsOf = (some: unknown) => typeof some === 'object' && some !== null && !Array.isArray(some) ? some as Readonly<Record<string, unknown>> : undefined;

/** A whole number from nothing up. */
export const isCount = (some: unknown, most = Number.MAX_SAFE_INTEGER): some is number => Number.isSafeInteger(some) && (some as number) >= 0 && (some as number) <= most;

export const holds = <T extends string>(some: unknown, is: (text: string) => text is T): some is T => typeof some === 'string' && is(some);

export const isOneOf = <T extends string>(some: unknown, codes: readonly T[]): some is T => (codes as readonly unknown[]).includes(some);

/** Every one of a list, read by `read`, or nothing when the list or one in it is wrong. */
export function listOf<T>(some: unknown, read: (one: unknown) => T | undefined): readonly T[] | undefined {
  if (!Array.isArray(some)) return undefined;
  const out: T[] = [];
  for (const one of some) {
    const value = read(one);
    if (value === undefined) return undefined;
    out.push(value);
  }
  return out;
}

/** Reads one text of a list, for `listOf`. */
export const text = <T extends string>(is: (text: string) => text is T) => (some: unknown): T | undefined => holds(some, is) ? some : undefined;
