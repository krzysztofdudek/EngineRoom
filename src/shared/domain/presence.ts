// Whether somebody is at a computer, from what its screen and its keys say. Whatever nobody can tell counts as somebody, because then
// jobs only leave more free than they had to.

/** What a computer says of whoever sits there. `null`: it cannot tell. */
export type Seat = {
  /** So long nobody has touched it. */
  readonly idle_ms: number | null;
  readonly locked: boolean | null;
  /** A program keeps the screen on, as for a film or a call. */
  readonly display_held: boolean | null;
};
/** Where the screen is locked, or where none is that anybody could sit at, nobody has been there for as long as this. */
export const LONG_AWAY_MS = 86_400_000;
/** So long nobody has been there. 0: somebody is. `null`: nobody knows. */
export function untouchedOf({ idle_ms, locked, display_held }: Seat): number | null {
  if (locked === true) return LONG_AWAY_MS;
  if (display_held === true) return 0;
  return locked === null || display_held === null || idle_ms === null ? null : Math.min(LONG_AWAY_MS, Math.max(0, idle_ms));
}

/** The kinds of session that have a screen of their own. */
const DRAWN: readonly unknown[] = ['x11', 'wayland', 'mir'];
const fieldsIn = (text: string) => new Map(text.split('\n').flatMap((line) => { const at = line.indexOf('='); return at < 1 ? [] : [[line.slice(0, at), line.slice(at + 1).trim()] as const]; }));
/**
 * The sessions of a Linux at which somebody can sit, by the names of the files that its system keeps of them: each with a screen of its
 * own, and each at the keys of this computer. Whoever types from another one sits there, and the screen where a person signs in is
 * nobody yet. The form of these files is the system's own affair, so one that does not say its kind counts, and the system is asked.
 */
export const seatedIn = (files: readonly { readonly name: string; readonly text: string }[]): readonly string[] => files.flatMap(({ name, text }) => {
  const its = fieldsIn(text);
  const [kind, whose] = [its.get('TYPE'), its.get('CLASS')];
  if (kind === undefined || whose === undefined) return [name];
  return whose.startsWith('user') && its.get('STATE') !== 'closing' && (DRAWN.includes(kind) || its.has('SEAT')) ? [name] : [];
});
/** The same of one of them, by what the system says when it is asked. It calls a session idle only while no program keeps its screen on. */
export function seatOf(said: string, now: number): Seat {
  const its = fieldsIn(said);
  const [idle, locked, since] = [its.get('IdleHint'), its.get('LockedHint'), Number(its.get('IdleSinceHint')) / 1_000];
  if (idle !== 'yes' && idle !== 'no') return { idle_ms: null, locked: null, display_held: null };
  return { idle_ms: idle === 'no' ? 0 : since > 0 ? now - since : null, locked: locked === 'yes', display_held: false };
}
/** The one who was there last counts for all of them. */
export const untouchedBy = (seats: readonly Seat[]): number | null => {
  const all = seats.map(untouchedOf);
  return all.includes(null) ? null : Math.min(LONG_AWAY_MS, ...all.map((one) => one ?? 0));
};
