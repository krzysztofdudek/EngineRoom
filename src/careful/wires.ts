import { lookup } from 'node:dns/promises';
import { connect, createServer, Socket } from 'node:net';
import { connect as connectKeyed, createServer as createKeyed } from 'node:tls';

/** An open connection through a file of this computer. Never a port, because any program may knock at one. */
export type Wire = Socket;

/** The connection that this program was started with, under its number. The system opens it, so it is there from the start. */
export const wireOn = (number: number): Wire => new Socket({ fd: number, readable: true, writable: true });

/** Hangs a door that only this account can open, in a folder that is closed to others, and hands over whoever comes. Nothing when it could not be hung. With `halves` a wire on which one side has said all still brings the words of the other. */
export const doorAt = (path: string, comes: (wire: Wire) => void, halves = false): Promise<(() => void) | undefined> => new Promise((resolve) => {
  const door = createServer({ pauseOnConnect: true, allowHalfOpen: halves }, comes);
  door.once('error', () => resolve(undefined));
  door.listen({ path }, () => resolve(() => { door.close(); }));
});

/** Knocks at a door. Nothing when nobody opens, whatever the reason. */
export const wireTo = (path: string, halves = false): Promise<Wire | undefined> => new Promise((resolve) => {
  const wire = connect({ path, allowHalfOpen: halves });
  const shut = () => resolve(undefined);
  wire.once('error', shut);
  wire.once('connect', () => { wire.off('error', shut); resolve(wire); });
});

type Written = (error?: Error | null) => void;
/**
 * Node ends a connection at the first write that fails, and then nobody can read any more what the other side had said before it
 * closed. Here such a write waits until all of that is read, and only then fails.
 */
class ReadToItsEnd extends Socket {
  #later(done: Written): Written {
    return (error) => { if (error && !this.readableEnded && !this.destroyed) this.once('end', () => { done(error); }); else done(error); };
  }
  override _write(piece: unknown, encoding: BufferEncoding, done: Written) { super._write(piece, encoding, this.#later(done)); }
  override _writev(pieces: { chunk: unknown; encoding: BufferEncoding }[], done: Written) { super._writev?.(pieces, this.#later(done)); }
}
/** Knocks at the door of somebody who may answer and close before they have heard all. Their answer can be read to its end, also when a write has failed. */
export const wireToAsk = (path: string): Promise<Wire | undefined> => new Promise((resolve) => {
  const wire = new ReadToItsEnd({ allowHalfOpen: true });
  const nobody = () => resolve(undefined);
  wire.once('error', nobody).connect({ path }, () => { wire.off('error', nobody); resolve(wire); });
});

/** Both ends of a new connection, through a door at this path that is gone again before anybody else could knock. Nothing when it could not be hung. */
export async function pairAt(path: string): Promise<readonly [Wire, Wire] | undefined> {
  const came = Promise.withResolvers<Wire>();
  const shuts = await doorAt(path, came.resolve);
  if (!shuts) return undefined;
  const mine = await wireTo(path);
  const pair = mine && [mine, await came.promise] as const;
  shuts();
  return pair;
}
/** The same, and says why nobody opens: `nobody` when there is no door, or one that somebody left behind. */
export const knockOn = (path: string): Promise<Wire | 'nobody' | 'could not ask'> => new Promise((resolve) => {
  const wire = connect({ path });
  const shut = (error: NodeJS.ErrnoException) => resolve(['ENOENT', 'ECONNREFUSED'].includes(error.code ?? '') ? 'nobody' : 'could not ask');
  wire.once('error', shut);
  wire.once('connect', () => { wire.off('error', shut); resolve(wire); });
});

// Ports, from computer to computer. Each address is looked at before a byte goes there or is read from it.

/** Every few seconds the system asks a silent connection whether the other computer is still there. */
const ASKS_AFTER = 10_000;
/** An address of a host that may be used. What is looked at is a number, so the name cannot lead elsewhere afterwards. */
async function addressOf(host: string, may: (address: string) => boolean): Promise<string | undefined> {
  // A name that nobody knows, and a system that cannot say, are both no way to it.
  const all = await lookup(host, { all: true }).catch(() => /* no address */ []);
  const found = all.map(({ address }) => address).filter(may);
  // A computer may know itself under its own name at an address that no other one reaches.
  return found.find((address) => !/^(127\.|::1$)/.test(address)) ?? found[0];
}
/** Of the third version alone, because there the queue says nothing before the key is proven. Both ciphers can go with a key that both ends know before. */
const KEYED = { minVersion: 'TLSv1.3', ciphers: 'TLS_AES_128_GCM_SHA256:TLS_CHACHA20_POLY1305_SHA256' } as const;
export type Across = { readonly host: string; readonly port: number; /** Whether an address may be used. */ readonly may: (address: string) => boolean; /** So many milliseconds each side has to prove its key. */ readonly proves: number };
/** Opens a connection to another computer, on which both have proven the same key. Nothing when there is no address that may be used, or nobody opens. `refused`: somebody does, and has another key for that name, or none. */
export async function wireAcross({ host, port, may, proves, name, key }: Across & { readonly name: string; readonly key: Uint8Array }): Promise<Wire | 'refused' | undefined> {
  const address = await addressOf(host, may);
  return address === undefined ? undefined : new Promise((resolve) => {
    const socket = connect({ host: address, port, noDelay: true, keepAlive: true, keepAliveInitialDelay: ASKS_AFTER });
    // No certificate proves anything here, whoever has signed it.
    const wire = connectKeyed({ ...KEYED, socket, ca: [], checkServerIdentity: () => new Error('certificate'), pskCallback: () => ({ psk: key, identity: name }) });
    const shut = () => { wire.destroy(); socket.destroy(); resolve(undefined); };
    socket.setTimeout(proves, shut);
    // What comes after the first answer changes nothing.
    wire.on('error', (error: NodeJS.ErrnoException) => { if (error.code === 'ERR_SSL_TLSV1_ALERT_DECRYPT_ERROR') resolve('refused'); shut(); });
    wire.once('close', shut);
    wire.once('secureConnect', () => {
      // So Node calls a connection that was opened with a key.
      if (!wire.isSessionReused()) { shut(); return; }
      socket.setTimeout(0);
      wire.removeAllListeners('error');
      wire.off('close', shut);
      resolve(wire);
    });
  });
}
/**
 * Hangs a door at a port of one address of this computer. It hands over whoever has proven the key of a name, with that name.
 * Whoever comes from an address that may not, without a key or with a wrong one, is closed. `nobodys` is a key that nobody
 * has, for a name that has none. A `port` of 0 is any that is free.
 */
export async function doorAcross({ host, port, may, proves, keyOf, nobodys }: Across & { readonly keyOf: (name: string) => Uint8Array | undefined; readonly nobodys: Uint8Array }, comes: (wire: Wire, name: string) => void): Promise<{ readonly address: string; readonly port: number; close(): void } | undefined> {
  const address = await addressOf(host, may);
  const names = new WeakMap<Wire, string>();
  const inside = createKeyed({
    ...KEYED, handshakeTimeout: proves,
    pskCallback(wire, name) { const key = keyOf(name); if (key) names.set(wire, name); else names.delete(wire); return key ?? nobodys; },
  }, (wire) => {
    // A connection can also be opened with what an earlier one left behind, and then nobody has asked for the key.
    const name = names.get(wire);
    if (name === undefined) wire.destroy(); else comes(wire, name);
  });
  inside.on('tlsClientError', (_, wire) => { wire.destroy(); });
  return address === undefined ? undefined : new Promise((resolve) => {
    const door = createServer({ noDelay: true, keepAlive: true, keepAliveInitialDelay: ASKS_AFTER }, (socket) => {
      if (may(socket.remoteAddress ?? '')) inside.emit('connection', socket); else socket.destroy();
    });
    door.once('error', () => resolve(undefined));
    door.listen({ host: address, port }, () => { const at = door.address(); resolve({ address, port: typeof at === 'object' && at ? at.port : port, close: () => { door.close(); } }); });
  });
}

/** So many bytes of an answer are taken. */
const ANSWER_MOST = 1_048_576;
/**
 * What another program of this computer answers at its port, for one path and without anything about whoever asks. Nothing when it is not
 * there, says anything but yes, or is not done in time. It never leaves this computer. An answer of the first version has no pieces.
 */
export const askedHere = (port: number, path: string, within: number): Promise<string | undefined> => new Promise((resolve) => {
  const wire = connect({ host: '127.0.0.1', port });
  const parts: Buffer[] = [];
  let size = 0;
  const none = () => { wire.destroy(); resolve(undefined); };
  const late = AbortSignal.timeout(within);
  late.addEventListener('abort', none, { once: true });
  wire.once('error', none);
  wire.once('connect', () => { wire.write(`GET ${path} HTTP/1.0\r\nHost: 127.0.0.1:${port}\r\nAccept: application/json\r\nConnection: close\r\n\r\n`); });
  wire.on('data', (part: Buffer) => { size += part.length; if (size > ANSWER_MOST) none(); else parts.push(part); });
  wire.once('end', () => {
    late.removeEventListener('abort', none);
    const [head = '', ...body] = Buffer.concat(parts).toString('utf8').split('\r\n\r\n');
    wire.destroy();
    resolve(/^HTTP\/1\.[01] 200 /.test(head) && !/^transfer-encoding:/im.test(head) ? body.join('\r\n\r\n') : undefined);
  });
});
