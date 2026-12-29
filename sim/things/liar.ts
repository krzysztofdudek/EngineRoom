import type { End } from '../../src/passage/offers.ts';

/** What a lying worker says in place of its `nth` message of a word. Text goes as UTF-8, and `then` is what it does after that. */
export type Lie = {
  readonly word: string; readonly nth?: number;
  /** Counts only the reports of this kind. */
  readonly what?: string;
  /** Gets the JSON that an honest worker would have sent. */
  readonly says: (json: Record<string, unknown>) => string | Uint8Array;
  readonly then?: 'waits' | 'falls silent';
};

/** A message with the right numbers for whatever stands in it. Its bytes are a text, or so many of no meaning. */
export function message(word: string, json: unknown, bytes: number | string = 0): string {
  const text = typeof json === 'string' ? json : JSON.stringify(json);
  const after = typeof bytes === 'string' ? bytes : 'b'.repeat(bytes);
  const size = (one: string) => new TextEncoder().encode(one).length;
  return `${word} ${size(text)} ${size(after)}\n${text}${after}`;
}

/** An end that is honest but for one message. `lied` hears what goes out. */
export function lying(end: End, lie: Lie, lied: (said: string) => void): End {
  let [seen, drops] = [0, 0];
  return {
    ...end,
    async write(bytes) {
      if (drops > 0) { drops -= bytes.length; return 'written'; }
      const text = new TextDecoder().decode(bytes);
      const [, word, , size] = /^([a-z]+) (\d+) (\d+)\n/.exec(text) ?? [];
      if (word === undefined || word !== lie.word) return end.write(bytes);
      const json = JSON.parse(text.slice(text.indexOf('\n') + 1)) as Record<string, unknown>;
      if ((lie.what !== undefined && json.what !== lie.what) || (seen += 1) !== (lie.nth ?? 1)) return end.write(bytes);
      drops = Number(size);
      const says = lie.says(json);
      lied(typeof says === 'string' ? says : new TextDecoder().decode(says));
      const went = await end.write(typeof says === 'string' ? new TextEncoder().encode(says) : says);
      return lie.then === 'falls silent' ? new Promise(() => {}) : went;
    },
  };
}
