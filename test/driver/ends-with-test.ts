// Programs that a test starts and waits for. They have no limit of their own, because on a slow computer that would end a healthy one: the
// runner cuts the test when it takes too long for this computer, and then they end with it.
import { spawn, type ChildProcess } from 'node:child_process';
import type { Socket } from 'node:net';
import type { TestContext } from 'node:test';

export type Said = { readonly status: number | null; readonly stdout: string; readonly stderr: string };
type With = { readonly cwd?: string; readonly env: NodeJS.ProcessEnv; readonly input?: string; /** One more pipe, which stays open until all that has it is gone. */ readonly fourth?: boolean };

/** Has a program end with the test at the latest. */
export function endsWith<T extends ChildProcess>(t: TestContext, child: T): T {
  const gone = new Promise((resolve) => { child.once('close', resolve); child.once('error', resolve); });
  t.after(async () => { if (child.exitCode === null && child.signalCode === null && child.kill('SIGKILL')) await gone; });
  return child;
}
/** Starts a program, gives it this input, and waits until it has ended and nobody holds its pipes any more. */
export const ran = (t: TestContext, program: string, words: readonly string[], { cwd, env, input = '', fourth = false }: With): Promise<Said> => new Promise((resolve, reject) => {
  const child = endsWith(t, spawn(program, words, { ...cwd !== undefined && { cwd }, env, stdio: ['pipe', 'pipe', 'pipe', ...fourth ? ['pipe' as const] : []] }));
  let [stdout, stderr] = ['', ''];
  child.stdout?.setEncoding('utf8').on('data', (part: string) => { stdout += part; });
  child.stderr?.setEncoding('utf8').on('data', (part: string) => { stderr += part; });
  // Nobody hears that a pipe has ended which nobody reads.
  (child.stdio[3] as Socket | null | undefined)?.resume();
  child.once('error', reject);
  child.once('close', (status) => resolve({ status, stdout, stderr }));
  child.stdin?.on('error', () => { /* It has ended without reading, and says how. */ }).end(input);
});
