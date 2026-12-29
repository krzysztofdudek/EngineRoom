import type { Cut, Terminal } from '../../../src/words/ports/terminal.ts';

export type Screen = Terminal & {
  /** All that was printed, in the order in which a person sees it, and each stream alone. */
  readonly shown: string; readonly out: string; readonly err: string;
  /** What a person types when they are asked, one line after the other. Without any left, nobody sits there. */
  types(line: string | 'SIGINT'): void;
  /** What another program hands over on the input. */
  gives(text: string): void;
  cuts(by: Cut): void;
  /** From now on nobody reads this stream. */
  shuts(stream: 'out' | 'err'): void;
};
export function inventedTerminal(): Screen {
  const pieces: { stream: 'out' | 'err'; bytes: Uint8Array }[] = [];
  const [hears, shut] = [new Set<(by: Cut) => void>(), new Set<string>()];
  const lines: string[] = [];
  let handed = '';
  const text = (of?: string) => { const all = new TextDecoder(); return pieces.filter(({ stream }) => !of || stream === of).map(({ bytes }) => all.decode(bytes, { stream: true })).join(''); };
  return {
    async write(stream, bytes) { if (!shut.has(stream)) pieces.push({ stream, bytes: bytes.slice() }); },
    async asks(question) {
      const typed = lines.shift();
      if (typed === undefined) return 'nobody';
      await this.write('err', question);
      await this.write('err', new TextEncoder().encode('\n'));
      return typed === 'SIGINT' ? typed : { typed };
    },
    types(line) { lines.push(line); },
    gives(text) { handed = text; },
    given: async () => handed,
    cut(what) { hears.add(what); return () => { hears.delete(what); }; },
    cuts(by) { for (const one of [...hears]) one(by); },
    shuts(stream) { shut.add(stream); },
    get shown() { return text(); }, get out() { return text('out'); }, get err() { return text('err'); },
  };
}
