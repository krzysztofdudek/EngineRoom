// A call or a form holds numbers, codes and named texts. A text that may be anything could be printed as if lease had said it.
// The types that it takes from the domain are followed there. Such a file is judged again only by `lawcheck check --full`,
// which every run before a merge uses.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CALLS, PRINTED, RESULT, TEXTS, TYPES } from './lib/project.mjs';
import { child, takenFrom, textIn, walk } from './lib/tree.mjs';

const FREE = new Set(['string', 'any', 'unknown', 'object']);
const FREE_TYPES = new Set(['String', 'Object', 'Buffer', 'Uint8Array', 'ArrayBuffer', 'Error']);

/** The text of `type Name = …;` in a file, up to the `;` that ends it. */
function declared(text, name) {
  const from = new RegExp(`\\b(?:type|interface) ${name}\\b`).exec(text);
  if (!from) return '';
  let depth = 0;
  for (let at = from.index; at < text.length; at++) {
    if ('{(['.includes(text[at])) depth++;
    if ('})]'.includes(text[at]) && --depth === 0 && from[0].startsWith('interface')) return text.slice(from.index, at + 1);
    if (text[at] === ';' && depth === 0) return text.slice(from.index, at);
  }
  return text.slice(from.index);
}
/** The way from a type to a text that may be anything, such as `Job.title`, or nothing. */
function leak(name, path, seen = new Set()) {
  if ([TEXTS, RESULT].includes(path) || seen.has(`${path} ${name}`) || !existsSync(path)) return null;
  seen.add(`${path} ${name}`);
  const text = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  const said = declared(text, name).replace(/'[^']*'/g, "''");
  const free = /(?:([\w$]+)\??\s*:\s*[^;,}]*?)?\b(string|any|unknown|object|Buffer|Uint8Array)\b/.exec(said);
  if (free) return `${name}${free[1] ? `.${free[1]}` : ''} in ${path}`;
  const from = new Map([...text.matchAll(/(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g)].flatMap(([, names, source]) => names.split(',').map((one) => /(?:type\s+)?(\w+)(?:\s+as\s+(\w+))?/.exec(one.trim())).filter(Boolean).map(([, theirs, mine]) => [mine ?? theirs, { theirs, source }])));
  const names = said ? new Set(said.match(/\b[A-Z]\w*\b/g) ?? []) : new Set([name]);
  for (const one of names) {
    const there = from.get(one);
    const found = there ? (there.source.startsWith('.') ? leak(there.theirs, join(dirname(path), there.source), seen) : null) : one !== name ? leak(one, path, seen) : null;
    if (found) return found;
  }
  return null;
}

export async function check({ files: [file] }) {
  if (file.type === TYPES.sentence) {
    const taken = file.path === PRINTED ? [] : await takenFrom(file, (path) => path === TEXTS);
    return taken.some((name) => ['JobText', 'Bytes'].includes(name)) ? [{ message: `takes what a job printed; ${PRINTED} alone makes text of it, marked as the job's own` }] : [];
  }
  const isTexts = file.path === TEXTS;
  if (!isTexts && !/^src\/[^/]+\/(calls|forms)\//.test(file.path)) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)].map(({ node }) => node);
  if (isTexts) {
    return all.filter((node) => node.type === 'type_alias_declaration').map((node) => ({ line: node.line, name: text(child(node, 'name')) })).filter(({ name }) => !new RegExp(`\\bis ${name}\\b`).test(file.text))
      .map(({ line, name }) => ({ line, message: `${name} is a text that nobody checks; put a function beside it that says "is ${name}"` }));
  }
  // What a reading function is given may be anything; what a type holds and what a function gives back may not.
  const given = new Set(all.flatMap((node) => ['function_declaration', 'arrow_function'].includes(node.type) ? [child(node, 'parameters') ?? child(node, 'parameter')] : node.type === 'as_expression' ? node.children.slice(1) : []).flatMap((node) => [...walk(node)].map(({ node: one }) => one)));
  const out = all.filter((node) => !given.has(node) && ((node.type === 'predefined_type' && FREE.has(text(node))) || (node.type === 'type_identifier' && FREE_TYPES.has(text(node)))))
    .map((node) => ({ line: node.line, message: `can carry any text (${text(node)}); use a number, a code of a closed list, or a name of ${TEXTS}, where each has its check` }));
  const { uses } = await file.uses();
  const paths = [...new Set((uses ?? []).filter((use) => use.kind === 'file' && use.file !== TEXTS).map((use) => use.file))];
  for (const path of paths) {
    const names = (await takenFrom(file, (one) => one === path)).filter((name) => /^[A-Z]/.test(name) && new RegExp(`[:=<|&,(\\[]\\s*(?:readonly )?${name}\\b`).test(file.text));
    for (const name of names) { const found = leak(name, path); if (found) out.push({ message: `holds ${found}, a text that may be anything; give it a name of ${TEXTS}, where each has its check` }); }
  }
  if (file.type !== TYPES.call) return out;
  const may = CALLS[/([^/]+)\.ts$/.exec(file.path)[1]]?.texts ?? [];
  const taken = (await takenFrom(file, (path) => path === TEXTS)).filter((name) => !may.includes(name) && !/^is[A-Z]/.test(name));
  return [...out, ...taken.map((name) => ({ message: `lets ${name} pass between the job's account and the person's; this call may hold ${may.join(', ') || 'numbers and codes'} and no other text` }))];
}
