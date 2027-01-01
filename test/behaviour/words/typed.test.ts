import assert from 'node:assert/strict';
import test from 'node:test';
import { typed, type Options, type Typed, type WrongWords } from '../../../src/words/offers.ts';

const at = (line: string): Typed => typed(line.split(' ').filter(Boolean));
const NONE = { needs: [], here: false, landing: false, short: false, alone: false, again: false, clean: false, now: false, pair: null, what: null, as: null };
const job = (line: string, options: Partial<Record<keyof Options, unknown>>, command = ['npm', 'test'], resource = 'cpu') =>
  assert.deepEqual(at(line), { do: 'job', resource, command, options: { ...NONE, ...options } }, line);
const wrong = (line: string, what: WrongWords) => assert.deepEqual(at(line), { do: 'wrong', wrong: what }, line);

test('a job is what stands behind the options', () => {
  job('cpu -- npm test', {});
});
test('the options stand on either side of the resource, with a space or a sign between', () => {
  job('--here cpu -- npm test', { here: true });
  job('cpu --system linux --need arm,memory -- npm test', { system: 'linux', needs: ['arm', 'memory'] });
  job('--system=macos gpu --minutes=600 --landing -- npm test', { system: 'macos', minutes: 600, landing: true }, undefined, 'gpu');
  job('cpu --alone --pair before --again --now -- npm test', { alone: true, pair: 'before', again: true, now: true });
  job('cpu --clean -- npm test', { clean: true });
  job('cpu --short -- npm test', { short: true, minutes: 1 });
  job('cpu --as Tides --what tides -- npm test', { as: 'Tides', what: 'tides' });
});
test('what stands behind the two signs is never an option', () => {
  job('cpu -- npm test --here --on x -- y', {}, ['npm', 'test', '--here', '--on', 'x', '--', 'y']);
  assert.deepEqual((typed(['cpu', '--', 'echo', 'two  words', '']) as { command: unknown }).command, ['echo', 'two  words', '']);
});
test('words that are no command are said, one kind each', () => {
  wrong('', { why: 'nothing' });
  for (const line of ['cpu', 'cpu --', 'npm test', 'cpu --here --', '--here -- npm test']) wrong(line, { why: 'no-command' });
  wrong('cpu --on Anvil -- npm test', { why: 'names-a-computer' });
  wrong('cpu --system windows -- npm test', { why: 'system', said: 'windows' });
  wrong('cpu --need arm,network -- npm test', { why: 'need', said: 'network' });
  for (const minutes of ['0', '601', '1.5', '-3', 'x']) wrong(`cpu --minutes ${minutes} -- npm test`, { why: 'minutes' });
  wrong('cpu --pair before -- npm test', { why: 'pair-without-alone' });
  wrong('cpu --quick -- npm test', { why: 'option', option: '--quick' });
  wrong('cpu --here=yes -- npm test', { why: 'option', option: '--here=yes' });
  wrong('cpu --what -- npm test', { why: 'without-value', option: '--what' });
  assert.deepEqual(typed(['cpu', '--as', 'a\nb', '--', 'x']), { do: 'wrong', wrong: { why: 'without-value', option: '--as' } });
});
test('a job is named by its number, and one of the own line of a computer with the name of that', () => {
  assert.deepEqual(at('wait 412'), { do: 'wait', number: '412', most: null });
  assert.deepEqual(typed(['cancel', 'Big Heron-1']), { do: 'cancel', number: 'Big Heron-1' });
  assert.deepEqual(at('first 7'), { do: 'first', number: '7' });
  for (const [max, ms] of [['10m', 600_000], ['90s', 90_000], ['1h', 3_600_000], ['5', 300_000]] as const) assert.deepEqual(at(`wait 412 --max ${max}`), { do: 'wait', number: '412', most: ms });
  for (const line of ['wait', 'wait x', 'wait 0', 'wait 012']) wrong(line, { why: 'number', of: 'wait' });
  for (const line of ['wait 412 --max', 'wait 412 --max soon', 'wait 412 x', 'wait 412 --max 1m x']) wrong(line, { why: 'max' });
  wrong('cancel 412 413', { why: 'number', of: 'cancel' });
});
test('the short commands', () => {
  assert.deepEqual(at('status'), { do: 'status', as: 'short' });
  assert.deepEqual(at('status --all'), { do: 'status', as: 'all' });
  assert.deepEqual(at('status --json'), { do: 'status', as: 'json' });
  for (const line of ['status --json x', 'status --all --json', 'status all']) wrong(line, { why: 'usage', of: 'status' });
  for (const line of ['help', '--help', '-h']) assert.deepEqual(at(line), { do: 'help', about: 'all' });
  assert.deepEqual(at('help agents'), { do: 'help', about: 'agents' });
  assert.deepEqual(at('help fault'), { do: 'help', about: 'fault' });
  wrong('help me', { why: 'usage', of: 'help' });
  assert.deepEqual([at('leave'), typed(['leave', 'Big Heron'])], [{ do: 'leave', of: null }, { do: 'leave', of: 'Big Heron' }]);
  for (const line of ['leave --now', 'leave Big Heron']) wrong(line, { why: 'usage', of: 'leave' });
});
test('a computer is taken out and put back, by a person or by a program that says for how long', () => {
  assert.deepEqual(at('out'), { do: 'out', of: null, lasts: null, because: null, as: null });
  assert.deepEqual(at('out Anvil'), { do: 'out', of: 'Anvil', lasts: null, because: null, as: null });
  assert.deepEqual(at('out --for 30m --because meeting --as Notes'), { do: 'out', of: null, lasts: 1_800_000, because: 'meeting', as: 'Notes' });
  assert.deepEqual(typed(['out', 'Big Heron', '--because=a long meeting', '--for=1h']), { do: 'out', of: 'Big Heron', lasts: 3_600_000, because: 'a long meeting', as: null });
  assert.deepEqual(at('in Anvil --as Notes'), { do: 'in', of: 'Anvil', as: 'Notes' });
  for (const line of ['out --for 30m', 'out --because meeting', 'out --as Notes']) wrong(line, { why: 'for-and-because' });
  for (const line of ['out Anvil Heron', 'out --for soon --because x', 'out --for 0m --because x', 'out --of Anvil', 'out --for 1m --for 2m --because x', 'out --key x']) wrong(line, { why: 'usage', of: 'out' });
  for (const line of ['in --for 30m', 'in Anvil Heron']) wrong(line, { why: 'usage', of: 'in' });
  wrong('out --for', { why: 'without-value', option: '--for' });
});
test('the moments of a session, and none that somebody else may have one day', () => {
  assert.deepEqual(at('hook start claude'), { do: 'hook', host: { name: 'claude', moment: 'start' } });
  assert.deepEqual(at('hook child copilot'), { do: 'hook', host: { name: 'copilot', moment: 'child' } });
  for (const line of ['hook', 'hook start', 'hook end claude', 'hook start other', 'hook failed codex', 'hook failed other']) assert.deepEqual(at(line), { do: 'hook', host: null }, line);
});
