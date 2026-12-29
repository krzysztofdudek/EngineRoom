// Shows what a job printed. An agent obeys a line that begins with the name of this program, so a line of the job that would show
// like one gets a mark. A terminal, a log without colours and a model each see a text in their own way, so several readers read
// along, for each of the two streams alone and for both together. Every byte goes on as it came, and at once: only a beginning
// that may still become the word waits for what comes next.

import type { Held, Showing, Stream } from '../domain/speaks.ts';

export const MARK = '(the job printed this) ';

/** Letters that look like those of the word. */
const [WORD, BEGINNING] = [/^\s*[li1|]ease\s*:/i, /^\s*[li1|](?:e(?:a(?:s(?:e\s*)?)?)?)?$/i];
const ALIKE: Readonly<Record<string, string>> = {
  '\u0435': 'e', '\u03b5': 'e', '\u212e': 'e', '\u0430': 'a', '\u03b1': 'a', '\u0251': 'a', '\u0455': 's', '\ua731': 's',
  '\u04cf': 'l', '\u0456': 'l', '\u03b9': 'l', '\u0131': 'l', '\u01c0': 'l', '\u2223': 'l', '\u05c0': 'l',
  '\u0589': ':', '\u05c3': ':', '\u2236': ':', '\u02d0': ':', '\ua789': ':', '\u205a': ':', '\u0703': ':',
};
/** So many columns and rows of what stands on the screen are known. */
const [COLUMNS, ROWS] = [400, 100];
/** No beginning waits with more bytes than this. */
const WAITS_MOST = 4_096;

const isEnd = (sign: string) => '\n\v\f\x85\u2028\u2029'.includes(sign);
/** How a sign looks: as a letter, as a blank, or not at all. */
function looks(sign: string): string {
  if (/^[\p{C}\p{M}\p{Default_Ignorable_Code_Point}]$/u.test(sign)) return '';
  if (/^[\p{Z}\u2800]$/u.test(sign)) return ' ';
  const letter = sign.normalize('NFKC').toLowerCase().normalize('NFD').charAt(0);
  return ALIKE[letter] ?? letter;
}

/** `screen`: a terminal, which moves its cursor. Otherwise a text from which the sequences were taken. `bell`: it ends every long sequence, and not titles alone. */
type Kind = { readonly screen: boolean; readonly bell: boolean };
const KINDS: readonly Kind[] = [{ screen: true, bell: true }, { screen: true, bell: false }, { screen: false, bell: true }];
type Inside = 'nothing' | 'escape' | 'letters' | 'sequence' | 'title' | 'string' | 'closing';

/** One way to see a text. Places are counted in the bytes that `showing` holds. */
function reader({ screen, bell }: Kind) {
  const rows = new Map<number, string>();
  let [row, column] = [0, 0];
  let saved: readonly [number, number] = [0, 0];
  let inside: Inside = 'nothing';
  let numbers = '';
  let dyed = false;
  /** Where the word began that is not whole yet, as long as nobody has seen it. */
  let from: number | null = null;
  /** The columns at which the last text and the first letter of its line stand. */
  let [put, first] = [0, 0];

  const line = () => rows.get(row) ?? '';
  function go(toRow: number, toColumn: number) {
    row = toRow; column = Math.max(0, toColumn); from = null;
    if (rows.size > ROWS) for (const one of rows.keys()) if (Math.abs(one - row) > ROWS) rows.delete(one);
  }
  const elsewhere = (toColumn: number) => { rows.clear(); go(row, toColumn); };
  /** Says whether the line shows as one of this program now. */
  function write(text: string, at: number): boolean {
    [put, first] = [column, 0];
    column += text.length;
    if (put >= COLUMNS || !text) return false;
    const before = line();
    const now = `${before.slice(0, put).padEnd(put)}${text.slice(0, COLUMNS)}${before.slice(put + text.length)}`.slice(0, COLUMNS);
    rows.set(row, now);
    first = now.search(/\S/);
    const start = first >= put ? at + first - put : from;
    from = null;
    if (WORD.test(now)) { from = start; return true; }
    if (column >= now.length && BEGINNING.test(now)) from = start;
    return false;
  }
  function end(sign: string) {
    const [n = 1, m = 1] = numbers.split(';').map((one) => Number(one) || 1);
    const text = line();
    const blank = (to: string) => { rows.set(row, to); from = null; };
    if (sign === 'm') dyed = !/^0*$/.test(numbers);
    else if (sign === 'A') go(row - n, column);
    else if (sign === 'B' || sign === 'e') go(row + n, column);
    else if (sign === 'C' || sign === 'a') go(row, column + n);
    else if (sign === 'D') go(row, column - n);
    else if (sign === 'E') go(row + n, 0);
    else if (sign === 'F') go(row - n, 0);
    else if (sign === 'G' || sign === '`') go(row, n - 1);
    else if (sign === 'H' || sign === 'f') elsewhere(m - 1);
    else if (sign === 'd') elsewhere(column);
    else if (sign === 'J') { rows.clear(); from = null; }
    else if (sign === 'K') { if (!/^0*$/.test(numbers)) blank(numbers === '1' ? ' '.repeat(Math.min(column + 1, COLUMNS)) + text.slice(column + 1) : ''); else if (column < text.length) blank(text.slice(0, column)); }
    else if (sign === 'P') blank(text.slice(0, column) + text.slice(column + n));
    else if (sign === 'X') blank(text.slice(0, column) + ' '.repeat(Math.min(n, COLUMNS)) + text.slice(column + n));
    else if (sign === '@') blank(text.slice(0, column) + ' '.repeat(Math.min(n, COLUMNS)) + text.slice(column));
    else if (sign === 'L' || sign === 'M') blank('');
    else if (sign === 's') saved = [row, column];
    else if (sign === 'u') go(...saved);
  }
  /** One sign of a sequence. Says whether it belongs to it. */
  function step(sign: string): boolean {
    if (inside === 'closing') { inside = sign === '\\' ? 'nothing' : 'escape'; if (sign === '\\') return true; }
    if (inside === 'title' || inside === 'string') return true;
    if (inside === 'sequence') {
      if (sign >= '\x20' && sign <= '\x3f') { numbers += sign; return true; }
      inside = 'nothing';
      if (screen) end(sign); else if (sign === 'm') dyed = !/^0*$/.test(numbers);
      return true;
    }
    if (inside === 'letters') { if (sign > '/') inside = 'nothing'; return true; }
    inside = 'nothing';
    if (sign === '[') { inside = 'sequence'; numbers = ''; return true; }
    if (!screen) return false;
    if (sign === ']') inside = 'title';
    else if ('PX^_k'.includes(sign)) inside = 'string';
    else if (sign <= '/') inside = 'letters';
    else if (sign === '7') saved = [row, column];
    else if (sign === '8') go(...saved);
    else if (sign === 'M') go(row - 1, column);
    else if (sign === 'D') go(row + 1, column);
    else if (sign === 'E') go(row + 1, 0);
    else if (sign === 'c') elsewhere(0);
    return true;
  }
  /** Signs that nobody sees and that move something. */
  function control(sign: string) {
    const within = inside === 'title' || inside === 'string' || inside === 'closing';
    if (sign === '\x1b') { inside = within ? 'closing' : 'escape'; return; }
    if (sign === '\x18' || sign === '\x1a') { inside = 'nothing'; return; }
    if (within) { if (sign === '\x9c' || (sign === '\x07' && (bell || inside === 'title'))) inside = 'nothing'; return; }
    if (!screen) {
      if (sign === '\r' || isEnd(sign)) { inside = 'nothing'; rows.clear(); go(row + 1, 0); }
      return;
    }
    if (sign === '\n' || sign === '\x85' || sign === '\u2028' || sign === '\u2029') go(row + 1, 0);
    else if (sign === '\v' || sign === '\f') go(row + 1, column);
    else if (sign === '\r') go(row, 0);
    else if (sign === '\b') go(row, column - 1);
    else if (sign === '\t') go(row, column + 8 - column % 8);
    else if (sign === '\x9b') { inside = 'sequence'; numbers = ''; }
    else if (sign === '\x9d') inside = 'title';
    else if ('\x90\x98\x9e\x9f'.includes(sign)) inside = 'string';
  }
  return {
    control,
    text(run: string, at: number): boolean {
      let begins = 0;
      while (inside !== 'nothing' && begins < run.length) { if (!step(run.charAt(begins))) break; begins++; }
      return write(run.slice(begins), at + begins);
    },
    /** The mark has been written before the word, or before the last text when some of the word was seen already. */
    marked() {
      if (inside !== 'nothing') return;
      const now = line();
      const at = from === null || first < 0 ? put : first;
      rows.set(row, (now.slice(0, at) + MARK + now.slice(at)).slice(0, COLUMNS));
      column += MARK.length;
      from = null;
    },
    waitsFrom: () => from,
    seen: () => { from = null; },
    moved(by: number) { if (from !== null) from -= by; },
    /** This program has written a line of its own. */
    said(text: string) { inside = 'nothing'; dyed = false; rows.set(row, text.slice(0, COLUMNS)); go(row + 1, 0); },
    /** What has to come first so that a line of this program shows. */
    clears: () => `${inside === 'nothing' ? '' : '\x1b\\'}${dyed ? '\x1b[0m' : ''}`,
  };
}
type Reader = ReturnType<typeof reader>;
const readers = (): readonly Reader[] => KINDS.map(reader);

const RUN = /[\x20-\x7e]+/y;
/** The bytes of one sign beyond ASCII, whole or not. */
const WIDE = /[\xc2-\xdf][\x80-\xbf]?|[\xe0-\xef][\x80-\xbf]{0,2}|[\xf0-\xf4][\x80-\xbf]{0,3}/y;
const isHalf = (sign: string) => sign.length < (sign < '\xe0' ? 2 : sign < '\xf0' ? 3 : 4);

/** Everything that a job prints goes through here, piece by piece, in the order in which it is shown. */
export function showing(): Showing {
  const both = readers();
  const of = { out: readers(), err: readers() };
  let [held, stream]: [string, Stream] = ['', 'out'];
  /** So much of what is held was read already. */
  let read = 0;
  let open = false;

  const bytesOf = (text: string) => {
    if (text) open = !text.endsWith('\n');
    return text ? [{ stream, bytes: new Uint8Array(Buffer.from(text, 'latin1')) }] : [];
  };
  function rest() {
    for (const one of [...both, ...of[stream]]) one.seen();
    const text = held;
    [held, read] = ['', 0];
    return bytesOf(text);
  }
  function pass(comes: Stream, piece: Uint8Array) {
    const before = comes === stream ? [] : rest();
    stream = comes;
    const mine = [...both, ...of[stream]];
    const text = held + Buffer.from(piece).toString('latin1');
    let [out, sent, at] = ['', 0, read];
    while (at < text.length) {
      RUN.lastIndex = WIDE.lastIndex = at;
      const run = RUN.exec(text)?.[0];
      const wide = run ? undefined : WIDE.exec(text)?.[0];
      if (wide && isHalf(wide) && at + wide.length === text.length) break;
      const taken = run ?? wide ?? text.charAt(at);
      const sign = wide ? Buffer.from(wide, 'latin1').toString() : taken;
      let hits: readonly Reader[] = [];
      if (!run && (/^[\0-\x1f\x7f]$/.test(sign) || (wide && /^[\x80-\x9f\u2028\u2029]$/.test(sign)))) for (const one of mine) one.control(sign);
      else { const shown = run ?? looks(sign); hits = mine.filter((one) => one.text(shown, at)); }
      if (hits.length) {
        const begins = Math.max(sent, Math.min(...hits.map((one) => one.waitsFrom() ?? at)));
        out += text.slice(sent, begins) + MARK;
        sent = begins;
        for (const one of mine) one.marked();
      }
      at += taken.length;
    }
    const waits = Math.min(at, ...mine.map((one) => one.waitsFrom() ?? at));
    const upTo = Math.max(sent, text.length - waits > WAITS_MOST ? at : waits);
    if (upTo > waits) for (const one of mine) one.seen();
    out += text.slice(sent, upTo);
    [held, read] = [text.slice(upTo), at - upTo];
    for (const one of mine) one.moved(upTo);
    return [...before, ...bytesOf(out)];
  }
  return {
    pass, rest,
    clears: () => `${[...both, ...of.err].map((one) => one.clears()).reduce((one, other) => other.length > one.length ? other : one, '')}${open ? '\n' : ''}`,
    said(line) { open = false; for (const one of [...both, ...of.err]) one.said(line); },
  };
}

/** Words that this program puts before each line that only the job's side knows. */
const BEFORE: Readonly<Record<Held, string>> = { prepare: '', programs: 'still running: ', files: 'did not come back: ' };
/** What was held back of a job, as its output. It goes through `showing` like everything else. */
export function heldLines(what: Held, pieces: readonly Uint8Array[]): Uint8Array {
  const text = Buffer.concat(pieces).toString('latin1');
  if (!text) return new Uint8Array();
  const lines = BEFORE[what] ? text.replace(/\n$/, '').split('\n').map((line) => BEFORE[what] + line).join('\n') : text;
  return new Uint8Array(Buffer.from(lines.endsWith('\n') ? lines : `${lines}\n`, 'latin1'));
}
