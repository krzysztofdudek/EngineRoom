// Whoever knocks at the port of the queue and should not come in, and whoever only looks like the queue.
import { connect, createServer, type Server, type Socket } from 'node:net';
import { connect as connectKeyed, type ConnectionOptions } from 'node:tls';

const HOST = '127.0.0.1';
const closed = (socket: Socket) => new Promise<void>((resolve) => { socket.on('error', () => { /* it closes too, and that is waited for */ }); socket.once('close', () => resolve()); });
const portOf = (server: Server) => new Promise<number>((resolve) => { server.listen(0, HOST, () => { const at = server.address(); resolve(typeof at === 'object' && at ? at.port : 0); }); });

/** Says this without a key and gives back all that is answered until the other side closes. With nothing to say it only waits. */
export async function plainly(port: number, says: Uint8Array | string): Promise<Buffer> {
  const heard: Buffer[] = [];
  const socket = connect({ host: HOST, port }, () => { if (says.length) socket.write(says); });
  socket.on('data', (piece: Buffer) => heard.push(piece));
  await closed(socket);
  return Buffer.concat(heard);
}
/** Goes away in the middle of the first word. */
export async function breaksOff(port: number): Promise<void> {
  const socket = connect({ host: HOST, port }, () => { socket.write(Uint8Array.from([22, 3, 1]), () => socket.resetAndDestroy()); });
  await closed(socket);
}
/** Lets one connection through to that port, and gives back what the queue has said on it when it is over. */
export async function overhears(port: number): Promise<{ readonly port: number; readonly back: Promise<Buffer> }> {
  const back = Promise.withResolvers<Buffer>();
  const server = createServer((near) => {
    server.close();
    const heard: Buffer[] = [];
    const far = connect({ host: HOST, port });
    far.on('data', (piece: Buffer) => heard.push(piece));
    near.pipe(far).pipe(near);
    void closed(near).then(() => far.destroy());
    void closed(far).then(() => back.resolve(Buffer.concat(heard)));
  });
  return { port: await portOf(server), back: back.promise };
}
/** Comes in once with the key, and then with nothing but what the queue has given it to come again. Says how the second time went. */
export async function comesAgain(port: number, name: string, key: Uint8Array): Promise<{ readonly heard: string; readonly had: boolean }> {
  const how: ConnectionOptions = { host: HOST, port, minVersion: 'TLSv1.3', ciphers: 'TLS_AES_128_GCM_SHA256', ca: [], checkServerIdentity: () => undefined };
  let session: Buffer | undefined;
  const first = connectKeyed({ ...how, pskCallback: () => ({ psk: key, identity: name }) }, () => first.write('again\n'));
  first.on('session', (one: Buffer) => { session = one; });
  first.resume();
  await closed(first);
  const second = connectKeyed({ ...how, ...session && { session } }, () => second.write('again\n'));
  let heard = '';
  second.on('data', (piece: Buffer) => { heard += piece.toString('latin1'); });
  await closed(second);
  return { heard, had: session !== undefined };
}
/** Stands where the queue should be and says this, or nothing at all. */
export async function standsIn(says: string): Promise<{ readonly port: number; close(): void }> {
  const all = new Set<Socket>();
  const server = createServer((socket) => { all.add(socket); void closed(socket); if (says) socket.write(says); });
  return { port: await portOf(server), close() { server.close(); for (const one of all) one.destroy(); } };
}
