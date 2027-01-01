// A job of Alice's that is typed on Heron and runs on Anvil, and what the two say of themselves. Everything in it is invented.
import { NOTHING_KNOWN, type Tell } from '../../src/line/offers.ts';
import { isAddress, isCommandWord, isCommitNumber, isFileName, isFolderName, isMark, isName, isSum, isVariable, isWholePath } from '../../src/shared/domain/texts.ts';
import type { HandIn, Look, Over, State } from '../../src/talk/offers.ts';
import { given } from './one-job.ts';

export const name = (text: string) => given(isName, text);
export const mark = (text: string) => given(isMark, text);
export const commit = (digit: string) => given(isCommitNumber, digit.repeat(40));
const file = (text: string) => given(isFileName, text);
export const [HERON, ANVIL, KETTLE] = [name('Heron'), name('Anvil'), name('Kettle')];
export const [JOB, RUN, SECOND_RUN] = [mark('j7h2k4m9'), mark('r1p5s8w3'), mark('r2q6t9x4')];

const AWAY = { computers: [HERON, ANVIL], rented: false } as const;
export const HANDED: HandIn = {
  mark: JOB,
  typed: { resource: 'cpu', folder: given(isWholePath, '/home/alice/tidebook'), whole: given(isCommandWord, 'npm test --config=quick.json'), title: name('Tides page'), what: null, landing: false, short: false, alone: false, again: false, now: false, pair: null, no_job: false, agent: mark('a93nt'), session: name('3b9e5c14-7a02') },
  found: {
    project: name('brook/tidebook'), repository: given(isAddress, 'example.com/brook/tidebook'), in_repository: true, area: name('Own work'), of_client: false, may_go: AWAY, seen_outside: 'nothing', runs: 'copy', system: 'any',
    needs: { programs: [{ name: name('node'), least: name('24') }], arm: false, memory: false, docker: false }, limits: { minutes: 20, quiet_minutes: null },
    kind: { command: given(isCommandWord, 'npm test'), name: name('tests') }, remember: true, gap: null, rent: 'default', same: mark('s4m3'), copy: mark('c07be1d4'),
    job: {
      prepare: { text: given(isCommandWord, 'npm ci'), again_for: [file('package-lock.json')] }, keep: [file('node_modules')],
      command: [given(isCommandWord, 'npm'), given(isCommandWord, 'test'), { before: given(isCommandWord, '--config='), brought: file('0/quick.json') }],
      folder: given(isFolderName, ''), variables: [given(isVariable, 'CI=1')], docker: false, bring: [file('report/*')],
    },
  },
  picture: {
    mark: mark('p1c7'), store: mark('51be09aa'), work: commit('3'), head: commit('e'), brought: commit('b'), branches: [{ name: given(isFolderName, 'main'), commit: commit('9') }],
    packages: given(isSum, 'a'.repeat(64)), commit: commit('e'), branch: given(isFolderName, 'main'), changed: 2, at: 1_000, tree: commit('5'),
    along: [{ name: file('0/quick.json'), number: commit('7') }], may_go: AWAY, exactly: mark('e8a6'),
  },
};
/** The same from a folder whose code may not leave. */
export const AT_HOME: HandIn = { ...HANDED, mark: mark('h0m3'), found: { ...HANDED.found, may_go: 'home' }, picture: HANDED.picture && { ...HANDED.picture, may_go: 'home' } };

export const LOOK: Look = {
  facts: { ...NOTHING_KNOWN, cores: 8, processors: 12, memory_mb: 32_000, memory_free_mb: 20_000, disk_free_mb: 90_000, programs: [{ name: name('node'), version: name('24.1') }] },
  there: [], open: [], highest: 0, knows: [], changes: null, had: null, meanwhile: [], ended: [],
};
/** The answer of a queue that has nothing to say. */
export const NOTHING = { tells: [], beside: [], changes: null, highest: null, nobody_after: null };
const NUMBER = name('412');
export const START: Tell = { tell: 'start', to: ANVIL, mark: JOB, run: RUN, number: NUMBER, cores: 4, told: 4, alone: false, gpu: false, minutes: 20, quiet_minutes: 5, given_at: 2_000 };

export const WAITS: State = {
  what: 'waits', number: NUMBER, place: 1, after: null, lone: false, system: 'any', usual_seconds: 360, minutes: 20,
  reasons: [{ on: ANVIL, why: 'cores', free: 2, needs: 4, holds: [{ number: name('410'), project: null, cores: 6, runs_seconds: 780, usual_seconds: null }], tuned: null }, { on: HERON, why: 'hot' }], renting: null, never_rented: null, stays: null,
};
export const GIVEN: State = { what: 'given', number: NUMBER, on: ANVIL };
export const BEGUN: State = { what: 'begun', number: NUMBER, on: ANVIL, run: RUN, again: false, folder: 'copy', code: null, fewer: null, smaller: null };
export const OVER: Over = {
  what: 'over', number: NUMBER, how: 'ran', on: ANVIL, exit: 0, elsewhere: true, minutes: 20, quiet_minutes: 5, by: null, result_of: null,
  files: { count: 1, folder: given(isWholePath, '/home/alice/.cache/lease/results/412') }, why: null, stays: null, reasons: [], missing: null, had_company: null, still_seconds: null, lacks: null,
};
