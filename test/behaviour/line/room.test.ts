// Room by what is really used: who is there, the mode that follows, and what jobs may have then.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { modeOn } from '../../../src/line/domain/room.ts';
import { besides } from '../../../src/line/domain/view.ts';
import { DEFAULTS, type Facts, type Settings } from '../../../src/line/offers.ts';

const DESK = { name: called('Desk'), cores: 8, alone: called('Heron') };
const NEVER = setting({ computers: new Map([[called('Anvil'), { person: 'never' }]]) });
/** The mode of the processor of one computer, by what the first one said last. */
function modeOf(its: Readonly<Record<string, Partial<Facts>>>, { settings = DEFAULTS, silent = 0, hand: said }: { readonly settings?: Settings; readonly silent?: number; readonly hand?: 'full' | 'shared' } = {}) {
  const queue = hand(settings);
  queue.begins(...Object.keys(its));
  for (const [name, facts] of Object.entries(its)) queue.says(name, facts);
  const [name = ''] = Object.keys(its);
  if (said) queue.move({ what: 'mode', of: called(name), is: said, until: null, by: null });
  queue.pass(silent);
  const looked = { line: queue.state, now: { now: 1_000_000_000 + queue.awake, awake: queue.awake, key: '' as never }, settings };
  const { is, said: word, person } = modeOn(looked, besides(queue.state, queue.state.computers.find((one) => one.name === name) as never));
  return [is, word === null ? 'seen' : 'said', person];
}

test('a computer that nobody has touched for ten minutes is used in full, and whatever nobody can tell counts as somebody', () => {
  const touched = (untouched_minutes: number | null, more: Parameters<typeof modeOf>[1] = {}) => modeOf({ Anvil: { untouched_minutes } }, more);
  assert.deepEqual([0, 9, 10, 1440].map((minutes) => touched(minutes)), [['shared', 'seen', 'yes'], ['shared', 'seen', 'yes'], ['full', 'seen', 'no'], ['full', 'seen', 'no']]);
  assert.deepEqual(touched(null), ['shared', 'seen', 'unknown'], 'an older receiver, or one that cannot tell');
  assert.deepEqual(touched(1440, { silent: 61 }), ['shared', 'seen', 'unknown'], 'one that is silent');
  assert.deepEqual(touched(12, { settings: setting({ computers: new Map([[called('Anvil'), { person: 15 }]]) }) }), ['shared', 'seen', 'yes']);
  assert.deepEqual([touched(0, { settings: NEVER }), touched(null, { settings: NEVER, silent: 61 })], [['full', 'seen', 'no'], ['full', 'seen', 'no']], 'nobody ever sits there');
});
test('a word by hand goes before what is seen, and what is seen is still told', () => {
  assert.deepEqual(modeOf({ Anvil: { untouched_minutes: 0 } }, { hand: 'full' }), ['full', 'said', 'yes']);
  assert.deepEqual(modeOf({ Anvil: { untouched_minutes: 60 } }, { hand: 'shared' }), ['shared', 'said', 'no']);
});
test('for all that share a processor the computer around them speaks, because nobody sits at a system inside it', () => {
  const both = (heron: number | null, mill: number | null) => modeOf({ Mill: { untouched_minutes: mill, group: DESK }, Heron: { system: 'macos', untouched_minutes: heron, group: DESK } });
  assert.deepEqual([both(60, 0), both(0, 1440), both(null, 1440)], [['full', 'seen', 'no'], ['shared', 'seen', 'yes'], ['shared', 'seen', 'unknown']]);
  assert.deepEqual(modeOf({ Mill: { untouched_minutes: 1440, group: DESK } }), ['shared', 'seen', 'unknown'], 'nobody has heard it yet');
});
