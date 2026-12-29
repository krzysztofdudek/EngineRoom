/** The memory that a group of programs holds, from `memory.current` and `memory.stat`: without the files that the system only keeps at hand. */
export function heldIn(current: string, stat: string): number {
  const of = (name: string) => Number(new RegExp(`^${name} (\\d+)$`, 'm').exec(stat)?.[1] ?? 0);
  return Math.max(0, Number(current) - Math.max(0, of('file') - of('shmem')));
}
/** How many cores `cpu.max` leaves a group. `null`: as many as there are. */
export function coresIn(max: string): number | null {
  const [quota, period] = max.trim().split(' ').map(Number);
  return quota && period ? quota / period : null;
}
/** For so long somebody has had the group held still, itself or one above it, in milliseconds. The kernel says it beside `cgroup.stat`, for that group without those within it. `null`: this kernel does not count it. */
export function stillIn(stat: string): number | null {
  const [, micros] = /^frozen_usec (\d+)$/m.exec(stat) ?? [];
  return micros === undefined ? null : Number(micros) / 1_000;
}
/** The processor time in `cpu.stat`, in milliseconds. */
export const workedIn = (stat: string): number => Number(/^usage_usec (\d+)$/m.exec(stat)?.[1]) / 1_000;
