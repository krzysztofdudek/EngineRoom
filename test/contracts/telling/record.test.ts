import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedRecord } from '../../../sim/ports/telling/record.ts';
import { recordIn } from '../../../src/telling/adapters/record/files.ts';
import { inOrder } from '../../../src/telling/domain/stands.ts';
import type { Changed } from '../../../src/telling/domain/changed.ts';
import type { Record } from '../../../src/telling/ports/record.ts';
import type { Braking, Lacking, Resorted, Said } from '../../../src/line/offers.ts';
import { brakeForm, type BrakeForm } from '../../../src/telling/forms/brake.ts';
import { lastResortForm, type LastResortForm } from '../../../src/telling/forms/last-resort.ts';
import { changedForm, saidForm, type ChangedForm, type SaidForm } from '../../../src/telling/forms/said.ts';
import { memoryForm, type FreeForm, type MemoryForm } from '../../../src/telling/forms/memory.ts';
import { at, name } from '../../driver/alice.ts';
import { AT_HOME, ended } from '../../driver/ended.ts';

/** `tears` leaves only a part of the last line. */
type Open = { readonly record: Record; tears(): Promise<void>; /** What a program finds that reads what the brake would do. */ brakes(): Promise<readonly (BrakeForm | MemoryForm | FreeForm | LastResortForm | SaidForm | ChangedForm)[]> };

function contract(side: string, open: (t: TestContext) => Promise<Open>) {
  const jobs = async (record: Record, since = 0) => (await record.since(since)).map(({ job }) => job).sort();
  test(`${side} telling/record: gives back what it kept, whole`, async (t) => {
    const { record } = await open(t);
    assert.deepEqual(await record.since(0), []);
    for (const one of [ended(412, '10:04:31'), AT_HOME]) assert.equal(await record.add(one), 'kept');
    assert.deepEqual((await record.since(0)).toSorted((a, b) => inOrder(a.job, b.job)), [ended(412, '10:04:31'), AT_HOME]);
  });
  test(`${side} telling/record: a job that comes twice counts once, as it came last`, async (t) => {
    const { record } = await open(t);
    for (const exit of [1, 0]) await record.add(ended(412, '10:04:31', { exit }));
    assert.deepEqual((await record.since(0)).map(({ known }) => known?.exit), [0]);
  });
  test(`${side} telling/record: gives those since a moment, that one included`, async (t) => {
    const { record } = await open(t);
    for (const one of [ended(1, '10:04:31'), ended(2, '10:04:32'), ended(3, '10:04:33')]) await record.add(one);
    assert.deepEqual(await jobs(record, at('10:04:32')), [2, 3]);
  });
  test(`${side} telling/record: a torn line is no line, and the next one does not run into it`, async (t) => {
    const { record, tears } = await open(t);
    for (const one of [ended(1, '10:04:31'), ended(2, '10:04:32')]) await record.add(one);
    await tears();
    assert.deepEqual(await jobs(record), [1]);
    await record.add(ended(3, '10:04:33'));
    assert.deepEqual(await jobs(record), [1, 3]);
  });
  test(`${side} telling/record: forgets whole days, and never the day of the moment`, async (t) => {
    const { record } = await open(t);
    const old = { ...ended(1, '10:00:00'), endedAt: at('10:00:00') - 86_400_000 };
    for (const one of [old, ended(2, '00:00:00')]) await record.add(one);
    await record.forget(at('23:59:00'));
    assert.deepEqual(await jobs(record), [2]);
  });
  test(`${side} telling/record: what the brake would do lies beside the jobs, stays as long, and is no job`, async (t) => {
    const { record, brakes } = await open(t);
    const change: Braking = { what: 'brake', group: name('Desk'), at: at('10:00:00'), load: 41, processors: 10, given: 6, jobs: 3.2, others: 6.6, waiting: 4 };
    const old = { ...change, at: change.at - 86_400_000 };
    for (const one of [old, change]) assert.equal(await record.brake(one), 'kept');
    await record.add(ended(1, '10:04:31'));
    assert.deepEqual([await jobs(record), await brakes()], [[1], [brakeForm(old), brakeForm(change)]]);
    await record.forget(at('23:59:00'));
    assert.deepEqual([await jobs(record), await brakes()], [[1], [brakeForm(change)]]);
    const lacks: Lacking = { does: 'lowest-of-hour', group: name('Desk'), at: at('10:20:00'), lowest_mb: 3_120 };
    assert.equal(await record.memory(lacks), 'kept');
    assert.deepEqual([await jobs(record), await brakes()], [[1], [brakeForm(change), memoryForm(lacks)]], 'that for memory in the same place');
    const resort: Resorted = { group: name('Desk'), at: at('10:30:00'), memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 };
    assert.equal(await record.lastResort(resort), 'kept');
    assert.deepEqual([await jobs(record), await brakes()], [[1], [brakeForm(change), memoryForm(lacks), lastResortForm(resort)]], 'and a last resort');
    const word: Said = { what: 'pause', of: null, from: 'works', to: 'paused', by: 'person', at: at('10:40:00'), until: null };
    assert.equal(await record.said(word), 'kept');
    assert.deepEqual((await brakes()).at(-1), saidForm(word), 'and a word that somebody has said by hand');
    const setting: Changed = { name: name('computers.Anvil.cores'), from: null, to: 6, at: at('10:50:00'), until: null, word: { by: null, on: null, from: null } };
    assert.equal(await record.changed(setting), 'kept');
    assert.deepEqual((await brakes()).at(-1), changedForm(setting), 'and a setting that has another value');
    await record.forget(at('23:59:00') + 86_400_000);
    assert.deepEqual(await brakes(), []);
  });
}
contract('simulated', async () => { const record = inventedRecord(); return { record, async tears() { record.tears(); }, brakes: async () => [...record.brakes.map(brakeForm), ...record.lacks.map(memoryForm), ...record.resorts.map(lastResortForm), ...record.words.map(saidForm), ...record.changes.map(changedForm)] }; });
contract('real', async (t) => {
  const place = await mkdtemp(join(tmpdir(), 'record-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  return {
    record: recordIn(join(place, 'record')),
    async tears() {
      const file = join(place, 'record', (await readdir(join(place, 'record'))).at(-1) ?? '');
      const { size } = await stat(file);
      await truncate(file, size - 40);
    },
    async brakes() {
      const files = (await readdir(join(place, 'record'))).filter((one) => one.endsWith('.brake.ndjson')).sort();
      return (await Promise.all(files.map((one) => readFile(join(place, 'record', one), 'utf8')))).flatMap((text) => text.trim().split('\n')).map((one) => JSON.parse(one) as BrakeForm | MemoryForm | FreeForm | LastResortForm | SaidForm | ChangedForm);
    },
  };
});
