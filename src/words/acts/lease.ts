// The program `lease`: what was typed, what comes of it, and the code with which it ends.
import { isInContainer, type Asked, type Code, type Found, type KnownBy, type Picture, type Refused, type Step } from '../../code/offers.ts';
import { fault } from '../../shared/domain/fault.ts';
import { readKept } from '../../guard/offers.ts';
import { notesIn } from '../../shared/domain/noted.ts';
import { isMark, isName, isServiceKey, type Mark, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { KINDS } from '../../shared/domain/ways.ts';
import type { Chance } from '../../shared/ports/chance.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { isDone, knownAs, type Asks as Who, type ByHand, type Fault, type GuardOrder, type Hears, type Over, type Refusal, type Repeats, type SeesEnded, type ToOwnQueue, type ToReceiver, type Unsure, type Was, type Which } from '../../talk/offers.ts';
import { readEnded, refusalForm, type Ended, type RentForm, type Status } from '../../telling/offers.ts';
import { asksAgainIn, ASKS_FOR, ends, hears, missesClean, NOTHING, NO_RESULT, NOT_NOW, notes, whyItWaits, type Asker, type Shows, type Told } from '../domain/hears.ts';
import { preparedWith, type LeaveWhy, type Mine, type NoLine as NoLineWhy, type Says } from '../domain/says.ts';
import type { Speaks } from '../domain/speaks.ts';
import { enveloped, failedIn } from '../domain/envelope.ts';
import { rentOrder, type RentTyped } from '../domain/rent.ts';
import { nextOf } from '../domain/hours.ts';
import { reportOf } from '../domain/report.ts';
import { ranHere, REFUSED_RESULT, resultOf, type Result } from '../domain/result.ts';
import { cannotBeJob, inFolder, isKeptHere } from '../domain/here.ts';
import { withOwn } from '../domain/own.ts';
import { standsOf } from '../domain/stands.ts';
import { wholeOf, whoIn, wordsOf, typed as read, type Options, type ByHandTyped, type Own, type Typed } from '../domain/typed.ts';
import type { ResultFile } from '../ports/result.ts';
import type { Runs } from '../ports/runs.ts';
import type { Cut, Terminal } from '../ports/terminal.ts';
import { set, settings } from './settings.ts';
import { show, type Show } from './show.ts';
import type { Checked } from './check.ts';
import { writtenCheck } from '../forms/check.ts';

export type Parts = {
  readonly terminal: Terminal; readonly speaks: Speaks; readonly clock: Clock; readonly chance: Chance; readonly runs: Runs; readonly result: ResultFile; readonly code: Code; readonly receiver: ToReceiver;
  /** Asks the receiver that is there, and starts none. */ readonly seesEnded: SeesEnded;
  /** The queue that is kept on this computer, for when `computer.json` names none. */ readonly queue: ToOwnQueue;
  /** Looks at the installation, and starts nothing. */ check(): Promise<Checked>;
  /** Has `computer.json` name no queue any more. */ forgetsQueue(): Promise<'kept' | 'could not ask'>;
  readonly mine: Mine; /** What is wrong in `computer.json`. */ readonly faults: readonly Fault[]; readonly folder: WholePath; readonly own: Own; /** The same for all that the agent types who typed this. */ readonly agent: Mark | null;
  /** The program that is asked who types a job. */ readonly who: Who | null;
};

const [DONE, NOT_DONE, REFUSED, NOT_FOUND] = [0, 1, 2, 127];
const CUT: Readonly<Record<Cut, number>> = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
/** Whoever cuts a command does not wait for a reader that has stopped to read. */
const LAST_WORD_MS = 1_000;
/** What was begun before a job was handed in is given up in a moment, unless the disk hangs. */
const GIVES_UP_MS = 5_000;

function newMark(chance: Chance): Mark {
  const mark = chance.key().slice(0, 26);
  if (!isMark(mark)) throw fault('chance gave no mark');
  return mark;
}

/** For the program that named a file. Whoever is cut or stops to wait knows no end, and leaves none. */
async function writes(what: Result, shown: Show, { result, own }: Parts): Promise<void> {
  if (own.result !== null && await result.put(own.result, `${JSON.stringify(what)}\n`) !== 'put') await shown.lines([{ say: 'result-not-put', file: own.result }]);
}

export async function lease(words: readonly string[], parts: Parts): Promise<number> {
  const { terminal, speaks, mine, faults, receiver, clock } = parts;
  const shown = show(terminal, speaks);
  const what = read(words);
  switch (what.do) {
    case 'job': return job(what, words, null, shown, parts);
    case 'red': return repeats(what.number, shown, parts);
    case 'wait': {
      const exit = await follows(shown, parts, {
      which: { number: what.number }, asker: { by: 'wait', here: mine.name, key: mine.key, copies: true, in_container: false, card: null, prepare: null, gap: null }, number: what.number, tied: false, most: what.most, was: null,
      asks: (tells) => receiver.follow({ number: what.number }, null, tells),
      });
      return typeof exit === 'number' ? exit : NO_RESULT;
    }
    case 'cancel': case 'first': {
      const { number } = what;
      const came = await receiver.order({ do: what.do, which: { number } });
      if (!isDone(came)) return notDone(shown, came, number, clock, 'status');
      await shown.answer({ say: what.do === 'cancel' ? 'cancelled' : 'is-first', number });
      return DONE;
    }
    case 'format': await shown.answer({ say: 'format', lone: mine.lone }); return DONE;
    case 'try': return tries(what.command, shown, parts);
    case 'report-lines': {
      const came = await receiver.report(what.since);
      if (came === 'no answer' || 'refused' in came) return notDone(shown, came, null, clock, null);
      if (came.form.length) await shown.form(came.form);
      return DONE;
    }
    case 'report': {
      const [now, { days, project }] = [clock.now(), what];
      const from = new Date(now);
      const came = await receiver.report(new Date(from.getFullYear(), from.getMonth(), from.getDate() - days + 1).getTime());
      if (came === 'no answer' || 'refused' in came) return notDone(shown, came, null, clock, null);
      await shown.answer({ say: 'report', report: reportOf(endedIn(came.form), project), days, project, now });
      return DONE;
    }
    case 'out': case 'in': return outOrIn(what, shown, parts);
    case 'pause': case 'go-on': case 'mode': case 'project-first': case 'avoid': case 'avoid-ends': return byHand(what, shown, parts);
    case 'leave': return leave(what, shown, parts);
    case 'status': {
      const came = await receiver.status();
      if (came === 'no answer' || 'refused' in came) return notDone(shown, came, null, clock, null);
      const form = JSON.parse(new TextDecoder().decode(came.form)) as Status;
      if (what.as === 'json') await shown.form(new TextEncoder().encode(withOwn(form, came.own)));
      else if (what.as === 'short' && !mine.lone) await shown.answer({ say: 'status-short', form, own: came.own, session: parts.own.session, project: await projectHere(parts), now: clock.now(), trouble: came.trouble, faults, waits: came.waits_to_change, here: mine.name, key: mine.key });
      else await shown.answer({ say: 'status', form, own: came.own, lone: mine.lone, now: clock.now(), trouble: came.trouble, faults, waits: came.waits_to_change, keptFor: came.kept_for ?? [], here: mine.name, key: mine.key });
      return DONE;
    }
    case 'check': {
      const checked = await parts.check();
      if (what.json) {
        const { wrong, ...form } = writtenCheck(checked.form);
        const sentence = (one: typeof wrong[number]) => speaks.say({ say: 'check', checked: { ...checked, unaddressed: false, queue: null, form: { ...checked.form, wrong: [one] } } }).replace(/^lease: /, '');
        await shown.form(new TextEncoder().encode(JSON.stringify({ ...form, wrong: wrong.map((one) => ({ ...one, say: sentence(one) })) })));
      }
      else await shown.answer({ say: 'check', checked });
      return checked.form.whole ? DONE : NOT_DONE;
    }
    case 'help': await shown.answer(what.about === 'agents' ? await forAgents('agents', parts) : what.about === 'trust' || what.about === 'fault' ? { say: what.about } : { say: 'help', lone: mine.lone }); return DONE;
    case 'hook': {
      const text = !what.host ? '' : what.host.moment === 'failed' ? await endedOf(parts) : speaks.say(await forAgents('session', parts));
      await shown.form(new TextEncoder().encode(what.host && text ? enveloped(what.host, text) : '{}'));
      return DONE;
    }
    case 'rent': return rent(what.rent, shown, parts);
    case 'settings': return settings(what.json, shown, parts);
    case 'set': return set(what.set, shown, parts);
    case 'guard': return guard(what.how, shown, parts);
    case 'later': await shown.lines([{ say: 'later', word: what.word }]); return REFUSED;
    case 'wrong': await shown.lines([{ say: 'wrong-words', wrong: what.wrong }]); await writes(REFUSED_RESULT, shown, parts); return REFUSED;
  }
}
async function guard(how: GuardOrder, shown: Show, { receiver, clock }: Parts): Promise<number> {
  const came = await receiver.guard(how);
  if (typeof came === 'object' && 'refused' in came && came.refused === 'not-kept') { await shown.lines([{ say: 'guard-not-kept' }]); return NOT_DONE; }
  const kept = typeof came === 'object' && 'form' in came ? readKept(JSON.parse(new TextDecoder().decode(came.form))) : null;
  if (typeof came !== 'object' || !('form' in came)) return notDone(shown, came, null, clock, how && 'guard');
  if (!kept) return notDone(shown, { refused: 'too-far-apart' }, null, clock, null);
  await shown.answer({ say: 'guard', kept, now: clock.now() });
  return DONE;
}
async function rent(typed: RentTyped | null, shown: Show, { receiver, queue, terminal, speaks, clock, mine }: Parts): Promise<number> {
  const cannot = async (line: Says) => { await shown.lines([line]); return NOT_DONE; };
  const asked = mine.lone ? queue : receiver;
  const order = typed && rentOrder(typed, clock.now());
  let came = await asked.rent(order);
  if (order?.do === 'limit' && typeof came === 'object' && 'refused' in came && came.refused === 'needs-key') {
    const given = await terminal.asks(new TextEncoder().encode(speaks.say({ say: 'asks-key' })));
    if (given === 'nobody') return cannot({ say: 'no-key', why: given });
    if (given === 'SIGINT') { await shown.lines([{ say: 'no-key', why: 'cut' }]); return CUT[given]; }
    const key = given.typed.trim();
    if (!isServiceKey(key)) return cannot({ say: 'no-key', why: 'no-key' });
    came = await asked.rent({ ...order, key });
  }
  if (came === 'nobody') return cannot({ say: 'rent-alone' });
  const look = order ? 'rent' : null;
  if (mine.lone && typeof came === 'object' && 'unsure' in came) return cannot({ say: 'order-unsure', silent: 'queue', look: 'rent' });
  if (came === 'no answer' || 'unsure' in came) return notDone(shown, came, null, clock, look);
  if ('refused' in came && came.refused === 'not-kept') return cannot({ say: 'rent-not-kept', off: order?.do !== 'off' ? null : order.now ? 'now' : 'later' });
  if ('refused' in came && (came.refused === 'computers-not-there' || came.refused === 'computers-unread' || came.refused === 'computers-not-written')) return cannot({ say: 'rent-not-written', why: came.refused });
  if ('refused' in came) return came.refused === 'may-not-steer' ? cannot({ say: 'only-queue-rents' }) : notDone(shown, came, null, clock, mine.lone ? null : look);
  const form = JSON.parse(new TextDecoder().decode(came.form)) as RentForm;
  const { rented } = form;
  if (order?.do === 'off' && !rented) { await shown.answer({ say: 'rent-off', now: order.now, there: [] }); return DONE; }
  // The order is kept, and brings nothing before somebody has done something about it.
  if (!order || !rented || (rented.stopped !== null && (order.do === 'limit' || order.do === 'on'))) { await shown.answer({ say: 'rented', form, now: clock.now() }); return order ? NOT_DONE : DONE; }
  await shown.answer(order.do === 'limit' ? { say: 'rent-limit', rented } : order.do === 'on' ? { say: 'rent-on', until: order.until } : order.do === 'size' ? { say: 'rent-size', most: order.most, rented } : { say: 'rent-off', now: order.now, there: rented.there });
  // Whoever takes the queue away asks by this code whether one is left that costs money.
  return order.do === 'off' && order.now && rented.there.length ? NOT_DONE : DONE;
}
/** A session that begins waits two seconds, and the program itself takes a part of that. */
const TOLD_WITHIN = 1_000;
async function forAgents(say: 'agents' | 'session', { receiver, clock, mine: { lone } }: Parts): Promise<Says> {
  if (lone) return { say, lone, silent: false };
  const came = await Promise.race([receiver.status(), new Promise<'late'>((resolve) => { clock.ring(TOLD_WITHIN, () => resolve('late')); })]);
  return { say, lone, silent: typeof came === 'string' || 'refused' in came };
}
/** The project of the folder, or nothing when that is none, or when Git takes too long. */
async function projectHere({ code, folder, clock }: Parts): Promise<Name | null> {
  const found = await Promise.race([code.find(folder, ['lease'], { needs: [], here: true }), new Promise<null>((resolve) => { clock.ring(TOLD_WITHIN, () => resolve(null)); })]);
  return found && 'project' in found ? found.project : null;
}
/** What the guard has just ended of the session that the hook names, in the words that go into the output of a command elsewhere. */
async function endedOf({ terminal, speaks, clock, seesEnded }: Parts): Promise<string> {
  const late = new Promise<null>((resolve) => { clock.ring(TOLD_WITHIN, () => resolve(null)); });
  const session = await Promise.race([late, terminal.given().then(failedIn)]);
  const form = session && await Promise.race([late, seesEnded(session)]);
  const { noted = [] } = form ? readKept(JSON.parse(new TextDecoder().decode(form))) ?? {} : {};
  return noted.map((one) => speaks.say({ say: 'guard-ended', noted: one }).trim()).join('\n');
}
/** A program that types this does not wait for the queue, so neither does this command. */
const ANSWERS_WITHIN = 5_000;
const lateFrom = (clock: Clock) => new Promise<'late'>((resolve) => { clock.ring(ANSWERS_WITHIN, () => resolve('late')); });
async function outOrIn(what: Extract<Typed, { do: 'out' | 'in' }>, shown: Show, { receiver, clock, mine }: Parts): Promise<number> {
  const { of, as } = what;
  const late = lateFrom(clock);
  const until = what.do === 'out' && what.lasts !== null ? clock.now() + what.lasts : null;
  const came = await Promise.race([late, receiver.order(what.do === 'out' ? { do: 'out', of, until, as, because: what.because } : { do: 'in', of, as })]);
  if (came === 'late') { await shown.lines([{ say: 'out-or-in-unsure' }]); return NOT_DONE; }
  if (!isDone(came)) {
    if (came === 'no answer' || 'unsure' in came || came.refused !== 'may-not-steer') return notDone(shown, came, null, clock, 'status');
    await shown.lines([{ say: 'only-itself', here: mine.name, of }]);
    return NOT_DONE;
  }
  // It is done, so what is only told beside it may be missing.
  const now = await Promise.race([late, receiver.status()]);
  const whom = typeof came === 'string' ? [of ?? mine.name] : came.whom;
  const later = came === 'later';
  const stands = typeof now === 'object' && 'form' in now ? standsOf(JSON.parse(new TextDecoder().decode(now.form)) as Status, whom.find((one) => one !== null) ?? null, whom.length > 1) : { runs: null, held: false };
  await shown.answer(what.do === 'out' ? { say: 'is-out', of: whom, until, because: what.because, runs: stands.runs, later } : { say: 'is-in', of: whom, still: stands.held, later });
  return DONE;
}
/** A program knows only the codes of `lease status --json`. All others say that nothing was done, as when the queue cannot be asked. */
const REFUSAL: Readonly<Partial<Record<Refusal['refused'], Parameters<typeof refusalForm>[0]>>> = { 'may-not-steer': 'may-not-steer', 'connection-ended': 'connection-ended', 'unknown-computer': 'unknown-group', 'gives-no-cores': 'unknown-group', 'no-other-computer': 'no-other-computer' };
/** What the queue is asked for. It hears whether the folder is that of the project, because a computer speaks for the projects whose code lies on it. */
async function orderOf(what: ByHandTyped, until: number | null, parts: Parts): Promise<ByHand> {
  const liesHere = async (project: Name) => !parts.mine.lone && await projectHere(parts) === project;
  switch (what.do) {
    case 'pause': return { do: what.do, until, because: what.because };
    case 'go-on': return { do: what.do };
    case 'mode': return { do: what.do, of: what.of, is: what.ends ? null : what.is, until };
    case 'project-first': return { do: what.do, project: what.project, until, ends: what.ends, lies_here: await liesHere(what.project) };
    case 'avoid': return { do: what.do, of: what.of, project: what.project, until: nextOf(what.until, parts.clock.now()), because: what.because, anyway: what.anyway, lies_here: await liesHere(what.project) };
    case 'avoid-ends': return { do: what.do, of: what.of, project: what.project, lies_here: await liesHere(what.project) };
  }
}
async function byHand(what: ByHandTyped, shown: Show, parts: Parts): Promise<number> {
  const { receiver, clock, mine } = parts;
  const at = 'until' in what && what.until !== null ? nextOf(what.until, clock.now()) : null;
  const order = await orderOf(what, at, parts);
  const late = lateFrom(clock);
  const came = await Promise.race([late, receiver.order(order)]);
  if (!isDone(came)) {
    const silent = came === 'late' || came === 'no answer' || 'unsure' in came;
    if (what.json) await shown.form(new TextEncoder().encode(JSON.stringify(refusalForm(silent ? 'connection-ended' : REFUSAL[came.refused] ?? 'connection-ended'))));
    else if (came === 'late') await shown.lines([{ say: 'out-or-in-unsure' }]);
    else if (!silent && came.refused === 'may-not-steer') await shown.lines(['project' in what ? { say: 'only-own-projects', project: what.project } : { say: 'only-queue-steers' }]);
    else if (!silent && came.refused === 'no-other-computer' && what.do === 'avoid') await shown.lines([{ say: 'no-other-computer', project: what.project, until: at ?? 0, now: clock.now() }]);
    else await notDone(shown, came, null, clock, 'status');
    return NOT_DONE;
  }
  const now = await Promise.race([late, receiver.status()]);
  const form = typeof now === 'object' && 'form' in now ? JSON.parse(new TextDecoder().decode(now.form)) as Status : null;
  if (what.json) {
    // Without the state in time it is done all the same, so nothing here calls it refused.
    await shown.form(new TextEncoder().encode(form && typeof now === 'object' && 'own' in now ? withOwn(form, now.own) : JSON.stringify({ form: 1 })));
    return DONE;
  }
  const whom = (of: Name) => typeof came === 'object' ? came.whom : [mine.name === null ? null : of];
  if (what.do === 'pause') await shown.answer({ say: 'is-paused', until: at, because: what.because, form, now: clock.now() });
  else if (what.do === 'go-on') await shown.answer({ say: 'goes-on', form });
  else if (what.do === 'project-first') await shown.answer({ say: 'goes-first', project: what.project, ends: what.ends, until: at, instead: typeof came === 'object' ? came.instead : undefined, form, now: clock.now() });
  else if (what.do === 'avoid' || what.do === 'avoid-ends') await shown.answer({ say: 'keeps-off', of: whom(what.of), named: what.of, project: what.project, until: at, because: what.do === 'avoid' ? what.because : null, form, now: clock.now() });
  else await shown.answer({ say: 'has-mode', of: whom(what.of), is: what.ends ? null : what.is, until: at, form, now: clock.now() });
  return DONE;
}
/** What the queue says first counts, and only then this computer forgets it. */
async function leave({ of }: Extract<Typed, { do: 'leave' }>, shown: Show, { receiver, queue, clock, mine, forgetsQueue }: Parts): Promise<number> {
  const here = of === null || (!mine.lone && of === mine.name);
  const who = here ? mine.name : of;
  const cannot = async (why: LeaveWhy, jobs = 0) => { await shown.lines([{ say: 'has-not-left', of: who, here, why, jobs }]); return NOT_DONE; };
  if (here && mine.lone) return cannot('no-queue');
  const late = lateFrom(clock);
  const order = { do: 'leave', of: here ? null : of } as const;
  const came = await Promise.race([late, mine.lone ? queue.order(order) : receiver.order(order)]);
  if (came === 'nobody') return cannot('keeps-none');
  if (came === 'late') { await shown.lines([{ say: 'out-or-in-unsure' }]); return NOT_DONE; }
  if (!isDone(came)) {
    if (came === 'no answer' || 'unsure' in came) return notDone(shown, came, null, clock, 'status');
    switch (came.refused) {
      case 'has-jobs': return cannot(came.refused, came.jobs);
      case 'still-there': case 'not-heard-yet': case 'keeps-queue': case 'not-kept': return cannot(came.refused);
      case 'may-not-steer': await shown.lines([{ say: 'only-itself', here: mine.name, of }]); return NOT_DONE;
      default: return notDone(shown, came, null, clock, 'status');
    }
  }
  if (here && await forgetsQueue() !== 'kept') return cannot('file');
  await shown.answer({ say: 'has-left', of: who, here, later: came === 'later' || (typeof came === 'object' && 'later' in came), whom: typeof came === 'object' ? came.whom : [] });
  return DONE;
}
/** A line that this version cannot read is left out, as a newer queue may have written it. */
function endedIn(form: Uint8Array): readonly Ended[] {
  return new TextDecoder().decode(form).split('\n').flatMap((line) => {
    if (line === '') return [];
    const one = readEnded(JSON.parse(line));
    return one ? [one] : [];
  });
}
/** Does all that comes before a job is handed in, and hands in none. */
async function tries(command: readonly string[], shown: Show, parts: Parts): Promise<number> {
  const { code, folder, mine } = parts;
  const refuses = async (why: Refused, project: Name | null) => { await shown.lines([{ say: 'refused', why, mine, project }]); return REFUSED; };
  const found = await code.find(folder, command, { needs: [] });
  if ('refused' in found) return refuses(found, null);
  const picture = found.runs === 'copy' ? await code.picture(found, () => void shown.lines([{ say: 'looks-later' }])) : null;
  if (picture && 'refused' in picture) return refuses(picture, found.project);
  if (picture) await code.drop(picture);
  await shown.lines(before(found, picture, mine).filter(({ say }) => say === 'stays' || say === 'note'));
  const { may_go } = picture ?? found;
  await shown.answer({ say: 'tried', found, may_go, knows: mine.lone || may_go === 'home' ? null : await inQueue(parts), mine });
  return DONE;
}
/** The computers that the queue names, or nothing when it does not answer: a receiver alone knows only its own. Nor when it hides some from this one. */
async function inQueue({ receiver, clock, mine }: Parts): Promise<readonly Name[] | null> {
  const came = await Promise.race([receiver.status(), lateFrom(clock)]);
  if (typeof came === 'string' || 'refused' in came) return null;
  const { groups } = JSON.parse(new TextDecoder().decode(came.form)) as Status;
  const names = groups.flatMap(({ computers }) => computers.map(({ name }) => name));
  return names.some((name) => name !== mine.name) && !groups.some(({ hidden }) => hidden.computers) ? names : null;
}
/** `look`: the command that shows whether an order was done. Nothing for whoever only asked. */
async function notDone(shown: Show, came: Refusal | Unsure | 'no answer', number: Name | null, clock: Clock, look: 'status' | 'rent' | 'guard' | null): Promise<number> {
  const unsure = typeof came === 'object' && 'unsure' in came;
  await shown.lines([look && (unsure || (came !== 'no answer' && came.refused === 'connection-ended')) ? { say: 'order-unsure', silent: unsure ? 'receiver' : 'queue', look }
    : came === 'no answer' || unsure ? { say: 'no-receiver', number, asked: 'order', kept: false } : { say: 'not-done', why: came, number, kept: null, now: clock.now() }]);
  return NOT_DONE;
}

/** Only a computer with a card gets a job for one, so its system need not be said. What the settings say of the command still holds. */
function askedOf({ system: said, needs, minutes, here }: Options, resource: 'cpu' | 'gpu'): Asked {
  const system = said ?? (resource === 'gpu' ? 'any' : undefined);
  return { needs, here, ...system && { system }, ...minutes !== undefined && { minutes } };
}
/** A script that came along and that no settings name says nothing about what it is for. */
const isOwnScript = ({ kind, job: { command } }: Found) => kind.command === null && command.some((word) => typeof word !== 'string');

/** What its copy is prepared with. Before the job begins nobody knows which of two ways it takes, so they count only when both have the same. */
function preparedBy(found: Found): string | null {
  const ways = KINDS.flatMap((kind) => found.on?.[kind] ?? []);
  const [first, ...more] = new Set((ways.length ? ways : [found]).map(({ job }) => (job.prepare ?? found.made_there?.prepare)?.text ?? null));
  return more.length ? null : first ?? null;
}

/** What has to be known of a job before it runs, beside its number. */
function before(found: Found, picture: Picture | null, mine: Mine): readonly Says[] {
  const { project, repository, settings, settings_at, kind } = found;
  const lines: Says[] = [];
  const behind_folder = settings_at === null;
  if (settings === null && (picture || behind_folder)) lines.push({ say: 'no-settings', project, prepared: picture && preparedWith(found, picture), behind_folder });
  else if (picture && kind.command === null) lines.push({ say: 'no-such-command', project, prepared: preparedWith(found, picture) });
  const { may_go, stays } = picture ?? found;
  if (picture && !mine.lone && may_go === 'home') lines.push({ say: 'stays', stays, project, repository, mine });
  return [...lines, ...(picture?.notes ?? []).map((note) => ({ say: 'note', note }) as const)];
}

/** All that a job waits for whoever says its name. */
const WHO_WITHIN = 1_000;
/** Whose job it is, by the program of the person. A job goes without a name when that one cannot say it in time. */
function asksWho(who: Who, { runs, folder, clock }: Parts): { readonly name: Promise<Name | null>; end(): void } {
  const { said, end } = runs.asks(who, folder);
  const calm = clock.ring(WHO_WITHIN, end);
  return { name: said.then((came) => { calm(); return came === 'could not ask' ? null : whoIn(came.text); }), end };
}

const MINUTE = 60_000;
/** Whoever does not wait gives this computer so many minutes until the job is handed in. The first look at a large project takes some. */
const NOW_WITHIN = 5;
/** Says after a minute what a command does that has handed nothing in, and again when it does something else a minute later. `over` is what it did when `--now` waits no longer. */
function watches({ shown, clock, now }: { readonly shown: Show; readonly clock: Clock; readonly now: boolean }) {
  const over = Promise.withResolvers<{ readonly gave_up: Step }>();
  let [step, said, minutes]: [Step, Step | null, number] = ['finds', null, 0];
  let calm = clock.ring(MINUTE, passes);
  function passes() {
    minutes += 1;
    if (now && minutes >= NOW_WITHIN) return over.resolve({ gave_up: step });
    if (said !== step) void shown.lines([{ say: 'not-handed-in', step, minutes }]);
    said = step;
    calm = clock.ring(MINUTE, passes);
  }
  return { at(next: Step) { step = next; }, over: over.promise, ends() { calm(); } };
}

/** Types once more what was typed in that folder. Of a job in shares only those run that were red. */
async function repeats(number: Name, shown: Show, parts: Parts): Promise<number> {
  const came = await parts.receiver.red({ number });
  if (came === 'no answer' || !('words' in came)) return notDone(shown, came, number, parts.clock, null);
  const what = read(came.words);
  const { system } = came;
  return what.do === 'job' ? job(system ? { ...what, options: { ...what.options, system } } : what, came.words, came.only, shown, { ...parts, folder: came.folder }) : notDone(shown, { refused: 'words-not-kept' }, number, parts.clock, null);
}
type AsJob = { readonly found: Found; readonly picture: Picture };
/** `words`: all that was typed. `only`: of its shares no others. */
async function job({ resource, command, options }: Extract<Typed, { do: 'job' }>, words: readonly string[], only: Repeats['only'], shown: Show, parts: Parts): Promise<number> {
  const { terminal, code, chance, receiver, mine, folder, own } = parts;
  // Its place is held by the job around it, and it would wait for that one for ever.
  if (own.inside) return inPlace(command, null, shown, parts);
  const early = Promise.withResolvers<Cut>();
  // It is asked while the code is looked at, so it seldom holds anybody up.
  const asked = parts.who === null || options.as !== null || own.title !== null ? null : asksWho(parts.who, parts);
  const calm = terminal.cut(early.resolve);
  const { at, over, ends } = watches({ shown, clock: parts.clock, now: options.now });
  const refuses = async (line: Says) => { await shown.lines([line]); await writes(REFUSED_RESULT, shown, parts); return REFUSED; };
  const saysNotWhat = (found: Found) => isOwnScript(found) && options.what === null;
  const givesUp = () => Promise.race([code.stops(), new Promise<void>((resolve) => { parts.clock.ring(GIVES_UP_MS, resolve); })]);
  /**
   * Only whoever tries it as a job knows whether it can be one, and whether others may know of it. They may only when the same words
   * would be taken as a job. One that would be asked for its system or for what it does goes on without a name. Of one that no job can
   * do because of where its script lies, they may know whose work it is, when its card says so.
   */
  async function triedAsJob({ system }: Found): Promise<{ readonly no_job: boolean; readonly as_job: AsJob | null; readonly known_by?: KnownBy | null }> {
    const plain = { ...askedOf(options, resource), here: false };
    const typed = await code.find(folder, command, plain);
    const asksSystem = 'refused' in typed && typed.refused === 'no-system';
    const tried = asksSystem ? await code.find(folder, command, { ...plain, system }) : typed;
    if ('refused' in tried) return { no_job: cannotBeJob(tried), as_job: null, known_by: await code.knownBy(tried) };
    // Its card has changed since the first look, and keeps it in the folder now.
    if (tried.runs !== 'copy') return { no_job: true, as_job: null };
    // Whether a card keeps the same code elsewhere shows only in its files.
    const picture = await code.picture(tried, undefined, at);
    if ('refused' in picture) return { no_job: cannotBeJob(picture), as_job: null };
    await code.drop(picture);
    return { no_job: isKeptHere(picture), as_job: asksSystem || saysNotWhat(tried) ? null : { found: tried, picture } };
  }
  async function made(): Promise<{ stamped: Mark | 'could not ask' | null; found: Found; picture: Picture | null; no_job: boolean; as_job: AsJob | null; known_by: KnownBy | null; title: Name | null } | Says> {
    const found = await code.find(folder, command, askedOf(options, resource));
    if ('refused' in found) return { say: 'refused', why: found, mine, project: null };
    if (saysNotWhat(found)) return { say: 'says-not-what' };
    if (options.clean && found.runs !== 'copy') return { say: 'clean-in-folder' };
    const picture = found.runs === 'copy' ? await code.picture(found, () => void shown.lines([{ say: 'looks-later' }]), at) : null;
    if (picture && 'refused' in picture) return { say: 'refused', why: picture, mine, project: found.project };
    const { no_job, as_job, known_by = null } = found.runs === 'asked' && !isKeptHere(found) ? await triedAsJob(found) : { no_job: found.runs === 'asked', as_job: null, known_by: null };
    at('stamps');
    const stamped = found.runs === 'copy' ? null : await code.stamp(folder);
    return { stamped, found, picture, no_job, as_job, known_by, title: options.as ?? own.title ?? await asked?.name ?? null };
  }
  const come = await Promise.race([made(), early.promise, over]);
  asked?.end();
  calm();
  ends();
  if (typeof come === 'string') { await lastWord(shown.lines([{ say: 'cut-early' }]), parts.clock); await givesUp(); return CUT[come]; }
  if ('gave_up' in come) { await shown.lines([{ say: 'not-now-here', step: come.gave_up, minutes: NOW_WITHIN }]); await writes({ ...REFUSED_RESULT, how: 'not-now' }, shown, parts); await givesUp(); return NOT_NOW; }
  if ('say' in come) return refuses(come);
  const { stamped, found, picture, no_job, as_job, known_by, title } = come;
  const mark = newMark(chance);
  const { landing, short, alone, clean, now, pair, what } = options;
  const again = options.again || clean;
  const { stays: _here, settings: _where, settings_at: _name, ...said } = found;
  const image = picture && (({ stays: _why, notes: _notes, ...rest }) => rest)(picture);
  const known_as = as_job ? knownAs(as_job, { title, what }) : known_by;
  const typed_words = wordsOf(words);
  const hands = { mark, typed: { resource, folder, whole: wholeOf(command), title, what, landing, short, alone, again, now, pair, no_job, agent: parts.agent, session: own.session !== null && isName(own.session) ? own.session : null, ...typed_words && { words: typed_words }, ...only && { only } }, found: clean ? { ...said, job: { ...said.job, clean } } : said, picture: image, ...known_as && { known_as } };
  const exit = await follows(shown, parts, {
    which: { mark }, number: null, tied: own.tied, most: null, was: picture, first: before(found, picture, mine), faults: parts.faults,
    ...stamped !== null && stamped !== 'could not ask' && { changed: async () => { const now = await code.stamp(folder); return now !== 'could not ask' && now !== stamped; } },
    asker: { by: 'new', here: mine.name, key: mine.key, copies: found.runs === 'copy', in_container: isInContainer(found.job.command.map(String)) && !found.on, card: found.runs === 'card' ? { area: found.area, project: found.project } : null, prepare: preparedBy(found), gap: found.gap, ...clean && { clean } },
    asks: (tells) => receiver.handIn(hands, tells),
  });
  if (typeof exit === 'number') return exit;
  if (found.system !== 'any' && found.system !== mine.system) return refuses({ say: 'no-receiver', number: null, asked: 'job', kept: false });
  await shown.lines([{ say: 'no-line', why: exit.noLine }]);
  return inPlace(inFolder(found, mine.system, command), mark, shown, parts);
}
/** Runs a command where it was typed, without a place and without a copy. Without a `run` it is inside of one, and knows it already. */
async function inPlace(command: readonly string[], run: Mark | null, shown: Show, parts: Parts): Promise<number> {
  const { runs, terminal, folder } = parts;
  let turn: Promise<void> = Promise.resolve();
  const { ended, cut } = runs.start(command, folder, run, (from, bytes) => turn = turn.then(() => shown.piece(from, bytes)));
  const calm = terminal.cut(cut);
  const exit = await ended;
  calm();
  await shown.rest();
  if (typeof exit === 'number') { await writes(ranHere(exit), shown, parts); return exit; }
  const [program = ''] = command;
  await shown.lines([exit === 'not found' ? { say: 'not-found', program, lone: true } : { say: 'not-started', program }]);
  const code = exit === 'not found' ? NOT_FOUND : NO_RESULT;
  await writes(ranHere(code), shown, parts);
  return code;
}

/** Nobody has the job, and nobody can keep it. */
type NoLine = { readonly noLine: NoLineWhy };
const NO_LINES: readonly string[] = ['newer-state', 'unread-state', 'no-services'] satisfies readonly NoLineWhy[];
const isNoLine = (why: string): why is NoLineWhy => NO_LINES.includes(why);
function noLineOf(came: Over | Refusal | 'no answer'): NoLineWhy | undefined {
  if (came === 'no answer') return 'no-answer';
  if (!('refused' in came)) return undefined;
  return came.refused === 'not-kept' ? 'not-kept' : came.refused === 'cannot-begin' && isNoLine(came.why) ? came.why : undefined;
}
type Asks = {
  readonly which: Which; readonly asker: Asker; readonly number: Name | null; readonly tied: boolean;
  /** The code that was handed in. Whoever comes later hears of it when the job begins. */
  readonly was: Was | null;
  /** What has to be known of the job. Said once the receiver has it: when it refuses, none of that is true. */
  readonly first?: readonly Says[];
  /** Said then too: before that it may refuse because of the same. */
  readonly faults?: readonly Fault[];
  /** Whether the files are others than when the command was typed. Asked when it begins in the folder itself. */
  readonly changed?: () => Promise<boolean>;
  /** For how long somebody waits, or nothing for as long as it takes. */
  readonly most: number | null;
  asks(tells: Hears): Promise<Over | Refusal | Unsure | 'no answer'>;
};
const lastWord = (says: Promise<void>, clock: Clock) => Promise.race([says, new Promise<void>((resolve) => { clock.ring(LAST_WORD_MS, resolve); })]);

/** Prints what is heard of a job, until it is over or somebody has waited long enough. */
async function follows(shown: Show, parts: Parts, { which, asker, number: asked, tied, most, was: typed, first = [], faults = [], changed, asks }: Asks): Promise<number | NoLine> {
  const { terminal, clock, receiver } = parts;
  let was = typed;
  /** What has come of a line that may be a note. */
  let open = '';
  let [told, kept, over]: [Told, boolean, boolean] = [{ ...NOTHING, number: asked }, asked !== null, false];
  /** What comes at the same moment from the clock and from the receiver is printed one after the other. */
  let turn: Promise<void> = Promise.resolve();
  const inTurn = (does: () => Promise<void>) => turn = turn.then(() => over ? undefined : does());
  let [calm, unasks] = [() => {}, () => {}];
  function looksAgain(silent: number | null) {
    if (told.silent !== silent) { unasks(); unasks = told.silent === null ? () => {} : clock.ring(ASKS_FOR, () => ended.resolve('an hour')); }
    calm();
    const after = asksAgainIn(told, clock.awake(), clock.now());
    if (after > 0) calm = clock.ring(after, () => { void inTurn(async () => { await says(whyItWaits(told, clock.awake(), clock.now())); looksAgain(told.silent); }); });
  }
  async function says(next: { readonly told: Told; readonly shows: readonly Shows[] }) { told = next.told; await shown.lines(next.shows); }

  async function isKept() { if (kept) return; kept = true; await shown.lines(first); }

  const ended = Promise.withResolvers<Cut | 'long enough' | 'an hour'>();
  const uncut = terminal.cut(ended.resolve);
  const unwait = most === null ? () => {} : clock.ring(most, () => ended.resolve('long enough'));
  const came = await Promise.race([ended.promise, asks((said) => inTurn(async () => {
    await isKept();
    if (said.what === 'kept') { told = { ...told, number: said.number ?? told.number }; return shown.lines(faults.filter(({ why }) => why !== 'no-such-field').map((fault) => ({ say: 'wrong-setting', fault }))); }
    if (said.what === 'printed') {
      if (said.from === 'out' || said.from === 'err') await says(missesClean(told, asker));
      if (said.from !== 'programs') return shown.piece(said.from, said.bytes);
      const came = notesIn(open, said.bytes);
      open = came.rest;
      if (came.bytes.length) await shown.piece(said.from, came.bytes);
      for (const one of came.noted) await says(notes(told, one, asker));
      return;
    }
    if (said.what === 'begun' && told.run !== null && said.run !== told.run) shown.anew();
    if (said.what === 'begun') was ??= said.code;
    const { silent, run: before } = told;
    await says(hears(told, said, asker, clock.awake(), clock.now()));
    looksAgain(silent);
    if (said.what === 'begun' && told.run !== before && await changed?.()) await shown.lines([{ say: 'files-changed' }]);
  }))]);
  calm();
  unasks();
  uncut();
  unwait();
  const { number } = told;
  if (came === 'SIGHUP' || came === 'SIGINT' || came === 'SIGTERM') {
    const goes = tied && await Promise.race([receiver.order({ do: 'cancel', which }), new Promise<'late'>((resolve) => { clock.ring(LAST_WORD_MS, () => resolve('late')); })]) === 'done';
    await lastWord(inTurn(() => { over = true; return shown.lines([goes ? { say: 'cut-tied' } : number === null ? { say: 'cut-between' } : { say: 'cut', number }]); }), clock);
    over = true;
    return CUT[came];
  }
  await turn;
  over = true;
  if (typeof came === 'object' && 'how' in came && came.how === 'ran') await says(missesClean(told, asker));
  if (came === 'long enough') { await shown.lines([told.last ? { say: 'stands', state: told.last, now: clock.now() } : { say: 'no-receiver', number, asked: 'job', kept: true }]); return NOT_NOW; }
  if (came === 'an hour') { await shown.lines([{ say: 'an-hour', number }]); return NOT_NOW; }
  const perhaps = !kept && typeof came === 'object' && 'unsure' in came;
  const end = typeof came === 'object' && 'unsure' in came ? came.unsure ?? 'no answer' : came;
  // Whoever may have the job may run it, and the same work twice in one folder is worse than none.
  const noLine = kept || perhaps ? undefined : noLineOf(end);
  if (noLine) return { noLine };
  if (end === 'no answer') { await shown.lines([{ say: 'no-receiver', number, asked: 'job', kept: perhaps ? 'perhaps' : true }]); return NOT_NOW; }
  if ('refused' in end) {
    await shown.lines([{ say: 'not-done', why: end, number, kept: perhaps ? 'perhaps' : kept, now: clock.now() }]);
    const never = !(kept || perhaps) || end.refused === 'not-for-here';
    if (never) await writes(REFUSED_RESULT, shown, parts);
    return never || end.refused === 'output-gone' || end.refused === 'unknown-job' ? REFUSED : end.refused === 'too-far-apart' || end.refused === 'cannot-begin' ? NOT_NOW : NO_RESULT;
  }
  await isKept();
  const { shows, exit } = ends(end, asker, clock.now(), told.large);
  await shown.lines(shows);
  await writes(resultOf(end, was), shown, parts);
  return exit;
}
