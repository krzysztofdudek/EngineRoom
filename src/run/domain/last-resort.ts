// When a computer has hardly any memory and hardly any disk left, its largest job is ended, or nobody could work there any more.
const GB = 1_073_741_824;
/**
 * A tenth of all memory. The line for the free memory is never higher. So whatever holds that much brings it back over the line when it
 * ends, and the end of anything smaller would not surely help.
 */
const PART = 0.1;
/** So often it is looked, in milliseconds, while a run is there. */
export const ROOM_AGAIN = 2_000;

/** The two lines, in gigabytes. 0 in either: nothing is ever ended for them. */
export type Lines = { readonly memory: number; readonly disk: number };
export type Room = { readonly memory: number; readonly memory_free: number; readonly disk_free: number | null };
export type Looked = {
  /** Both were short at the last look. */
  readonly isShort: boolean;
  /** One was ended, and neither the memory nor the disk has been above its line since. */
  readonly isDone: boolean;
};
export const NOT_LOOKED: Looked = { isShort: false, isDone: false };

/** What one look adds to the one before. `isTime`: two in a row were short, and nothing was ended for it yet. What is not known is no sign, neither of want nor of plenty. */
export function lookedAt({ isShort, isDone }: Looked, room: Room | 'could not ask', { memory, disk }: Lines): Looked & { readonly isTime: boolean } {
  if (room === 'could not ask' || memory === 0 || disk === 0) return { isShort: false, isDone, isTime: false };
  const [hasMemory, hasDisk] = [room.memory_free >= Math.min(memory * GB, room.memory * PART), room.disk_free !== null && room.disk_free >= disk * GB];
  const [isNow, stays] = [!hasMemory && !hasDisk && room.disk_free !== null, isDone && !hasMemory && !hasDisk];
  return { isShort: isNow, isDone: stays, isTime: isNow && isShort && !stays };
}

/** The one that holds the most. None when that one is on its way out already, or when its end would not help. */
export function largestOf<Its extends { readonly held: number; readonly goes: boolean }>(all: readonly Its[], { memory }: Pick<Room, 'memory'>): Its | null {
  const most = all.reduce<Its | null>((so, one) => so === null || one.held > so.held ? one : so, null);
  return most && !most.goes && most.held >= memory * PART ? most : null;
}
