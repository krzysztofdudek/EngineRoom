// The short `lease status`: what is yours, how much else there is, and what somebody has to look at.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { nameOf, onDay, types } from '../../sim/things/typing.ts';
import { isWholePath } from '../../src/shared/domain/texts.ts';
import { given } from '../../sim/worlds/one-job.ts';

const saved = JSON.parse(readFileSync(new URL('../saved/telling/status/1.json', import.meta.url), 'utf8'));
const at = (time: string) => new Date(onDay(time)).toISOString();
const [RUN, WAITS] = [saved.groups[0].runs[0], saved.waiting[0]];
const run = (number: number, project: string | null, began: string, more: object = {}) => ({ ...RUN, number, project, began_at: at(began), ...more });
const full = (on: string) => ({ on, why: 'cores', program: null, needs_cores: 4, free_cores: 0 });
const waits = (number: number, project: string | null, ahead: number, more: object = {}) => ({ ...WAITS, number, project, ahead, system: 'any', reasons: [full('Anvil')], ...more });
const typed = (number: string, session: string | null) => ({ number: nameOf(number), state: 'waits' as const, whole: null, folder: given(isWholePath, '/Users/alice/tidebook'), run: null, session: session === null ? null : nameOf(session), title: null });
const anvil = { ...saved.groups[0], runs: [run(421, 'brook/harbour', '14:07')], hidden: { jobs: 8, cores: 8, computers: 0, gpu_jobs: 0 } };
const FORM = { ...saved, groups: [anvil], waiting: [waits(418, 'brook/tidebook', 3), waits(422, 'brook/tidebook', 4), waits(423, 'brook/tidebook', 5)], waiting_hidden: 9, rented: null, unusual: [] };
const shows = async (some: object, evening: object = {}) => {
  const { screen, exit } = await types(['status'], { form: JSON.stringify({ ...FORM, ...some }), time: '14:10', own: { title: null, tied: false, inside: false, result: null, session: nameOf('s1') }, typedHere: [typed('418', 's1')], ...evening } as never);
  assert.equal(exit, 0);
  return screen.out;
};
const END = 'Everything: lease status --all\n';

test('design: part 14, the short status', async () => {
  const held = [{ by: 'person', why: 'harbour release', until: at('18:00'), on: null }];
  const heron = { ...saved.groups[1], held, runs: [] };
  const rented = { ...saved.rented, runs: [], computers: 3, limit_month: 40, spent_month: 39.07, limit_day: null };
  assert.equal(await shows({ groups: [anvil, heron], rented, wrong_tuning: [{ path: ['computers', 'Anvill'], why: 'unknown-field', holds: null }] }), `yours: 418 waits for free cores, 3 before it
brook/tidebook: 2 wait
all: 9 run, 12 wait
Heron is kept for "harbour release" until 18:00 \u00b7 rented: 3 on, $0.93 left this month
wrong: tuning: "computers.Anvill" is no field that Engine Room knows, so the default holds
${END}`);
});
test('yours are the jobs of this conversation, and those of another one count to their project', async () => {
  const two = { waiting: [waits(418, 'brook/tidebook', 0), waits(422, 'brook/tidebook', 1)], waiting_hidden: 0, groups: [{ ...anvil, runs: [run(421, 'brook/tidebook', '14:07')] }] };
  assert.match(await shows(two, { typedHere: [typed('418', 's2'), typed('421', 's1')] }), /^yours: 421 runs on Anvil, 3 of about 6 min\nbrook\/tidebook: 2 wait\nall: 9 run, 2 wait\n/);
  assert.match(await shows(two, { typedHere: [typed('418', 's1')] }), /^yours: 418 waits for free cores\nbrook\/tidebook: 421 runs on Anvil, 3 of about 6 min \u00b7 1 more waits\n/);
  assert.match(await shows(two, { typedHere: [] }), /^yours: nothing runs or waits\n/);
});
test('a busy morning stays short, and nothing of another area gets a name', async () => {
  const many = Array.from({ length: 40 }, (_, at) => 600 + at);
  const out = await shows({ waiting: many.map((number) => waits(number, 'brook/tidebook', number - 600)), groups: [{ ...anvil, runs: many.slice(0, 20).map((number) => run(number + 100, 'brook/harbour', '14:00')) }] }, { typedHere: many.slice(0, 12).map((number) => typed(String(number), 's1')) });
  assert.match(out, /^yours: 600 waits for free cores \u00b7 601 .* \u00b7 8 more of yours\nbrook\/tidebook: 28 wait\nall: 28 run, 49 wait\n/);
  assert.ok(out.length / 4 < 250, `${out.length / 4} tokens`);
});
test('the short status says what each job of yours waits for', async () => {
  const says = async (one: object, more: object = {}) => /^yours: 418 (.*)/.exec(await shows({ waiting: [waits(418, 'brook/tidebook', 0, { reasons: [{ program: null, needs_cores: null, free_cores: null, ...one }], ...more })] }))?.[1];
  assert.equal(await says({ on: 'Heron', why: 'short-memory' }), 'waits for memory on Heron');
  assert.equal(await says({ on: 'Heron', why: 'docker' }), 'waits for Heron: Docker does not work there');
  assert.equal(await says({ on: 'Heron', why: 'silent' }), 'waits for Heron, which is not on');
  assert.equal(await says(full('Anvil'), { system: 'macos', starts_about: at('14:55') }), 'waits for free cores with macOS, likely to begin at about 14:55');
  assert.equal(await says({ on: 'Heron', why: 'full-moon' }, { why: 'nobody-takes-work' }), 'waits', 'a reason of a newer queue');
  assert.equal(await says({ on: 'Heron', why: 'copy-in-use' }), 'waits for room for its copy on the disk of Heron');
  assert.equal(await says({ on: 'Heron', why: 'code-on-its-way' }), 'waits until its code has reached the queue');
  assert.equal(await says({ on: 'Heron', why: 'looks-for-card' }), 'waits until Heron has said what it can run');
  assert.equal(await says({ on: 'Heron', why: 'group-waits' }), 'waits for Heron, which shares its processor with one that is not on');
  assert.equal(await says(full('Anvil'), { why: 'after-other-work' }), 'waits for another job', 'a landing behind another one');
  assert.equal(await says({ on: 'Heron', why: 'system' }, { why: 'no-free-cores', not_rented: null }), 'waits for its turn', 'nothing is rented');
});
