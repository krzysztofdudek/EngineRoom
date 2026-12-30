import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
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

/** What a program says that is asked, and how it does it. The real side runs these scripts, and the simulated one answers as the table says. */
const ASKED = {
  says: ['echo "Tides page"; echo more; echo "not this" >&2', 'Tides page\nmore\n'],
  fails: ['echo "Tides page"; exit 3', 'could not ask'],
  silent: ['exit 0', ''],
  floods: ['while :; do echo "Tides page Tides page Tides page"; done', 'could not ask'],
  stays: ['trap "" TERM INT HUP; while :; do :; done', 'never'],
  leaves: ['while :; do :; done & echo "Tides page"', 'Tides page\n'],
  input: ['read -r line; echo "$line."; pwd', '.\n/\n'],
} as const;
const asked = (script: keyof typeof ASKED) => ['/bin/sh', '-c', ASKED[script][0]];
const ROOT = given(isWholePath, '/');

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
  test(`${side} runs: a program that is asked gives what it printed, without its errors, and only when it ended well`, { skip }, async () => {
    for (const one of ['says', 'silent', 'input', 'leaves'] as const) assert.deepEqual(await runs.asks(asked(one), ROOT).said, { text: ASKED[one][1] }, one);
    for (const one of ['fails', 'floods'] as const) assert.equal(await runs.asks(asked(one), ROOT).said, 'could not ask', one);
  });
  test(`${side} runs: a program that is not there, may not run or finds no folder could not be asked`, { skip }, async () => {
    for (const [program, folder] of [['/nowhere/who', ROOT], ['/etc/hosts', ROOT], ['/bin/pwd', given(isWholePath, '/nowhere')]] as const) assert.equal(await runs.asks([program], folder).said, 'could not ask', program);
  });
  test(`${side} runs: a program that does not listen is ended with what it has started, and so is asked no more`, { skip }, async () => {
    const asking = runs.asks(asked('stays'), ROOT);
    asking.end();
    assert.equal(await asking.said, 'could not ask');
    asking.end();
  });
}
contract('simulated', inventedRuns(([, , script], run) => script === TELLS[2] ? { prints: [['out', `${run} and its home`]] } : script === PRINTS[2] ? { prints: [['out', 'one\n'], ['err', 'two\n']], exit: 3 } : script === STAYS[2] ? { prints: [['out', 'ready\n']], whenCut: 143 } : undefined, ([, , script]) => Object.values(ASKED).find(([its]) => its === script)?.[1] ?? 'could not ask'), false);
contract('real', runsInPlace, NOT_REAL);

const MUCH = 300_000_000;
const LEAVES = 'tail -f /dev/null & echo $! >&2';
test('real runs: what a program leaves behind holds nobody up, and all that the program wrote arrives, also at a slow reader', { skip: NOT_REAL }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'runs-'));
  const left: number[] = [];
  t.after(async () => { for (const one of left) process.kill(one, 'SIGKILL'); await rm(root, { recursive: true, force: true }); });
  await cp('src', join(root, 'src'), { recursive: true });
  const careful = join(root, 'src/careful/programs.ts');
  const text = await readFile(careful, 'utf8');
  assert.ok(text.includes('QUIET_LOOKS] = [250, 8];'));
  await writeFile(careful, text.replace('QUIET_LOOKS] = [250, 8];', 'QUIET_LOOKS] = [1, 8];'));
  const { runsInPlace: hasty } = await import(pathToFileURL(join(root, 'src/words/adapters/runs/node.ts')).href) as { runsInPlace: Runs };
  async function runs(script: string, slow: (come: number) => Promise<void> = async () => {}) {
    let [come, said] = [0, ''];
    const code = await hasty.start(['/bin/sh', '-c', script], FOLDER, null, async (from, bytes) => {
      if (from === 'err') { said += new TextDecoder().decode(bytes); return; }
      come += bytes.length;
      await slow(come);
    }).ended;
    left.push(Number(said));
    return { code, come };
  }
  assert.deepEqual(await runs(`echo ready; ${LEAVES}; exit 3`), { code: 3, come: 6 });
  let held = 0;
  const much = await runs(`head -c ${MUCH} /dev/zero; ${LEAVES}`, async (come) => {
    // The rest lies in the pipe, so the program ends while nobody reads. Meanwhile others are let go of.
    if (come < MUCH - 60_000 || held > 0) return;
    held += 1;
    for (const _ of [1, 2, 3]) await runs(LEAVES);
  });
  assert.deepEqual([much, held], [{ code: 0, come: MUCH }, 1]);
  const apart = `const { pid } = require('node:child_process').spawn('tail', ['-f', '/dev/null'], { detached: true, stdio: ['ignore', 'inherit', 'ignore'] }); console.log(pid); process.exit()`;
  const said = await hasty.asks([process.execPath, '-e', apart], ROOT).said;
  assert.ok(typeof said !== 'string');
  left.push(Number(said.text));
  for (const one of left) assert.ok(process.kill(one, 0), 'it still lives');
});
