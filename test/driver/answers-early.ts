// A Docker in a thread of its own that answers as soon as somebody knocks with a head, and closes without having read more. It can hold
// the test still after a write until it has closed, so that the next write fails for certain while the answer lies there unread.
import { mkdtemp, rm } from 'node:fs/promises';
import { Socket } from 'node:net';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { Worker } from 'node:worker_threads';

const LIMIT = 10_000;
const DOCKER = `
const { workerData: { path, closed, answer } } = require('node:worker_threads');
const said = 'HTTP/1.1 200 OK\\r\\nContent-Type: application/json\\r\\nContent-Length: ' + answer.length + '\\r\\n\\r\\n' + answer;
require('node:net').createServer((wire) => {
  wire.on('error', () => {});
  wire.once('data', () => { wire.pause(); wire.write(said, () => { wire.destroy(); }); });
  wire.once('close', () => { Atomics.add(closed, 0, 1); Atomics.notify(closed, 0); });
}).listen(path, () => { require('node:worker_threads').parentPort.postMessage('listens'); });
`;
export type Early = { readonly socket: string; readonly home: string; /** From now on a write that begins with the head of a question returns only once that connection is closed. */ holds(): void };
export async function answersEarly(t: TestContext, answer: string): Promise<Early> {
  const home = await mkdtemp('/tmp/early-');
  const [socket, closed] = [join(home, 'docker.sock'), new Int32Array(new SharedArrayBuffer(4))];
  const docker = new Worker(DOCKER, { eval: true, workerData: { path: socket, closed, answer } });
  t.after(async () => { await docker.terminate(); await rm(home, { recursive: true, force: true }); });
  await new Promise((resolve, reject) => { docker.once('message', resolve).once('error', reject); });
  let isHeld = false;
  const write = Socket.prototype.write;
  t.mock.method(Socket.prototype, 'write', function writes(this: Socket, ...some: Parameters<typeof write>) {
    const before = Atomics.load(closed, 0);
    const how = write.apply(this, some);
    // So the door and the engine write it, and nobody else here.
    if (isHeld && /^POST \S+ HTTP\/1\.1\r\nhost: docker\r\n/.test(String(some[0])) && Atomics.wait(closed, 0, before, LIMIT) === 'timed-out') throw new Error('it did not close');
    return how;
  });
  return { socket, home, holds() { isHeld = true; } };
}
