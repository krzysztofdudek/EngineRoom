// The `docker` of this computer, typed as a person types it, at the socket of a test.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

/** An image with nothing in it runs the programs of this computer. */
export const PROGRAMS = ['/usr', '/bin', '/lib', '/lib64'].filter((one) => existsSync(one)).map((one) => `${one}:${one}:ro`);
export const BARE = ['--network', 'none', '--stop-signal', 'SIGKILL', ...PROGRAMS.flatMap((one) => ['-v', one])];
export const SMALL = 'engine-room:small';

export function dockerAt(socket: string, cwd: string, home: string) {
  const starts = (words: readonly string[]) => {
    const child = spawn('docker', words, { cwd, env: { PATH: process.env.PATH, HOME: home, DOCKER_HOST: `unix://${socket}` }, stdio: ['ignore', 'pipe', 'pipe'] });
    let [out, bad] = ['', ''];
    child.stdout.on('data', (part: Buffer) => { out += part; });
    child.stderr.on('data', (part: Buffer) => { bad += part; });
    const ended = new Promise<{ readonly code: number | null; readonly out: string; readonly bad: string }>((resolve) => { child.once('close', (code) => resolve({ code, out, bad })); });
    return { ended, /** When it has printed something. */ says: new Promise<void>((resolve) => { child.stdout.once('data', () => resolve()); }), kill: () => { child.kill('SIGKILL'); return ended; } };
  };
  return {
    starts,
    async good(...words: readonly string[]): Promise<string> { const { code, out, bad } = await starts(words).ended; assert.equal(code, 0, `docker ${words.join(' ')}: ${bad}`); return out; },
  };
}
