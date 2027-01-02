import assert from 'node:assert/strict';

/** All that the command says of a job that came home whole and was not held up. */
const GOOD: readonly RegExp[] = [
  /^job \S+ (is handed in|waits|runs, on|runs in your folder|runs on (\S+|this computer) on \d+ of its|runs on \S+ \((Linux|macOS)\), on|failed|ran on)\b/, /, so it runs on a copy of your code; only its output comes back/, /^the files it brought back are in /, /^this red result comes from /,
];
/** What it may say besides when a test has ended one of the programs on the way. */
export const HELD_UP: readonly RegExp[] = [/^the queue does not answer/, /^the queue answers again$/];
/** What it says after a minute on a computer that is slow just then. Where a test has its clock run faster, that minute is over in seconds. */
export const SLOW: readonly RegExp[] = [/^the job is not handed in yet after \d+ minutes?: this computer /];

/** An exit of 0 says nothing of files that stayed away, and nobody reads the rest of a green run. So of a job that ran every other sentence is a fault. */
export function onlyGood(said: string, may: readonly RegExp[] = []): void {
  const all = said.split('\n').flatMap((line) => line.startsWith('lease: ') ? [line.slice('lease: '.length)] : []);
  if (!all.some((line) => /^job \S+ (ran on|failed) /.test(line))) return;
  assert.deepEqual(all.filter((line) => ![...GOOD, ...may].some((good) => good.test(line))), [], 'a job that ran says what no good one does');
}
