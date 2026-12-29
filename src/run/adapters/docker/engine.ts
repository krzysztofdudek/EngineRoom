// Asks a Docker through its socket, each question on a wire of its own that Docker closes behind the answer.
import { wireToAsk, type Wire } from '../../../careful/wires.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { isRecord, wayToImage } from '../../domain/asked.ts';
import { answerOf, headOf, passedOf, type Answer, type Headers } from '../../domain/talk.ts';
import { gathered, readsOf, send, write, type Reads } from './reads.ts';

const HEAD_MOST = 64_000;
const ANSWER_MOST = 64_000_000;
const COULD_NOT = 'could not ask';

export type Said = { readonly status: number; readonly headers: Headers; readonly bytes: Buffer };
export type Question = { readonly method: string; readonly target: string; readonly headers?: Headers; readonly json?: unknown; readonly bytes?: Uint8Array; /** So long nobody waits for more, in milliseconds. */ readonly limit: number };
export type Engine = {
  readonly socket: string;
  opens(): Promise<Wire | undefined>;
  ask(question: Question): Promise<Said | 'could not ask'>;
};

export async function headFrom(reads: Reads, method: string): Promise<Answer | 'could not ask'> {
  for (;;) {
    const head = await reads.head(HEAD_MOST);
    const answer = head === 'gone' || head === 'too-large' ? 'not-understood' : answerOf(head, method);
    if (answer === 'not-understood') return COULD_NOT;
    // Before its answer Docker may say that it still works on it.
    if (answer.status >= 200 || answer.status === 101) return answer;
  }
}

export const engineAt = (socket: string, clock: Clock): Engine => ({
  socket,
  opens: () => wireToAsk(socket),
  async ask({ method, target, headers = [], json, bytes = json === undefined ? new Uint8Array() : Buffer.from(JSON.stringify(json)), limit }) {
    const wire = await wireToAsk(socket);
    if (!wire) return COULD_NOT;
    const quiet = clock.ring(limit, () => { wire.destroy(); });
    try {
      const reads = readsOf(wire);
      const type = headers.some(([name]) => name === 'content-type') || json === undefined ? [] : [['content-type', 'application/json'] as const];
      const head = headOf(`${method} ${target} HTTP/1.1`, [['host', 'docker'], ...passedOf(headers), ...type, ['content-length', String(bytes.length)], ['connection', 'close']]);
      void write(wire, head);
      // Docker may answer before it has read all, and what it says then counts.
      void send(wire, (async function* () { yield bytes; })(), { bytes: bytes.length });
      const answer = await headFrom(reads, method);
      if (answer === COULD_NOT || answer.status === 101) return COULD_NOT;
      const all = await gathered(reads.body(answer.length), ANSWER_MOST);
      return typeof all === 'string' ? COULD_NOT : { status: answer.status, headers: answer.headers, bytes: all };
    } finally { quiet(); wire.destroy(); }
  },
});

/** The number of an image, or nothing when there is no such one. */
export async function numberOfImage(engine: Engine, name: unknown, limit: number, version = ''): Promise<string | undefined | 'could not ask'> {
  const way = wayToImage(name);
  if (way === undefined) return undefined;
  const said = await engine.ask({ method: 'GET', target: [version, way].join('/'), limit });
  if (said !== COULD_NOT && said.status === 404) return undefined;
  const one = said !== COULD_NOT && said.status === 200 ? jsonIn(said.bytes) : COULD_NOT;
  return isRecord(one) && typeof one.Id === 'string' ? one.Id : COULD_NOT;
}

/** What Docker has written there. It is taken for nothing when it is no JSON. */
export function jsonIn(bytes: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return COULD_NOT;
    throw error;
  }
}
