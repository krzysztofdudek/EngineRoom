// Stands in the place of a Docker and writes down every word that reaches it, so a test can say what a door has let through.
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { connect, createServer, type Socket } from 'node:net';
import { join } from 'node:path';
import type { TestContext } from 'node:test';

export type Heard = { readonly first: string; readonly head: string; readonly body: string };
/** What it answers: words that it writes, or what it does with the wire itself. */
export type Answers = (heard: Heard, wire: Socket) => string | undefined;
export type StandIn = {
  readonly home: string; readonly socket: string;
  /** Every connection that has said something, in the order in which they did. */
  readonly heard: Heard[];
  /** Waits until so many have come. */
  hears(count: number): Promise<void>;
};
export const says = (status: number, json: unknown, ...lines: readonly string[]) => { const text = JSON.stringify(json); return [`HTTP/1.1 ${status} OK`, 'Content-Type: application/json', `Content-Length: ${Buffer.byteLength(text)}`, ...lines, '', text].join('\r\n'); };

/** A folder of the jobs, and beside it something that listens where Docker would. */
export async function standsIn(t: TestContext, answers: Answers): Promise<StandIn> {
  const home = await realpath(await mkdtemp('/tmp/jobs-'));
  await mkdir(join(home, 'runs', 'a1'), { recursive: true });
  const [heard, wires, waits]: [Heard[], Set<Socket>, (() => void)[]] = [[], new Set(), []];
  const door = createServer({ allowHalfOpen: true }, (wire) => {
    wires.add(wire);
    wire.on('error', () => {}).once('close', () => { wires.delete(wire); });
    let text = '';
    function reads(part: Buffer) {
      text += part.toString('latin1');
      const at = text.indexOf('\r\n\r\n');
      if (at < 0) return;
      const [head, body] = [text.slice(0, at), text.slice(at + 4)];
      const length = Number(/^content-length: (\d+)$/im.exec(head)?.[1] ?? 0);
      if (/^transfer-encoding: chunked$/im.test(head) ? !body.endsWith('0\r\n\r\n') : body.length < length) return;
      wire.off('data', reads);
      const one = { first: head.split('\r\n')[0] as string, head, body };
      heard.push(one);
      for (const wake of waits.splice(0)) wake();
      const said = answers(one, wire);
      if (said !== undefined) wire.end(said, 'latin1');
    }
    wire.on('data', reads);
  });
  const socket = join(home, 'docker.sock');
  await new Promise<void>((resolve) => { door.listen(socket, resolve); });
  t.after(async () => { door.close(); for (const wire of wires) wire.destroy(); await rm(home, { recursive: true, force: true }); });
  return { home, socket, heard, async hears(count) { while (heard.length < count) await new Promise<void>((resolve) => { waits.push(resolve); }); } };
}

export type Knock = {
  readonly wire: Socket;
  says(text: string | Buffer): Knock; ends(): Knock;
  /** Everything until the other side has said all. `cut` says that it broke off. */
  readonly all: Promise<string>;
  /** Waits until this has come. */
  hears(text: string): Promise<void>;
};
/** Somebody who talks to a door in raw words, right or wrong. */
export function knocks(path: string): Knock {
  const wire = connect({ path, allowHalfOpen: true });
  let [text, waits]: [string, (() => void)[]] = ['', []];
  const wake = () => { for (const one of waits.splice(0)) one(); };
  const all = Promise.withResolvers<string>();
  wire.on('data', (part: Buffer) => { text += part.toString('latin1'); wake(); });
  wire.once('end', () => all.resolve(text));
  wire.on('error', () => all.resolve(`${text}cut`));
  wire.once('close', () => { all.resolve(`${text}cut`); wake(); });
  const knock: Knock = {
    wire, all: all.promise,
    says(some) { wire.write(some); return knock; },
    ends() { wire.end(); return knock; },
    async hears(some) { while (!text.includes(some)) { if (wire.destroyed) throw new Error(`it only heard ${JSON.stringify(text)}`); await new Promise<void>((resolve) => { waits.push(resolve); }); } },
  };
  return knock;
}
