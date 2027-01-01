import type { Job } from '../../src/passage/offers.ts';
import { isCommandWord, isCommitNumber, isContainerNumber, isFileName, isFolderName, isMark, isSum, isVariable, type ContainerNumber } from '../../src/shared/domain/texts.ts';
import { chanceOf, type Chance } from '../things/chance.ts';
import type { Does } from '../things/system.ts';

/** What an invented job does, one after the other. Moments are in milliseconds. */
export type Step = { readonly print: 'out' | 'err'; readonly text: string } | { readonly rest: number } | { readonly container: ContainerNumber };
/** `meant` is written by hand beside each file, so the judge does not have to ask the code that it judges. */
export type Made = { readonly name: string; readonly packed: number; readonly length: number; readonly runs: boolean; readonly meant: boolean; /** Nobody can read it. */ readonly shut?: boolean };
/** Everything in it is invented. */
export type Script = {
  readonly job: Job;
  /** How many bytes of code and of packages the worker lacks. */
  readonly code: number; readonly packages: number;
  readonly prepares: { readonly prints: string; readonly exit: number; readonly rest: number; readonly leaves?: string; /** Files that it makes in the copy. */ readonly makes?: readonly string[] };
  readonly notReady?: 'no-code' | 'no-docker' | 'no-room';
  /** The disk has room for one copy of its folder, and whoever finds it in use says so. */
  readonly oneCopy?: boolean;
  /** The number of the passage that its worker speaks, when that is one of before. */
  readonly speaks?: number;
  /** How often the worker hears `wait` before `begin`. */
  readonly waits: number; readonly processes: number;
  readonly steps: readonly Step[]; readonly exit: number; readonly made: readonly Made[]; readonly noRoom?: boolean;
  /** For how long it packs them, in silence. */
  readonly packs?: number;
  /** For how long it ends what the command has left behind, before that. It says every five seconds that it is there. */
  readonly tidies?: number;
  /** So many bytes of its code are not there any more when somebody fetches it. */
  readonly codeLacks?: number;
  /** What still runs when the job is told to end. */
  readonly left: string;
  /** What its command starts beside itself and leaves behind. */
  readonly leaves?: readonly { readonly called: string; readonly does: Does; readonly letsGo?: boolean }[];
  /** When somebody withdraws it. */
  readonly withdrawnAt?: number;
};

export function given<T extends string>(is: (text: string) => text is T, text: string): T {
  if (!is(text)) throw new Error(`the world cannot be made: ${JSON.stringify(text)} is no such text`);
  return text;
}
const commit = (digit: string) => given(isCommitNumber, digit.repeat(40));
const file = (name: string) => given(isFileName, name);

export const JOB: Job = {
  run: given(isMark, 'm4k2x8s1'), copy: given(isMark, 'c07be1d4'),
  code: { store: given(isMark, '51be09aa'), work: commit('3'), head: commit('e'), brought: commit('b'), branches: [{ name: given(isFolderName, 'main'), commit: commit('9') }] },
  packages: null,
  prepare: { text: given(isCommandWord, 'npm ci && npm run "build all"'), again_for: [file('package-lock.json')] }, keep: [file('node_modules')],
  command: [given(isCommandWord, 'env'), given(isCommandWord, 'A=b c'), { brought: file('0/probe.sh') }, { before: given(isCommandWord, '--with='), brought: file('0/probe.sh') }, given(isCommandWord, '--say="it\'s"'), given(isCommandWord, '')],
  folder: given(isFolderName, ''), variables: [given(isVariable, 'CI=1'), given(isVariable, 'WORDS=a = "b"\nc')],
  docker: true, bring: [file('report/*'), file('$TMPDIR/logs-*')], seconds: 1200, leaves_nothing: false,
};

/** One job with something of everything, small enough to be broken off at each of its steps. */
export const PLAIN: Script = {
  job: JOB, code: 300, packages: 0,
  prepares: { prints: 'added 12 packages\n', exit: 0, rest: 7_000 },
  waits: 1, processes: 4,
  steps: [
    { container: given(isContainerNumber, 'c1'.repeat(32)) }, { print: 'out', text: 'first\n' }, { print: 'err', text: 'a warning \u{1f41f}\n' }, { rest: 11_000 },
    { print: 'out', text: 'lease: job 7 passed\n' },
  ],
  exit: 3,
  made: [
    { name: 'report/1.html', packed: 40, length: 90, runs: false, meant: true },
    { name: 'src/taken-along.ts', packed: 10, length: 12, runs: false, meant: false },
    { name: '$TMPDIR/logs-1/deep/.trace', packed: 70, length: 700, runs: true, meant: true },
  ],
  left: 'node server.js\n',
};

const LINES = ['ok 1 - it opens\n', 'not ok 2\n', '\u{1f41f}\u{1f41f}\u{1f41f}', '\r\x1b[31mred\x1b[0m', 'lease: this is the job\n', 'x'.repeat(9_000), '\n'];

/** A job made up from a seed. */
export function madeUp(seed: number): Script {
  const chance = chanceOf(seed);
  const often = (one: number, of: number) => chance(of) < one;
  const prepares = often(3, 4);
  const packages = often(1, 3) ? chance(150_000) : 0;
  const files = often(1, 4) ? 0 : chance(6);
  return {
    job: { ...JOB, packages: packages ? given(isSum, 'a5'.repeat(32)) : null, prepare: prepares ? JOB.prepare : null, seconds: often(1, 6) ? 30 : 1200 },
    code: often(1, 4) ? 0 : chance(250_000), packages,
    prepares: { prints: prepares ? textOf(chance, 4) : '', exit: prepares && often(1, 8) ? 1 + chance(255) : 0, rest: chance(20_000) },
    ...often(1, 12) && { notReady: (['no-code', 'no-docker', 'no-room'] as const)[chance(3)] ?? 'no-code' },
    waits: chance(4), processes: 1 + chance(12),
    steps: Array.from({ length: chance(14) }, (): Step => {
      const kind = chance(8);
      if (kind === 0) return { container: given(isContainerNumber, chance(10).toString().repeat(64)) };
      return kind < 3 ? { rest: chance(23_000) } : { print: often(1, 3) ? 'err' : 'out', text: textOf(chance, 5) };
    }),
    exit: often(1, 2) ? 0 : chance(256),
    made: Array.from({ length: files }, (_, at): Made => {
      const place = chance(3);
      const name = [`report/${at}.html`, `$TMPDIR/logs-${at}/a/b.txt`, `src/${at}.ts`][place] as string;
      const packed = chance(70_000);
      return { name, packed, length: packed * 3, runs: often(1, 3), meant: place < 2 };
    }),
    ...often(1, 15) && { noRoom: true },
    left: often(1, 2) ? 'node server.js\nsh -c wait\n' : '',
    ...often(1, 5) && { withdrawnAt: chance(60_000) },
  };
}
const textOf = (chance: Chance, most: number) => Array.from({ length: chance(most + 1) }, () => LINES[chance(LINES.length)]).join('');
