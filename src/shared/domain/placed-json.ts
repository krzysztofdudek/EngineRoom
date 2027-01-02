// Reads JSON that a person writes by hand, and remembers where each value stands, so that a mistake is named by its line and a program changes one value and leaves all others as they were written.

/** Where a value stands: its line, and the letters from `from` to `to`. Of an object also each of its fields in order, and of a list each entry. */
type Node = { readonly line: number; readonly from: number; readonly to: number; readonly value: unknown; readonly fields: readonly { readonly name: string; readonly line: number; readonly at: number; readonly node: Node }[] | null };
/** `line`: of the first thing that is no JSON, or where something is missing. */
export type NoJson = { readonly line: number };
export type Placed = {
  readonly value: unknown;
  /** The line of a value, or of the nearest one around it that is there. */
  line(path: readonly string[]): number;
  /** Ways to fields whose name stands twice in one place. Of these nobody can tell which was meant. */
  readonly twice: readonly (readonly string[])[];
  /** The same text with this one value in its place, new or not. */
  with(path: readonly string[], value: unknown): string;
  /** The same text without this field. */
  without(path: readonly string[]): string;
};

const SPACE = /[ \t\r\n]*/y, WORD = /true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y, TEXT = /"(?:[^"\\\u0000-\u001F]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
/** Deeper than that nobody writes settings. */
const DEEPEST = 32;

export function placed(written: string): Placed | NoJson {
  // An editor may put its mark before the first letter.
  const text = written.replace(/^\uFEFF/, ' ');
  let at = 0, last = 0, wrong: number | null = null;
  const lineAt = (place: number) => text.slice(0, place).split('\n').length;
  const takes = (pattern: RegExp) => { pattern.lastIndex = at; const found = pattern.exec(text)?.[0]; if (found === undefined) return undefined; at += found.length; return found; };
  const skips = () => { last = at; takes(SPACE); };
  const has = (sign: string) => text[at] === sign && (at += 1) > 0;
  /** What is missing between two things is missed on the line of the first. */
  const no = (place = at): undefined => { wrong ??= lineAt(Math.min(place, text.trimEnd().length)); };
  const twice: (readonly string[])[] = [];

  function object(path: readonly string[], from: number, line: number): Node | undefined {
    const fields: { name: string; line: number; at: number; node: Node }[] = [];
    skips();
    if (!has('}')) for (;;) {
      const named = at, called = takes(TEXT);
      if (called === undefined) return no();
      const name = JSON.parse(called) as string;
      if (fields.some((one) => one.name === name)) twice.push([...path, name]);
      skips();
      if (!has(':')) return no(last);
      const node = value([...path, name]);
      if (!node) return undefined;
      fields.push({ name, line: lineAt(named), at: named, node });
      skips();
      if (has('}')) break;
      if (!has(',')) return no(last);
      skips();
    }
    return { line, from, to: at, fields, value: Object.fromEntries(fields.map(({ name, node }) => [name, node.value])) };
  }
  function list(path: readonly string[], from: number, line: number): Node | undefined {
    const all: Node[] = [];
    skips();
    if (!has(']')) for (;;) {
      const node = value([...path, `${all.length}`]);
      if (!node) return undefined;
      all.push(node);
      skips();
      if (has(']')) break;
      if (!has(',')) return no(last);
    }
    return { line, from, to: at, fields: null, value: all.map((one) => one.value) };
  }
  function value(path: readonly string[]): Node | undefined {
    skips();
    const [from, line] = [at, lineAt(at)];
    if (path.length > DEEPEST) return no();
    if (has('{')) return object(path, from, line);
    if (has('[')) return list(path, from, line);
    const its = takes(TEXT) ?? takes(WORD);
    return its === undefined ? no() : { line, from, to: at, fields: null, value: JSON.parse(its) };
  }

  const all = value([]);
  skips();
  if (!all || at < text.length) { if (all) no(); return { line: wrong ?? 1 }; }
  const wayTo = (path: readonly string[]): readonly { readonly line: number; readonly node: Node }[] => {
    const way = [{ line: all.line, node: all }];
    for (const name of path) { const next = way.at(-1)?.node.fields?.findLast((one) => one.name === name); if (!next) break; way.push(next); }
    return way;
  };
  return {
    value: all.value, twice,
    without(path) {
      const way = wayTo(path.slice(0, -1)), on = way.length === path.length ? way.at(-1)?.node : undefined;
      const fields = on?.fields ?? [], nth = fields.findLastIndex(({ name }) => name === path.at(-1));
      const [its, before, after] = [fields[nth], fields[nth - 1], fields[nth + 1]];
      if (!on || !its) return text;
      return after ? text.slice(0, its.at) + text.slice(after.at) : before ? text.slice(0, before.node.to) + text.slice(its.node.to) : `${text.slice(0, on.from)}{}${text.slice(on.to)}`;
    },
    line: (path) => wayTo(path).at(-1)?.line ?? 1,
    with(path, its) {
      const way = wayTo(path), { node } = way.at(-1) ?? { node: all };
      const rest = path.slice(way.length - 1);
      const indentOf = (place: number) => /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', place - 1) + 1))?.[0] ?? '';
      const written = (some: unknown, indent: string) => JSON.stringify(some, null, 2).replaceAll('\n', `\n${indent}`);
      const [name] = rest;
      if (name === undefined) return text.slice(0, node.from) + written(its, indentOf(node.from)) + text.slice(node.to);
      const some = rest.slice(1).reduceRight<unknown>((inner, one) => ({ [one]: inner }), its);
      const after = node.fields?.at(-1);
      // What is no object cannot hold it, so it goes.
      if (!after) return text.slice(0, node.from) + written({ [name]: some }, indentOf(node.from)) + text.slice(node.to);
      const isWide = text.slice(node.from, node.to).includes('\n');
      const indent = indentOf(after.node.from);
      return `${text.slice(0, after.node.to)},${isWide ? `\n${indent}` : ' '}${JSON.stringify(name)}: ${isWide ? written(some, indent) : JSON.stringify(some)}${text.slice(after.node.to)}`;
    },
  };
}

const fieldsIn = (some: unknown) => typeof some === 'object' && some !== null && !Array.isArray(some) ? new Map<string, unknown>(Object.entries(some)) : undefined;
/** What stands in this field, or nothing. */
export function fieldIn(written: string, path: readonly string[]): unknown {
  const all = placed(written);
  return 'value' in all ? path.reduce<unknown>((some, one) => fieldsIn(some)?.get(one), all.value) : undefined;
}
/** The same text with this value in this field, and without the field when there is no value. Nothing when nobody can read the text, or when something else stands where the field has to go. */
export function withField(written: string, path: readonly string[], value: unknown): string | undefined {
  const all = placed(written);
  if (!('value' in all)) return undefined;
  let some = all.value;
  for (const one of path) { if (some === undefined) break; const its = fieldsIn(some); if (!its) return undefined; some = its.get(one); }
  return value === undefined ? all.without(path) : all.with(path, value);
}
