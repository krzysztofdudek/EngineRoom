// What a person says by hand for a while: a pause of all work, how much of a processor jobs may use, which project goes first, and which one keeps off a computer.
import { FIRST_MS, MODE_MS } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Status } from '../../telling/offers.ts';
import type { Says } from '../domain/says.ts';
import { atTime, listed, many, untilTime } from './pieces.ts';
import { are, there } from './typed.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;
type Group = Status['groups'][number];
/** What a job waits for then, whatever each computer says. */
export const PAUSED = 'waits until work goes on';
export const isAllPaused = ({ state, pause }: Status): boolean => state?.paused !== undefined || pause?.on === true;
/** Without what the pause of all work holds there. An older page reads that among the rest, so it stands first. */
export const heldAlone = (form: Status, { held }: Group): NonNullable<Group['held']> => (held ?? []).slice(isAllPaused(form) ? 1 : 0);
/** Nothing while work goes on. */
export function pauseLine(form: Status, now: number): readonly string[] {
  if (!isAllPaused(form)) return [];
  const said = form.groups.flatMap(({ held }) => held?.slice(0, 1) ?? [])[0];
  return [`paused: no new job begins on any computer${untilTime(form.state?.paused?.until, now)}${said?.why == null ? '' : ` ("${said.why}")`}${form.pause ? '. It ends with: lease go on' : ''}`];
}
export const modeOf = ({ mode }: Group, now: number): readonly string[] => mode && mode.by !== 'seen' ? [`${mode.is}${untilTime(mode.until, now)}`] : [];

type Word = Pick<NonNullable<Status['first']>, 'since' | 'until' | 'typed_on'>;
/** The usual end is no end that somebody has said. */
const hasSaidEnd = ({ since, until }: Word, usual: number) => Date.parse(until) - Date.parse(since) !== usual;
const saidOn = ({ typed_on, since }: Word, now: number) => `, said${typed_on === null ? '' : ` on ${typed_on}`} ${atTime(Date.parse(since), now)}`;
/** `whole`: with who has said it and when. */
export const firstLine = ({ first }: Status, now: number, whole: boolean): readonly string[] =>
  first ? [`first: ${first.project ?? 'another project'}${untilTime(first.until, now)}${whole ? saidOn(first, now) : ''}`] : [];

type Off = NonNullable<Status['avoids']>[number];
export function avoidLines({ avoids = [], avoids_hidden: hidden = 0 }: Status, now: number, whole: boolean): readonly string[] {
  const line = (one: Off) => `${one.project} keeps off ${one.on}${untilTime(one.until, now)} ("${one.why}")${whole ? saidOn(one, now) : ''}`;
  return [...avoids.map(line), ...hidden ? [`${many(hidden, 'more project')} ${hidden === 1 ? 'keeps' : 'keep'} off a computer, without a name here`] : []].map((one) => `kept off: ${one}`);
}

/** Its line stays though jobs get no cores there, or it would look as if it had left the queue. */
export const noCoresLines = ({ computers }: Group, now: number): readonly string[] =>
  computers.flatMap(({ name, no_cores: its }) => its ? [`${name} takes no processor jobs${untilTime(its.until, now)}, by computers.json`] : []);

export function isPaused({ until, because, form, now }: Of<'is-paused'>): string {
  const pause = form?.pause;
  const whole = form && isAllPaused(form) ? form.groups.flatMap(({ held }) => held?.slice(0, 1) ?? [])[0]?.why : null;
  const why = because ?? whole ?? null;
  const reason = why === null ? '' : ` ("${why}")`;
  const kept = until === null && pause?.on ? pause.until : null;
  if (kept !== null && kept !== undefined) return `all work is paused already,${untilTime(kept, now)}${reason}. To change the end: lease pause --until <hour>`;
  const [running, reached] = [pause?.on ? pause.running : 0, pause?.reaches.computers];
  const where = reached === undefined || reached === 1 ? '' : ` on any of the ${many(reached, 'computer')}`;
  const goes = running ? `, and ${running === 1 ? 'the job that runs goes on to its end' : `the ${running} jobs that run go on to their end`}` : '';
  return `all work is paused${untilTime(until, now)}${reason}: no new job begins${where}${goes}. It ends${until === null ? '' : ' earlier'} with: lease go on`;
}
export function goesOn({ form }: Of<'goes-on'>): string {
  const out = (form?.groups ?? []).flatMap(({ name, held }) => (held ?? []).flatMap(({ on }) => on?.length ? on : name === null ? [] : [name]));
  const those = [...new Set<Name>(out)];
  return `work goes on${those.length ? `. Still out of the queue, by a word of its own: ${listed(those)}` : ''}`;
}
export function hasMode({ of, is, until, form, now }: Of<'has-mode'>): string {
  const group = form?.groups.find(({ name, computers }) => of.some((one) => one === null || one === name || computers.some((its) => its.name === one)));
  const [most, all] = [group?.ceiling, group?.processors];
  const cores = most === undefined || all === undefined ? '' : `: jobs may use up to ${most} of ${of.length > 1 ? 'the' : 'its'} ${many(all, 'core')}${of.length > 1 ? ' of the processor that they share' : ''}`;
  if (is === null) return `${there(of)} ${are(of)} as the settings say again${cores}`;
  const mode = group?.mode;
  const [first] = of;
  // The usual twelve hours are no end that somebody has said.
  if (until === null && first && mode?.until && mode.since && Date.parse(mode.until) - Date.parse(mode.since) !== MODE_MS.usual) return `${there(of)} ${are(of)} ${is} already,${untilTime(mode.until, now)}${cores}. To change the end: lease ${is} "${first}" --until <hour>`;
  return `${there(of)} ${are(of)} ${is}${untilTime(mode?.until, now)}${cores}`;
}
export function goesFirst({ project, ends, until, instead, form, now }: Of<'goes-first'>): string {
  if (ends) return `${project} does not go first any more`;
  const first = form?.first ?? null;
  const command = `lease first --project "${project}"`;
  if (until === null && first && hasSaidEnd(first, FIRST_MS.usual)) return `${project} goes first already,${untilTime(first.until, now)}. To change the end: ${command} --until <hour>`;
  const place = instead === undefined ? '' : `. It takes the place of ${instead ?? 'another project'}`;
  const isIdle = form !== null && form.may_steer && form.waiting_hidden === 0 && !form.waiting.some((one) => one.project === project);
  return `${project} goes first${untilTime(first?.until ?? until, now)}: its jobs have their turn before those of all other projects, and only after landings and jobs that have waited for long${place}.${isIdle ? ' None of its jobs waits now.' : ''} It ends earlier with: ${command} --end`;
}
export function keepsOff({ of, named, project, until, because, form, now }: Of<'keeps-off'>): string {
  const where = there(of);
  if (until === null) return `${project} does not keep off ${where} any more`;
  const runs = (form?.groups ?? []).flatMap((group) => group.runs).filter((one) => one.project === project && of.includes(one.on) && one.state !== 'starts').length;
  const goes = runs === 0 ? '' : `, and ${runs === 1 ? 'the one that runs there goes on to its end' : `the ${runs} that run there go on to their end`}`;
  const end = form?.avoids?.find((one) => one.project === project && of.includes(one.on))?.until ?? until;
  return `${project} keeps off ${where}${untilTime(end, now)} ("${because}"): no job of it begins there${goes}. It ends earlier with: lease avoid "${named}" --project "${project}" --end`;
}
export const noOtherComputer = ({ project, until, now }: Of<'no-other-computer'>): string =>
  `lease: jobs of ${project} would then wait${untilTime(until, now)}, because no other computer that is there can run them. Nothing changed. To say it all the same, add --anyway`;
