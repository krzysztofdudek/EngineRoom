// Real connections for a contract, each with both ends, through a door in a folder of its own.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { connect, createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestContext } from 'node:test';
import { endOf, throughDoor } from '../../src/passage/adapters/end/wire.ts';
import type { End } from '../../src/passage/ports/end.ts';

/** Opens a door, knocks, and gives what each of the two then holds. */
async function opened(t: TestContext): Promise<{ readonly knocked: End; readonly came: Socket }> {
  const folder = await mkdtemp(join(tmpdir(), 'end-'));
  const came = Promise.withResolvers<Socket>();
  const door = createServer({ pauseOnConnect: true }, came.resolve);
  await new Promise<void>((resolve) => { door.listen(join(folder, 'door'), resolve); });
  const knocked = await throughDoor(join(folder, 'door'));
  if (knocked === 'could not ask') throw new Error('nobody opened');
  const socket = await came.promise;
  t.after(async () => { knocked.close(); socket.destroy(); door.close(); await rm(folder, { recursive: true }); });
  return { knocked, came: socket };
}

/** A folder with one in it for a run, as a worker makes it. */
export async function folderOf(t: TestContext, run: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'runs-'));
  await mkdir(join(folder, run));
  t.after(() => rm(folder, { recursive: true }));
  return folder;
}

export async function bothEnds(t: TestContext): Promise<readonly [End, End]> {
  const { knocked, came } = await opened(t);
  return [knocked, endOf(came)];
}

/** An end whose other side says something, and is gone before it has read what was written to it. */
export async function leftUnread(t: TestContext, says: Uint8Array): Promise<End> {
  const folder = await mkdtemp(join(tmpdir(), 'end-'));
  const came = Promise.withResolvers<Socket>();
  const door = createServer({ pauseOnConnect: true }, came.resolve);
  await new Promise<void>((resolve) => { door.listen(join(folder, 'door'), resolve); });
  const dies = connect(join(folder, 'door'));
  dies.pause();
  const socket = await came.promise;
  const end = endOf(socket);
  t.after(async () => { end.close(); dies.destroy(); door.close(); await rm(folder, { recursive: true }); });
  await end.write(new TextEncoder().encode('nobody reads this'));
  await new Promise<void>((resolve) => { dies.once('close', () => resolve()); dies.write(says, () => dies.destroy()); });
  return end;
}

/** Starts a program whose own input is one end, as the system does with a worker, and gives the other end. */
export async function startedOn(t: TestContext, program: string): Promise<{ readonly end: End; readonly ended: Promise<number | null> }> {
  const { knocked, came } = await opened(t);
  const child = spawn(process.execPath, [fileURLToPath(new URL(program, import.meta.url))], { stdio: [came, 'ignore', 'inherit'] });
  const ended = new Promise<number | null>((resolve) => { child.once('close', resolve); });
  child.once('spawn', () => came.destroy());
  t.after(async () => { child.kill('SIGKILL'); await ended; });
  return { end: knocked, ended };
}
