// Every reason alone, and every two of them on two computers, with and without a rented one to come: whether the sentence is true for that state.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nameOf, onDay } from '../../../sim/things/typing.ts';
import { rankOf, soonest } from '../../../src/line/offers.ts';
import type { Reason } from '../../../src/talk/offers.ts';
import { COULD_NOT } from '../../../src/telling/domain/codes.ts';
import { silentOf, type Standing } from '../../../src/talk/domain/becomes.ts';
import { waitsOn } from '../../../src/words/domain/holds.ts';
import { say } from '../../../src/words/offers.ts';
import { waits } from '../../driver/evening.ts';

type Waits = ReturnType<typeof waits>;
const NOW = onDay('10:12');
const [ANVIL, HERON, KETTLE] = [nameOf('Anvil'), nameOf('Heron'), nameOf('Kettle')];
const MORE: Readonly<Record<string, object>> = {
  cores: { free: 1, needs: 4, holds: [], tuned: null }, system: { has: 'macos' }, out: { since: null }, silent: { since: null }, lacks: { program: 'pandoc', least: null, has: null },
  'busy-beside': { free: 1, needs: 3, uses: 8, of: 10, spare: 1 }, 'short-memory': { free_mb: 3072, needs_mb: 6144, kept_mb: null }, 'needs-quiet': { alone: null }, 'kept-for-another': { alone: null },
  'group-waits': { head: KETTLE }, 'with-its-pair': { pair: KETTLE }, 'only-own-jobs': { free_mb: 22_000 },
};
const TOO_BIG = { why: 'short-memory', free_mb: 7168, needs_mb: 40_960, kept_mb: null, card: { spare_mb: 8192, has_mb: 47_104, guess: false } };
const ALL = [...COULD_NOT.map((why) => ({ why, ...MORE[why] })), TOO_BIG, { why: 'group-waits', head: null }];
const on = (name: string, one: object) => ({ on: name, ...one }) as Reason;
const RENTING = [null, 'soon', 'comes', 'money-set-aside', 'most-at-once', 'money-of-the-month', 'service-pauses'] as const;

function* states(): Generator<Waits> {
  for (const renting of RENTING) for (const one of ALL) {
    yield waits('418', { system: 'linux', renting, reasons: [on(HERON, one)] });
    for (const other of ALL) yield waits('418', { system: 'linux', renting, reasons: [on(HERON, one), on(ANVIL, other)] });
  }
}
const sentence = (state: Waits) => say({ say: 'waits-for', state, reason: waitsOn(state, null, NOW)?.reason ?? null, now: NOW });
const isTooBig = (one: Reason) => one.why === 'short-memory' && one.card != null;

/** What a sentence claims, and when that is true. */
function untrue(state: Waits, says: string): string | null {
  const { reasons, renting } = state;
  const best = soonest(reasons);
  if (!best) return 'nothing holds it';
  const [rank, isToCome] = [rankOf(best), renting === 'soon' || renting === 'comes'];
  const isOff = (name: string | undefined) => reasons.some((one) => (one.on === name && one.why === 'silent') || (one.why === 'group-waits' && one.head === name));
  const names = (one: Reason) => says.includes(one.on ?? '') || (one.why === 'group-waits' && says.includes(one.head ?? ''));
  if (/none is on/.test(says) ? !reasons.every(({ why }) => why === 'silent' || why === 'system') : rank !== 0 && !reasons.some((one) => rankOf(one) === rank && names(one))) return 'its own reason';
  for (const [, name] of says.matchAll(/waits for (\w+), which (?:shares its processor with \w+ and )?is not on/g)) if (!isOff(name)) return `${name} is on`;
  if (/only \w+ can run it/.test(says) && (renting !== null || reasons.some((one) => one !== best && rankOf(one) < 7))) return 'another one can run it too';
  if (/can never begin|Withdraw/.test(says) && (renting !== null || !reasons.some(isTooBig) || reasons.some((one) => rankOf(one) < 7))) return 'it can begin elsewhere';
  if (/no computer can run it now/.test(says) && (isToCome || rank < 6)) return 'one can run it';
  if (/runs? macOS/.test(says) !== /and the job needs Linux/.test(says)) return 'why the system matters';
  if (/waits for a rented computer/.test(says)) return 'its own computer is left out';
  if (/rented computer (?:is on its way|comes) for it/i.test(says) !== (isToCome && rank > 3)) return 'whether a rented one is to come';
  if (/Rented computers are off/.test(says) !== (renting === 'money-of-the-month' && rank !== 0 && rank !== 3)) return 'whether the money is used up';
  return null;
}

test('the sentence is true for each reason, alone and beside each other one, with every state of the rented computers', () => {
  const wrong = [...states()].flatMap((state) => { const says = sentence(state); const why = untrue(state, says); return why ? [`${why}: ${state.reasons.map((one) => `${one.on} ${one.why}`).join(', ')}, ${state.renting}: ${says}`] : []; });
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} untrue`);
});
test('two states with one sentence are one cause, so nothing is printed twice', () => {
  const keys = new Map<string, string>();
  for (const renting of [...RENTING, 'none'] as const) for (const never_rented of renting === 'none' ? ['too-large', 'project-says-no', 'gpu', null] as const : [null]) for (const state of states()) {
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
test('while the queue is silent, the system is named only where that is what this computer lacks', () => {
  const says = (reason: Reason) => say({ say: 'queue-silent', here: HERON, ...silentOf({ tell: 'waits', number: nameOf('418'), system: 'linux', reasons: [reason] } as unknown as Standing, HERON, { runs_on: null, trouble: null }) });
  assert.match(says(on(HERON, { why: 'system', has: 'macos' })), /\. Heron runs macOS, and the job needs Linux\. Job 418 keeps its place/);
  assert.match(says(on(HERON, { why: 'lacks', ...MORE.lacks })), /, and this job cannot run on Heron\. Job 418 keeps its place/);
});
test('two computers with the other system stand together, behind the rest', () => {
  const state = waits('418', { system: 'linux', reasons: [on(HERON, { why: 'system', has: 'macos' }), on(ANVIL, { why: 'lacks', ...MORE.lacks }), on(KETTLE, { why: 'system', has: 'macos' })] });
  assert.match(sentence(state), /can run it now: Anvil lacks pandoc\. Heron and Kettle run macOS, and the job needs Linux\. When/);
});
