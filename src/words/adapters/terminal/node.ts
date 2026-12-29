import type { Cut, Terminal } from '../../ports/terminal.ts';

/** What the terminal needs of a stream of this program. */
export type Stream = {
  write(bytes: Uint8Array, done: (error?: Error | null) => void): boolean;
  on(event: 'error', what: (error: Error) => void): unknown;
};
/** What the terminal needs of the keyboard. Only a real one can hide what is typed. */
export type Keys = {
  readonly isTTY?: boolean; setRawMode?(raw: boolean): unknown;
  on(event: 'data', what: (bytes: Uint8Array) => void): unknown; on(event: 'end', what: () => void): unknown;
  off(event: 'data', what: (bytes: Uint8Array) => void): unknown; off(event: 'end', what: () => void): unknown;
  resume(): unknown; pause(): unknown;
};
type Signals = { on(signal: Cut, what: () => void): unknown; off(signal: Cut, what: () => void): unknown };
const CUTS: readonly Cut[] = ['SIGHUP', 'SIGINT', 'SIGTERM'];

const [CTRL_C, CTRL_D] = ['\u0003', '\u0004'];
const NOTHING_TYPED = { typed: '', ends: null } as const;
/** What one more key makes of a hidden line. */
function key({ typed }: { readonly typed: string }, one: string): { readonly typed: string; readonly ends: 'line' | 'SIGINT' | null } {
  if (one === '\r' || one === '\n' || one === CTRL_D) return { typed, ends: 'line' };
  if (one === CTRL_C) return { typed: '', ends: 'SIGINT' };
  if (one === '\u007f' || one === '\b') return { typed: typed.slice(0, -1), ends: null };
  return { typed: one < ' ' ? typed : typed + one, ends: null };
}

/** The terminal, or whatever the output of this program goes to. A keyboard that is looked at changes for the programs that share it, so nobody looks before somebody is asked. */
export function terminalOn(streams: { readonly out: Stream; readonly err: Stream }, signals: Signals, keyboard: () => Keys | null = () => null): Terminal {
  // Whoever read has gone, and the job goes on without a reader. Each write is answered all the same.
  for (const stream of [streams.out, streams.err]) stream.on('error', () => {});
  const write: Terminal['write'] = (name, bytes) => new Promise((resolve) => { streams[name].write(bytes, () => resolve()); });
  return {
    write,
    async asks(question) {
      const keys = keyboard();
      if (!keys?.isTTY || !keys.setRawMode) return 'nobody';
      await write('err', question);
      const came = Promise.withResolvers<{ readonly typed: string } | 'SIGINT'>();
      const [text, ends] = [new TextDecoder(), () => came.resolve({ typed: '' })];
      let line: ReturnType<typeof key> = NOTHING_TYPED;
      const hears = (bytes: Uint8Array) => {
        for (const one of text.decode(bytes, { stream: true })) {
          line = key(line, one);
          if (line.ends) return came.resolve(line.ends === 'line' ? { typed: line.typed } : line.ends);
        }
      };
      keys.setRawMode(true);
      keys.on('data', hears);
      keys.on('end', ends);
      keys.resume();
      const typed = await came.promise;
      keys.off('data', hears);
      keys.off('end', ends);
      keys.pause();
      keys.setRawMode(false);
      await write('err', new TextEncoder().encode('\n'));
      return typed;
    },
    async given() {
      const keys = keyboard();
      if (!keys || keys.isTTY) return '';
      const [text, over] = [new TextDecoder(), Promise.withResolvers<void>()];
      let all = '';
      keys.on('data', (bytes) => { all += text.decode(bytes, { stream: true }); });
      keys.on('end', over.resolve);
      keys.resume();
      await over.promise;
      return all;
    },
    cut(what) {
      const all = CUTS.map((signal) => [signal, () => what(signal)] as const);
      for (const [signal, then] of all) signals.on(signal, then);
      return () => { for (const [signal, then] of all) signals.off(signal, then); };
    },
  };
}
