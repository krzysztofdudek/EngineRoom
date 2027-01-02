// Every reason alone, and every two of them on two computers, with and without a rented one: from the line of the queue on, whether the sentence
// that the command says is true of all that the queue knows, also of what the reader may not see.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nameOf, onDay, types } from '../../../sim/things/typing.ts';
import { hand, setting } from '../../../sim/things/queued.ts';
import type { Reason } from '../../../src/talk/offers.ts';
import { COULD_NOT } from '../../../src/telling/domain/codes.ts';
import { silentOf, stateOf, type Standing } from '../../../src/talk/domain/becomes.ts';
import { readTells } from '../../../src/talk/domain/said.ts';
import { readState } from '../../../src/talk/domain/told.ts';
import { tellFor } from '../../../src/telling/domain/line.ts';
import { waitsOn } from '../../../src/words/domain/holds.ts';
import { say } from '../../../src/words/offers.ts';
import { begun, over, waits } from '../../driver/evening.ts';

type Waits = ReturnType<typeof waits>;
const NOW = onDay('10:12');
const [ANVIL, HERON, KETTLE] = [nameOf('Anvil'), nameOf('Heron'), nameOf('Kettle')];
const MORE: Readonly<Record<string, object>> = {
  cores: { free: 1, needs: 4, holds: [], tuned: null }, system: { has: 'macos' }, out: { since: null }, silent: { since: null }, lacks: { program: 'pandoc', least: null, has: null },
  'busy-beside': { free: 1, needs: 3, uses: 8, of: 10, spare: 1 }, 'short-memory': { free_mb: 3072, needs_mb: 6144, kept_mb: null }, 'needs-quiet': { alone: null }, 'kept-for-another': { alone: null },
  'group-waits': { head: KETTLE }, 'with-its-pair': { pair: KETTLE }, 'only-own-jobs': { free_mb: 22_000 }, 'kept-off': { project: 'brook/harbour', until: onDay('12:00'), because: 'harbour release' },
};
const TOO_BIG = { why: 'short-memory', free_mb: 7168, needs_mb: 40_960, kept_mb: null, card: { spare_mb: 8192, has_mb: 47_104, guess: false } };
const LATE = [ANVIL, null].map((on) => ({ why: 'busy-beside', ...MORE['busy-beside'], free: 0, late: { on, until: onDay('10:40') } }));
const ALL = [...COULD_NOT.map((why) => ({ why, ...MORE[why] })), TOO_BIG, ...LATE, { why: 'group-waits', head: null }];
const on = (name: string, one: object) => ({ on: name, ...one }) as Reason;
const RENTING = [null, 'soon', 'comes', 'money-set-aside', 'most-at-once', 'money-of-the-month', 'service-pauses'] as const;

const RENTED = nameOf('Rented 1');
const OWN = nameOf('brook');
/** What the queue knows, what the command hears of it, and what it says. */
type Case = { readonly uncut: readonly Reason[]; readonly state: Waits };
/** The line of the queue: Heron, where the job was typed, and Anvil and Kettle, which work for these areas. */
function lineFor(areas: readonly string[]) {
  const queue = hand();
  queue.begins('Heron', 'Anvil', 'Kettle');
  queue.says('Heron', { areas: [OWN] });
  for (const name of ['Anvil', 'Kettle']) queue.says(name, { areas: areas.map(nameOf) });
  queue.says('Rented 1', { areas: [] });
  return queue.state;
}
const SHOWN = lineFor(['brook']);
const AREAS = [['brook'], ['brook', 'harbour'], ['harbour']] as const;
const LINES = AREAS.map((areas) => lineFor(areas));
const TELL = { tell: 'waits', to: HERON, mark: 'a1', number: nameOf('418'), place: 1, after: null, lone: false, system: 'linux', usual_seconds: null, minutes: 30, why: 'no-free-cores', with: null, never_rented: null, stays: null } as const;
function caseOf(line: typeof SHOWN, uncut: readonly Reason[], renting: Waits['renting'], more: object = {}): Case {
  const tell = tellFor(line, { self: HERON, areas: [OWN], steers: false }, { ...TELL, ...more, reasons: uncut, renting } as never);
  assert.ok(tell?.tell === 'waits');
  const state = stateOf(tell, null, { to_rented: 'default', may_go: 'home', project: 'brook/harbour', system_by: 'typed' } as never);
  assert.ok(state.what === 'waits');
  return { uncut, state };
}
function* states(): Generator<Case> {
  for (const renting of RENTING) for (const one of ALL) {
    yield caseOf(SHOWN, [on(HERON, one)], renting);
    for (const other of ALL) {
      for (const line of renting === null ? LINES : [SHOWN]) yield caseOf(line, [on(HERON, one), on(ANVIL, other)], renting);
      if (renting === null || renting === 'soon' || renting === 'money-of-the-month') yield caseOf(SHOWN, [on(HERON, one), on(RENTED, other)], renting);
    }
  }
}
let known: readonly Case[] | null = null;
/** Made by the first test that asks. Every process that runs tests loads this file, and most of them run none of these. */
const allStates = () => known ??= [...states()];
const sentence = (state: Waits) => say({ say: 'waits-for', state, reason: waitsOn(state, null, NOW)?.reason ?? null, now: NOW });
const isTooBig = (one: Reason) => one.why === 'short-memory' && one.card != null;

/** In this order they end: by themselves, unheard, away, once somebody has done something, when no other one can, never. The order is written down here anew. */
const ENDS = [
  ['code-on-its-way', 'queue-full'], ['cores', 'one-at-a-time', 'enough-of-others', 'enough-copies', 'kept-for-another', 'busy-beside', 'short-memory', 'gpu-busy', 'copy-in-use', 'needs-quiet'],
  ['looks-for-program', 'looks-for-card', 'not-heard-yet'], ['out', 'silent', 'group-waits', 'just-back', 'kept-off'], ['on-battery', 'hot', 'docker', 'no-tools', 'old-version', 'short-disk', 'only-own-jobs'],
  ['with-its-pair', 'others-can', 'only-landings', 'went-silent'],
] as const satisfies readonly (readonly Reason['why'][])[];
const [CODE, BUSY, UNHEARD, , MENDS, STEPS, NEVER] = [0, 1, 2, 3, 4, 5, 6] as const;
const endOf = (one: Reason) => { const at = ENDS.findIndex((codes) => (codes as readonly string[]).includes(one.why)); return at < 0 || isTooBig(one) ? NEVER : at; };
const least = (all: readonly Reason[]) => Math.min(NEVER, ...all.map(endOf));
const isFull = (one: Reason) => one.on === RENTED && (ENDS[BUSY] as readonly string[]).slice(0, 7).includes(one.why) && !isTooBig(one);

/** What a sentence claims of all that the queue knows, and when that is true. */
function untrue({ uncut, state: { reasons, renting, left_out } }: Case, says: string): string | null {
  const [own, rented] = [reasons.filter(({ on: its }) => its !== RENTED), reasons.filter(isFull)];
  const [end, isToCome] = [least(own), renting === 'soon' || renting === 'comes'];
  const others = (name: string | undefined) => uncut.filter((one) => one.on !== name);
  const names = (one: Reason) => says.includes(one.on ?? '') || (one.why === 'group-waits' && says.includes(one.head ?? ''));
  if ((left_out === true) !== (reasons.length < uncut.length)) return 'whether some were left out';
  if (left_out && /none is on|only \w+ can|no computer can|can never begin|Withdraw|tell the person/.test(says)) return 'it speaks for all';
  for (const { on: its } of uncut) if (its !== null && !reasons.some((one) => one.on === its || ('head' in one && one.head === its)) && says.includes(its)) return `it names ${its}`;
  // Of what it may not name it says nothing, so only the place of the job is left.
  // Somebody whose T3 is slow has a right to be found by name, and nobody else.
  for (const [, name] of says.matchAll(/T3 on (\w+) answers late/g)) if (!uncut.some((one) => one.why === 'busy-beside' && one.late?.on === name)) return `T3 on ${name} is not late`;
  for (const [, name, idle, most, used, needs] of says.matchAll(/(\w+) has (\d+) free cores?, but jobs may use no more than (\d+) there, and (?:they do now|they use (\d+) now, while it needs (\d+))/g)) {
    const its = uncut.find((one) => one.on === name && one.why === 'cores');
    if (its?.why !== 'cores' || its.ceiling?.idle !== Number(idle) || its.ceiling.most !== Number(most) || Number(idle) < its.needs) return `the ceiling on ${name}`;
    if (used === undefined ? its.ceiling.used < Number(most) : Number(used) + Number(needs) <= Number(most)) return `what jobs use on ${name}`;
  }
  if (reasons.length === 0 && left_out) return /^lease: job 418 waits for its turn, and it is next\. When/.test(says) ? null : 'more than its place';
  for (const [, name] of says.matchAll(/keeps off (Rented \d+|\w+)/g)) if (!uncut.some((one) => one.on === name && one.why === 'kept-off')) return `nobody keeps it off ${name}`;
  if (/none is on/.test(says) && !uncut.every(({ why }) => why === 'silent' || why === 'system')) return 'one is on';
  for (const [, name] of says.matchAll(/waits for (\w+), which (?:shares its processor with \w+ and )?is not on/g)) if (!uncut.some((one) => (one.on === name && one.why === 'silent') || (one.why === 'group-waits' && one.head === name))) return `${name} is on`;
  for (const [, name] of says.matchAll(/only (\w+) can run it/g)) if (renting !== null || least(others(name)) < NEVER) return 'another one can run it too';
  if (/can never begin|Withdraw/.test(says) && (renting !== null || !uncut.some(isTooBig) || least(uncut) < NEVER)) return 'it can begin elsewhere';
  if (/no computer can run it now/.test(says) && (isToCome || least(uncut) < STEPS)) return 'one can run it';
  if (/runs? macOS/.test(says) !== /and the job needs Linux/.test(says)) return 'why the system matters';
  // Its own computers come first, unless none of them is busy or needs somebody and a rented one is only full.
  const isRented = rented.length > 0 && end !== MENDS && end >= UNHEARD;
  if (/waits for a rented computer, and those that are on are full/.test(says) !== isRented) return 'whether it waits for one that is rented and on';
  if (/The rented computers that are on are full/.test(says) !== (rented.length > 0 && end === MENDS)) return 'whether the rented ones are full';
  if (isRented) return null;
  const all = end < UNHEARD || end === MENDS ? own : reasons;
  const first = least(all);
  if (first !== CODE && !/none is on/.test(says) && !all.some((one) => endOf(one) === first && names(one))) return 'its own reason';
  if (rented.length === 0 && /rented computer (?:is on its way|comes) for it/i.test(says) !== (isToCome && first > UNHEARD)) return 'whether a rented one is to come';
  if (rented.length === 0 && /money of this month is used up/.test(says) !== (renting === 'money-of-the-month' && first !== CODE && first !== UNHEARD)) return 'whether the money is used up';
  return null;
}

test('the sentence is true of all that the queue knows, for each reason alone and beside each other one', () => {
  const wrong = allStates().flatMap((one) => { const says = sentence(one.state); const why = untrue(one, says); return why ? [`${why}: ${one.uncut.map((its) => `${its.on} ${its.why}`).join(', ')}, ${one.state.renting}, ${one.state.left_out}: ${says}`] : []; });
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} untrue`);
});
test('the same from the first word of each computer on, with the reasons that the line finds itself', () => {
  const ALWAYS = [{ cores: 1, processors: 1 }, { docker: false }, { system: 'macos' }, { battery: true }, { hot: true }, { disk_free_mb: 1 }, { cores: 0 }, null] as const;
  const used = { outside_cores: 0, inside_cores: 0 };
  const BY_USE = [{ ...used, untouched_minutes: 0 }, { ...used, untouched_minutes: 60 }, { ...used, untouched_minutes: 60, outside_cores: 7 }, { ...used, t3: [{ on: null, ms: null, late: true }] }, { system: 'macos' }, { cores: 0 }, null] as const;
  const DAYS = [[setting({}), ALWAYS, 1], [setting({}, { room: 'by-use' }), BY_USE, 7]] as const;
  const wrong: string[] = [];
  let count = 0;
  const seen = new Set<string>();
  for (const [settings, FACTS, cores] of DAYS) for (const areas of AREAS) for (const heron of FACTS) for (const anvil of FACTS) {
    const queue = hand(settings);
    queue.begins('Heron', 'Anvil', 'Kettle');
    const speaks = () => { for (const [name, its, whose] of [['Heron', heron, ['brook']], ['Anvil', anvil, areas]] as const) if (its) queue.says(name, { ...its, areas: whose.map(nameOf) }, queue.state.jobs.some(({ run }) => run?.on === name) ? [queue.there(`full ${name}`)] : []); };
    speaks();
    for (const name of ['Heron', 'Anvil']) queue.hands(`full ${name}`, { typed_on: name, may_go: [name], measured: { cores, memory_mb: 100, seconds: 900 }, command: `make ${name}` });
    queue.hands('waits', { area: OWN, system: 'linux', needs: { programs: [], arm: false, memory: false, docker: true }, measured: { cores: cores === 1 ? 8 : 4, memory_mb: 100, seconds: 900 } });
    for (let passed = 0; passed < 200; passed += 50) { queue.pass(50); speaks(); }
    const tell = queue.stands('Heron').find((one) => one.tell === 'waits' && one.mark === 'waits');
    if (tell?.tell !== 'waits') continue;
    count += 1;
    const kept = readTells(JSON.parse(JSON.stringify([tell])));
    assert.deepEqual(kept, [tell]);
    const one = caseOf(queue.state, tell.reasons as readonly Reason[], tell.renting, tell);
    const says = sentence(one.state);
    const why = untrue(one, says);
    for (const kind of ['no more than', 'answers late', 'other programs']) if (says.includes(kind)) seen.add(kind);
    if (why) wrong.push(`${why}: ${one.uncut.map((its) => `${its.on} ${its.why}`).join(', ')}, ${one.state.left_out}: ${says}`);
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} untrue`);
  assert.ok(count > 200, String(count));
  assert.deepEqual([...seen].sort(), ['answers late', 'no more than', 'other programs'], 'the states of both rules were there');
});
test('two states with one sentence are one cause, so nothing is printed twice', () => {
  const keys = new Map<string, string>();
  for (const renting of [...RENTING, 'none'] as const) for (const never_rented of renting === 'none' ? ['too-large', 'project-says-no', 'gpu', null] as const : [null]) for (const { state } of allStates()) {
    if (state.renting !== (renting === 'none' ? null : renting)) continue;
    const of = { ...state, never_rented };
    const [says, key] = [sentence(of), waitsOn(of, null, NOW)?.key ?? ''];
    assert.equal(keys.get(says) ?? key, key, says);
    keys.set(says, key);
  }
});
test('a job always hears a cause: what comes first, or else its place', () => {
  const says = (more: Parameters<typeof waits>[1]) => sentence(waits('418', more)).replace(/^lease: job 418 (.*?) When it begins is not known\..*$/, '$1');
  assert.equal(says({}), 'waits for its turn, and it is next.');
  assert.equal(says({ place: 4 }), 'waits for its turn: 3 jobs are before it.');
  assert.equal(says({ lone: true, after: nameOf('415') }), 'waits for its turn: job 415 is before it.');
  const full = on(ANVIL, { why: 'cores', ...MORE.cores });
  assert.equal(says({ reasons: [full], comes_first: { what: 'landing', number: nameOf('412') } }), 'waits for job 412, the landing of its project that is before it.');
  assert.equal(says({ comes_first: { what: 'landing', number: null } }), 'waits for another landing of its project, which is before it.');
  assert.equal(says({ comes_first: { what: 'queue', number: null } }), 'waits for the queue, which has given it to a computer and does not answer now.');
  assert.match(says({ reasons: [on(HERON, { why: 'docker' })], comes_first: { what: 'landing', number: nameOf('412') } }), /Docker does not work there/, 'what somebody has to mend is said all the same');
  assert.equal(waitsOn(waits('418', { comes_first: { what: 'same', number: nameOf('412') } }), null, NOW), null, 'a line of its own has told of it');
});
test('a job hears of a pause of all work before anything else, and of another end anew', () => {
  const paused = (until: number | null, more: Parameters<typeof waits>[1] = {}) => waits('418', { paused: { since: onDay('10:00'), until }, reasons: [on(HERON, { why: 'out', since: onDay('10:00') })], ...more });
  assert.equal(sentence(paused(onDay('18:00'))), 'lease: job 418 waits: all work is paused until 18:00. It begins by itself when work goes on. No longer needed: lease cancel 418');
  assert.equal(sentence(paused(null)), 'lease: job 418 waits: all work is paused. It begins by itself when work goes on. No longer needed: lease cancel 418');
  assert.match(sentence(paused(null, { comes_first: { what: 'landing', number: nameOf('412') } })), /all work is paused/);
  const keys = [paused(onDay('18:00')), paused(null), waits('418', {})].map((one) => waitsOn(one, null, NOW)?.key);
  assert.equal(new Set(keys).size, 3);
  assert.equal(waitsOn(paused(null), null, NOW)?.passes, false, 'it is said at once, because a minute does not end it');
});
test('while the queue is silent, the system is named only where that is what this computer lacks', () => {
  const silent = (reason: Reason) => silentOf({ tell: 'waits', number: nameOf('418'), system: 'linux', reasons: [reason] } as unknown as Standing, HERON, { runs_on: null, trouble: null });
  const says = (reason: Reason) => say({ say: 'queue-silent', here: HERON, ...silent(reason) });
  assert.match(says(on(HERON, { why: 'system', has: 'macos' })), /\. Heron runs macOS, and the job needs Linux\. Job 418 keeps its place/);
  assert.match(says(on(HERON, { why: 'lacks', ...MORE.lacks })), /, and this job cannot run on Heron\. Job 418 keeps its place/);
  assert.deepEqual([null, onDay('12:00')].map((until) => silent(on(HERON, { why: 'no-jobs', tuned: { until } })).why), ['cannot-here', 'here'], 'it waits there for the hour, and for nothing without one');
});
test('two computers with the other system stand together, behind the rest', () => {
  const state = waits('418', { system: 'linux', reasons: [on(HERON, { why: 'system', has: 'macos' }), on(ANVIL, { why: 'lacks', ...MORE.lacks }), on(KETTLE, { why: 'system', has: 'macos' })] });
  assert.match(sentence(state), /can run it now: Anvil lacks pandoc\. Heron and Kettle run macOS, and the job needs Linux\. When/);
});

/** What the command says of a free computer of the other system, and how it is made for each pair of states. */
const otherLine = (state: Waits) => {
  const its = state.other_system;
  return its?.free[0] ? say({ say: 'other-system', number: state.number, system: state.system, on: its.free[0], has: its.has, settings: its.settings }) : null;
};
test('that a computer of the other system is free is said exactly when the same job with any would begin there now, and none with its own is on', () => {
  const KINDS = { linux: 'Linux', macos: 'macOS' } as const;
  const FACTS = [{}, null, 'out', { docker: false }, { cores: 1, processors: 1 }, { hot: true }, { memory_free_mb: 1 }, { cores: 0 }] as const;
  const wrong: string[] = [], seen = new Set<string>();
  for (const settings of [setting({}), setting({}, { room: 'by-use' })]) for (const needs of ['linux', 'macos'] as const) for (const areas of AREAS) for (const same of FACTS) for (const other of FACTS) for (const alone of [false, true]) {
    const has = needs === 'linux' ? 'macos' : 'linux';
    /** Anvil has the system that the job needs, and Kettle the other one. Heron only types. */
    const scene = (system: 'any' | 'linux' | 'macos') => {
      const queue = hand(settings);
      queue.begins('Heron', 'Anvil', 'Kettle');
      const speaks = () => {
        queue.says('Heron', { cores: 0, system: has, areas: [OWN] });
        for (const [name, its, runs] of [['Anvil', same, needs], ['Kettle', other, has]] as const) if (its) queue.says(name, { outside_cores: 0, inside_cores: 0, ...its === 'out' ? {} : its, system: runs, areas: areas.map(nameOf) });
      };
      for (const [name, its, runs] of [['Anvil', same, needs], ['Kettle', other, has]] as const) if (its === null) queue.says(name, { system: runs, areas: areas.map(nameOf) });
      for (let passed = 0; passed < 200; passed += 50) { speaks(); queue.pass(50); }
      speaks();
      for (const [name, its] of [['Anvil', same], ['Kettle', other]] as const) if (its === 'out') queue.move({ what: 'out', of: nameOf(name), out: { as: null, because: null, until: null }, by: null });
      queue.hands('waits', { area: OWN, system, alone, needs: { programs: [], arm: false, memory: false, docker: true }, measured: { cores: 2, memory_mb: 100, seconds: 300 } });
      return queue;
    };
    const queue = scene(needs);
    const tell = queue.stands('Heron').find((one) => one.tell === 'waits');
    if (tell?.tell !== 'waits') continue;
    assert.deepEqual(readTells(JSON.parse(JSON.stringify([tell]))), [tell]);
    const { state } = caseOf(queue.state, tell.reasons as readonly Reason[], tell.renting, tell);
    assert.deepEqual(readState(JSON.parse(JSON.stringify(state))), state);
    const says = otherLine(state);
    // Written down here anew: who is on, and where the queue itself would put the same job.
    const isOff = same === null || same === 'out' || ('cores' in same && same.cores === 0);
    const wanted = isOff && scene('any').on('waits') === 'Kettle' && (areas as readonly string[]).includes('brook');
    const what = JSON.stringify([needs, areas, same, other, alone]);
    if ((says !== null) !== wanted) wrong.push(`${what}: ${says}`);
    if (says && !says.includes(`and none is on. Kettle is free and runs ${KINDS[has]}.`)) wrong.push(`${what}: ${says}`);
    seen.add(says ? 'said' : areas.length === 1 && areas[0] === 'harbour' ? 'hidden' : 'unsaid');
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} untrue`);
  assert.deepEqual([...seen].sort(), ['hidden', 'said', 'unsaid']);
});
test('a free computer of the other system: the words for whoever typed the system, and for the settings of a project', () => {
  const its = (system: 'linux' | 'macos', settings: string | null) => otherLine(waits('418', { system, other_system: { has: system === 'linux' ? 'macos' : 'linux', free: [system === 'linux' ? HERON : ANVIL], settings: settings === null ? null : nameOf(settings) } }));
  assert.equal(its('linux', null), 'lease: job 418 waits for a computer with Linux, and none is on. Heron is free and runs macOS. Does this command run there too? Then type: lease cancel 418, and hand it in again with --system any. Else it begins by itself when one is back.');
  assert.equal(its('linux', 'brook/harbour'), 'lease: job 418 waits for a computer with Linux, and none is on. Heron is free and runs macOS, but the settings of brook/harbour say that this command needs Linux. If it runs on macOS too, whoever keeps those settings can write "any" there. Else it begins by itself when one is back.');
  assert.equal(its('macos', null), 'lease: job 418 waits for a Mac, and none is on. Anvil is free and runs Linux. Does this command run there too? Then type: lease cancel 418, and hand it in again with --system any. Else it begins by itself when one is back.');
  assert.equal(its('macos', 'brook/harbour'), 'lease: job 418 waits for a Mac, and none is on. Anvil is free and runs Linux, but the settings of brook/harbour say that this command needs macOS. If it runs on Linux too, whoever keeps those settings can write "any" there. Else it begins by itself when one is back.');
});
test('who has named the system decides the words, and of a job from an older command nothing is said', () => {
  const tell = { ...TELL, reasons: [], renting: null, other_system: { has: 'macos', free: [HERON] } } as never;
  const from = (system_by?: string) => { const state = stateOf(tell, null, { to_rented: 'default', may_go: 'home', project: nameOf('brook/harbour'), ...system_by && { system_by } } as never); return state.what === 'waits' ? state.other_system : null; };
  assert.deepEqual([from('typed'), from('settings'), from()], [{ has: 'macos', free: [HERON], settings: null }, { has: 'macos', free: [HERON], settings: 'brook/harbour' }, undefined]);
});
test('it is said once for a job, after a minute, also when the other computer is busy for a while or the job was back', async () => {
  const other_system = { has: 'macos', free: [HERON], settings: null } as const;
  const state = (more: object = {}) => waits('418', { system: 'linux', reasons: [on(ANVIL, { why: 'silent', since: null }), on(HERON, { why: 'system', has: 'macos' })], ...more });
  const shown = async (...says: NonNullable<Parameters<typeof types>[1]>['says'] & object) => (await types(['cpu', '--system', 'linux', '--', 'make'], { says: [...says, over('418')] })).screen.err.split('\n').filter((line) => line.includes('is free and runs')).length;
  assert.equal(await shown(state({ other_system }), { rest: 59_000 }), 0);
  assert.equal(await shown(state({ other_system }), { rest: 61_000 }), 1);
  assert.equal(await shown(state(), { rest: 300_000 }, state({ other_system }), { rest: 1_000 }), 1, 'it has waited for its minute');
  assert.equal(await shown(state({ other_system }), { rest: 61_000 }, state(), { rest: 61_000 }, state({ other_system }), { rest: 61_000 }, begun('418'), { what: 'back', number: nameOf('418'), on: ANVIL, why: 'silent' }, state({ other_system }), { rest: 61_000 }), 1);
  assert.equal(await shown(state(), { rest: 300_000 }), 0);
});
