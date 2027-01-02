// A job may have a way of its own on each system: `on` in the settings of its project. An older version passes over that field, and its
// computers would run what was typed, without the preparation and the programs of either way. So two programs stand among what such a job
// needs that nobody can have, as with the volumes.
import type { Name, Variable } from './texts.ts';

export type Kind = 'linux' | 'macos';
export const KINDS = ['linux', 'macos'] as const;
/** What differs on a system. A job has a part for each system that may run it. */
export type On<T> = { readonly [kind in Kind]?: T };

/** Among the programs of each way. A computer that knows ways says that it has it, and an older one looks for it and finds none. */
export const KNOWS_WAYS = 'engine-room-with-ways' as Name;
/** Where only a line looks that knows no ways. No computer ever says that it has it, so an older queue gives the job to nobody. */
export const QUEUE_KNOWS_WAYS = 'engine-room-with-ways-at-the-queue' as Name;
/** What a line that knows ways says in place of that one: then only the receiver can have left them out, on the computer where it was typed. */
export const TYPED_KNOWS_WAYS = 'engine-room-with-ways-where-typed' as Name;
/** What a person reads is no program. */
export const isSign = (name: Name): boolean => name === KNOWS_WAYS || name === QUEUE_KNOWS_WAYS || name === TYPED_KNOWS_WAYS;
/** Among the variables of what was typed, when that is not what runs. A queue that passes over the ways hands it on, and nobody may run it then. */
export const WAYS_ARE_GONE = 'LEASE_WAYS=gone' as Variable;

/** The same for each system that is there. */
export const each = <T, U>(on: On<T>, make: (part: T, kind: Kind) => U): On<U> =>
  Object.fromEntries(KINDS.flatMap((kind) => { const part = on[kind]; return part === undefined ? [] : [[kind, make(part, kind)]]; }));
/** Of ways only the one on this system. */
export const only = <T>(on: On<T>, kind: Kind): On<T> => { const part = on[kind]; return part === undefined ? {} : { [kind]: part }; };
/** Reads what differs on each system. One that this version does not know is passed over. */
export const readOn = <T>(read: (some: unknown) => T | undefined) => (some: unknown): On<T> | undefined => {
  if (typeof some !== 'object' || some === null || Array.isArray(some)) return undefined;
  const parts = KINDS.flatMap((kind) => Object.hasOwn(some, kind) ? [[kind, read((some as On<unknown>)[kind])] as const] : []);
  return parts.length > 0 && parts.every(([, part]) => part !== undefined) ? Object.fromEntries(parts) as On<T> : undefined;
};
