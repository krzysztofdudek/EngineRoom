// When a computer has hardly any memory and hardly any disk left, its largest job is ended, or nobody could work there any more.
const GB = 1_073_741_824;
/** A tenth of all memory. The line for the free memory is never higher, and what holds less than that gives back too little to be worth its end. */
const PART = 0.1;
/** So often it is looked, in milliseconds, while a run is there. */
export const ROOM_AGAIN = 2_000;
/** Two looks this far apart still tell of one moment. A computer that is short hardly answers, and one that has slept between them has to show both anew. */
const TOGETHER = 30_000;
/** After one end the computer is left alone for so long: what grows may be no job at all, and then one after the other would go for nothing. */
const RESTS = 30 * 60_000;
/** For how much longer, after an end at that moment of the wall clock. When that was set back meanwhile the moment lies ahead, and then it is the whole time once more. */
export const restAfter = (at: number, now: number): number => Math.min(RESTS, Math.max(0, at + RESTS - now));
/** What a run held longer ago than this nobody knows any more. A computer that is short answers late here too, so it is no less. */
export const HELD_FOR = 60_000;

/** The two lines, in gigabytes. 0 in either: nothing is ever ended for them. */
export type Lines = { readonly memory: number; readonly disk: number };
export type Room = { readonly memory: number; readonly memory_free: number; readonly disk_free: number | null };

/**
 * What one look adds to those before it. `short`: when both were short last, and nothing once either had room. By the wall clock, which
 * goes on while a computer sleeps; when somebody sets it, one look more is needed. A look without an answer leaves everything as it was.
 */
export function lookedAt(short: number | null, room: Room | 'could not ask', { memory, disk }: Lines, now: number): { readonly short: number | null; readonly isTime: boolean } {
  if (memory === 0 || disk === 0) return { short: null, isTime: false };
  if (room === 'could not ask') return { short, isTime: false };
  if (room.memory_free >= Math.min(memory * GB, room.memory * PART) || (room.disk_free ?? 0) >= disk * GB) return { short: null, isTime: false };
  if (room.disk_free === null) return { short, isTime: false };
  return { short: now, isTime: short !== null && Math.abs(now - short) <= TOGETHER };
}

/** The one that holds the most. None when that one is on its way out already, or holds too little. */
export function largestOf<Its extends { readonly held: number; readonly goes: boolean }>(all: readonly Its[], { memory }: Pick<Room, 'memory'>): Its | null {
  const most = all.reduce<Its | null>((so, one) => so === null || one.held > so.held ? one : so, null);
  return most && !most.goes && most.held >= memory * PART ? most : null;
}
