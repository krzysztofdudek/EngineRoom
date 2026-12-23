import { DECIDED } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

/** A type that lists the words says nothing about a job, and neither does a `case`. */
const LISTS = new Set(['switch_case', 'literal_type', 'pair_pattern']);

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  /** `word === 'as-person'` asks. `answer ?? 'as-person'` says it. */
  const asks = (parent) => parent?.type === 'binary_expression' && /^\s*[=!]==?\s*$/.test(file.text.slice(child(parent, 'left').end, child(parent, 'right').start));
  return [...walk(root)].filter(({ node, parent }) => ['string', 'template_string'].includes(node.type) && !LISTS.has(parent?.type) && !asks(parent) && node.field !== 'key').flatMap(({ node }) => {
    const word = text(node).slice(1, -1);
    return Object.hasOwn(DECIDED, word) && DECIDED[word] !== file.path ? [{ line: node.line, message: `decides by itself that a job runs with the person's keys; ask ${DECIDED[word]}, the one file that says it` }] : [];
  });
}
