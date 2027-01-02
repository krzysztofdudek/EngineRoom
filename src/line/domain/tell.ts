// What a computer has to know: everything that holds for it, each with a key by which two moments can be compared.
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { isOfLeftOut, openIn } from './among.ts';
import { groupHead, isMeantFor, landingBefore, reasonsOf, waitsShortly, type Kept } from './bars.ts';
import { projectOf } from './by-hand.ts';
import { atQueue, keyOf, pausedKey } from './follow.ts';
import type { ComesFirst, Job } from './job.ts';
import type { Line, Tell } from './line.ts';
import { inOrder } from './order.ts';
import { otherSystemFor } from './other-system.ts';
import { noneRented, rentingFor, rentingOnceWaited, saysNever, smallerOf, smallTogether, type Together } from './rents.ts';
import { sharesOf } from './shares.ts';
import { startsAbout } from './starts.ts';
import { on } from './tuning.ts';
import { programsOf, wayOf } from './ways.ts';
import { fewerOf, heldOn, isSilent, isWaiting, limitsOf, mayGoOnAlone, minutesFor, quietMinutesFor, strangersOn, usualSeconds, type View } from './view.ts';

/** Another end or another reason is news for whoever waits. */
const avoidsKey = ({ avoids }: Line, { asks }: Job) => avoids.length === 0 ? '' : avoids.filter(({ project }) => project === projectOf(asks)).map(({ of, until, because }) => ` off ${of} ${until} ${because}`).join('');

export type Saying = { readonly key: string; readonly tell: () => Tell };

/** `keeps`: the places that are kept. Only what is said of a job that waits needs them. `of`: the jobs of which it is said how they stand. `looks`: for the status, which says of a job in shares why it waits while none of them runs. */
export function sayings(view: View, to: Name, keeps: () => readonly Kept[], of: readonly Job[] = view.line.jobs, looks = false): readonly Saying[] {
  const { line, settings } = view;
  const all: Saying[] = [];
  const say = (key: string, tell: () => Tell) => { all.push({ key, tell }); };
  const computer = line.computers.find(({ name }) => name === to);

  if (computer) {
    if (computer.owes) say('what-ended', () => ({ tell: 'what-ended', to }));
    const missing = new Set<Name>();
    for (const job of openIn(line.jobs)) if (!job.run && isMeantFor(view, job, computer)) for (const { name } of programsOf(job, computer.facts.system)) if (!computer.facts.programs.some((one) => one.name === name)) missing.add(name);
    if (missing.size > 0) say(`look-for ${[...missing].join(' ')}`, () => ({ tell: 'look-for', to, programs: [...missing] }));

    const head = groupHead(line, computer);
    for (const { job, run } of heldOn(view, to)) {
      if (run.ends || job.run !== run) {
        if (run.end === null || run.end.how === 'silent' || run.end.how === 'not-taken') say(`end ${run.run}`, () => ({ tell: 'end', to, run: run.run, why: run.ends ?? 'not-counting' }));
      // Before all have spoken nobody knows whether there is still room for it.
      } else if (!run.heard && !run.end && line.listens === null && (!head || head === computer || head.outs.length > 0 || (isSilent(view, head) && !mayGoOnAlone(view, head)) || head.knows.includes(run.run))) {
        say(`start ${run.run}`, () => ({
          tell: 'start', to, mark: job.asks.mark, run: run.run, number: job.number, cores: run.cores, told: run.told, given_at: run.given_at, alone: job.asks.alone, gpu: job.asks.gpu,
          ...limitsOf(settings, job.asks, run), last_memory_gb: on(settings, to).lastMemoryGb, last_disk_gb: on(settings, to).lastDiskGb,
        }));
      }
    }
    // Those of a computer in a queue are the queue's.
    if (line.listens === null && line.queue === null) for (const { run, mark } of strangersOn(view, computer)) if (!isOfLeftOut(line, { run, mark })) say(`end ${run}`, () => ({ tell: 'end', to, run, why: 'not-counting' }));
  }

  const led = line.queue !== null && !line.queue.silent;
  if (led && line.of === to) for (const order of line.queue?.orders ?? []) say(keyOf(order), () => order);
  let counted: Together | null = null;
  const together = () => counted ??= smallTogether(view);
  let held: readonly Kept[] | null = null;
  const places = new Map<Mark, readonly [place: number, after: Name | null]>();
  let order: readonly Job[] = [];
  const placeOf = (job: Job) => {
    if (places.size === 0) { let after: Name | null = null; order = inOrder(view); const parts = new Set<Mark>(); for (const one of order) { places.set(one.asks.mark, [parts.size + 1, after]); parts.add(one.share?.of ?? one.asks.mark); after = one.number; } }
    return places.get(job.asks.mark) ?? [1, null] as const;
  };
  for (const job of of) {
    const { asks: { mark, typed_on }, number, run } = job;
    if (typed_on !== to || job.missed >= 2 || job.share) continue;
    for (const [nth, note] of job.notes.entries()) say(`note ${mark} ${nth}`, () => ({ tell: 'note', to, mark, number, nth, note }));
    const at = run?.on ?? to;
    if (job.over) {
      const { over } = job;
      say(`over ${mark}`, () => ({ tell: 'over', to, mark, number, over, ...run ? limitsOf(settings, job.asks, run) : { minutes: minutesFor(settings, job.asks, at), quiet_minutes: quietMinutesFor(settings, job.asks, at) } }));
      continue;
    }
    if (led && !run) {
      const { kept: has, said } = atQueue(line, mark);
      if (!has) say(`hand-in ${mark}`, () => ({ tell: 'hand-in', to, mark }));
      for (const one of said) say(keyOf(one), () => one);
      continue;
    }
    if (!job.code_here && !line.queue) say(`code ${mark}`, () => ({ tell: 'code', to, mark }));
    const main = job.with === null ? undefined : line.jobs.find((one) => one.asks.mark === job.with);
    if (run) {
      if (run.begun === null) say(`given ${mark} ${run.run}`, () => ({ tell: 'given', to, mark, number, on: run.on, run: run.run }));
      else say(`begun ${mark} ${run.run}`, () => ({ tell: 'begun', to, mark, number, on: run.on, run: run.run, again: job.before.some(({ begun }) => begun !== null), own_folder: job.asks.runs !== 'copy', ...wayOf(line, job.asks, run.on), fewer: fewerOf(settings, job.asks, run), smaller: smallerOf(settings, job.asks, run) }));
      continue;
    }
    const all = sharesOf(line, job);
    const waiting = all.find((one) => isWaiting(one));
    if (job.split && !(looks && waiting && !all.some((one) => one.run && !one.over))) {
      const { split: { run: its, on: where, ks } } = job;
      if (!all.some((one) => one.run?.begun || [one.run, ...one.before].some((tried) => tried?.begun))) say(`given ${mark} ${its}`, () => ({ tell: 'given', to, mark, number, on: where, run: its, shares: ks.length }));
      else say(`begun ${mark} ${its}`, () => ({ tell: 'begun', to, mark, number, on: where, run: its, again: false, own_folder: false, fewer: null, smaller: null, shares: ks.length }));
      continue;
    }
    const stands = waiting ?? job;
    const last = stands.waited.at(-1);
    say(`waits ${mark} ${job.before.length} ${last?.why ?? ''} ${last?.on ?? ''} ${job.refused ?? ''}${pausedKey(line.pause)}${avoidsKey(line, job)}`, () => {
      const kept = held ??= keeps();
      const [place, before] = placeOf(stands);
      const lone = line.of !== null || line.computers.length === 1;
      // The version that typed it knows its own rule under this name.
      const never = saysNever(view, stands);
      const after = before ?? (lone && computer ? heldOn(view, to)[0]?.job.number ?? null : null);
      const reasons = main || atQueue(line, mark).on !== null ? [] : [...reasonsOf(view, stands, kept), ...noneRented(view, stands)];
      const landing = main ? undefined : landingBefore(view, stands);
      const comes_first: ComesFirst | null = landing ? { what: 'landing', number: landing.number } : atQueue(line, mark).on !== null ? { what: 'queue', number: null } : null;
      const starts = main || led ? null : startsAbout(view, stands, reasons, order.slice(0, place - 1));
      const renting = main || line.computers.some((one) => waitsShortly(view, stands, one, kept)) ? null : rentingFor(view, stands, together);
      const other = main ? null : otherSystemFor(view, stands, kept);
      // One that is rented for it has the right system, also when it comes only once a short job has waited for a while.
      const other_system = other && ['soon', 'comes'].includes(rentingOnceWaited(view, stands) ?? '') ? null : other;
      return {
        tell: 'waits', to, mark, number, place, after: main?.number ?? after, lone, system: job.asks.system,
        usual_seconds: usualSeconds(view, job.asks), minutes: minutesFor(settings, job.asks, to), why: last?.why ?? 'listens', reasons, with: main?.number ?? null,
        renting, never_rented: main ? null : never === 'older-version' ? 'project-says-no' : never, stays: job.refused, ...starts && { starts }, ...comes_first && { comes_first }, ...other_system && { other_system }, ...line.queue !== null && !main && { left_out: true as const }, ...job.asks.alone && { alone: true }, ...line.pause && !main && { paused: { since: line.pause.since, until: line.pause.until } },
      };
    });
  }
  return all;
}
