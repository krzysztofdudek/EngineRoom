// Front Desk shows a code that it does not know as "something unusual". So a code that is new, lost or written a second time
// changes what a person sees there, and nobody notices here.
import { CODES } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const KNOWN = new Set(Object.values(CODES.lists).flat());

export async function check({ files: [file] }) {
  if (file.path !== CODES.file && !file.path.startsWith(CODES.forms)) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)].map(({ node }) => node);
  const wordsIn = (node) => [...walk(node)].filter(({ node: one }) => one.type === 'string').map(({ node: one }) => text(one).slice(1, -1));
  if (file.path !== CODES.file) {
    return all.filter((node) => node.type === 'literal_type').flatMap((node) => wordsIn(node).filter((word) => !KNOWN.has(word)).map((word) => ({ line: node.line, message: `has a code of its own, '${word}'; all codes of this area stand in ${CODES.file}` })));
  }
  const lists = new Map(all.filter((node) => node.type === 'variable_declarator').map((node) => [text(child(node, 'name')), { line: node.line, words: wordsIn(child(node, 'value')) }]));
  return Object.entries(CODES.lists).flatMap(([name, codes]) => {
    const { line, words } = lists.get(name) ?? { words: [] };
    const wrong = [...codes.filter((code) => !words.includes(code)).map((code) => `lacks '${code}'`), ...words.filter((word) => !codes.includes(word)).map((word) => `has '${word}'`)];
    return wrong.length ? [{ line, message: `${name} ${wrong.join(' and ')}; the list is closed for this number of the form, and only the drawing board changes it (CODES in .lawcheck/rules/lib/project.mjs)` }] : [];
  });
}
