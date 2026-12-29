import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedRuns } from '../../../sim/ports/words/runs.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isMark, isWholePath } from '../../../src/shared/domain/texts.ts';
import type { Runs } from '../../../src/words/offers.ts';
import { runsInPlace } from '../../../src/words/adapters/runs/node.ts';
import { NOT_REAL } from '../../driver/real.ts';

const FOLDER = given(isWholePath, '/tmp');
const PRINTS = ['sh', '-c', 'printf "one\\n"; printf "two\\n" >&2; exit 3'];
const TELLS = ['sh', '-c', 'printf %s "${LEASE_RUN-none} ${HOME:+and its home}"'];
const RUN = given(isMark, 'r1p5s8w3');
/** It says that it is there, so that nobody has to guess when it can be cut. */
const STAYS = ['sh', '-c', 'trap "exit 143" TERM; echo ready; while :; do :; done'];

const LONG = 'x'.repeat(3_000_000);

function contract(side: string, runs: Runs, skip: string | false) {
  test(`${side} runs: a command gives its output and its exit code`, { skip }, async () => {
    const said = { out: '', err: '' };
    const { ended } = runs.start(PRINTS, FOLDER, null, async (from, bytes) => { said[from] += new TextDecoder().decode(bytes); });
    assert.equal(await ended, 3);
    assert.deepEqual(said, { out: 'one\n', err: 'two\n' });
  });
  test(`${side} runs: a command hears of its run beside all that it would have`, { skip }, async () => {
    let said = '';
    await runs.start(TELLS, FOLDER, RUN, async (_from, bytes) => { said += new TextDecoder().decode(bytes); }).ended;
    assert.equal(said, `${RUN} and its home`);
  });
  test(`${side} runs: a command that is not there is not found`, { skip }, async () => {
    assert.equal(await runs.start(['eslnt'], FOLDER, null, async () => {}).ended, 'not found');
  });
  test(`${side} runs: a command that is longer than any system takes is not started`, { skip }, async () => {
    assert.equal(await runs.start(['echo', LONG], FOLDER, null, async () => {}).ended, 'could not ask');
  });
  test(`${side} runs: a command that is cut hears of it`, { skip }, async () => {
    const running = runs.start(STAYS, FOLDER, null, async () => { running.cut('SIGTERM'); });
    assert.equal(await running.ended, 143);
  });
}
contract('simulated', inventedRuns(([, , script], run) => script === TELLS[2] ? { prints: [['out', `${run} and its home`]] } : script === PRINTS[2] ? { prints: [['out', 'one\n'], ['err', 'two\n']], exit: 3 } : script === STAYS[2] ? { prints: [['out', 'ready\n']], whenCut: 143 } : undefined), false);
contract('real', runsInPlace, NOT_REAL);
