// An hour or a day of the week as a person types it, and the moment that is meant.

/** Minutes since midnight on the wall, or the beginning of a day of the week, Sunday being 0. */
export type When = { readonly minutes: number } | { readonly weekday: number };

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** `18:00`, `9:30` or `18`. */
export function hour(text: string | undefined): number | undefined {
  const [, hours, minutes = '0'] = /^([01]?\d|2[0-3])(?::([0-5]\d))?$/.exec(text ?? '') ?? [];
  return hours === undefined ? undefined : Number(hours) * 60 + Number(minutes);
}
export function hourOrDay(text: string): When | undefined {
  const [minutes, weekday] = [hour(text), DAYS.indexOf(text.toLowerCase())];
  return minutes !== undefined ? { minutes } : weekday >= 0 ? { weekday } : undefined;
}
/** The next such moment: an hour that is over today is that of tomorrow, and the day of today is that of next week. */
export function nextOf(when: When, now: number): number {
  const day = new Date(now);
  const at = (days: number, minutes = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, 0, minutes).getTime();
  if ('weekday' in when) return at((when.weekday - day.getDay() + 6) % 7 + 1);
  return at(0, when.minutes) > now ? at(0, when.minutes) : at(1, when.minutes);
}
