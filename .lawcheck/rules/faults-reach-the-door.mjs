import { COULD_NOT, TYPES } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

/** No hole is a catch that throws again, and one that hands the fault to a function with a name. */
const passesOn = (node) => [...walk(node)].some(({ node: one }) => one.type === 'throw_statement')
  || ['identifier', 'member_expression'].includes(child(node, 'arguments')?.children.find(({ named }) => named)?.type);

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const outside = file.type === TYPES.adapter;
  /** Where the outside is asked, a comment is no answer: whatever went wrong there is "could not ask". */
  const isOpen = (node) => passesOn(node) || (outside ? text(node).includes(`'${COULD_NOT}'`) : [...walk(node)].some(({ node: one }) => one.type === 'comment'));
  return [...walk(root)]
    .filter(({ node }) => node.type === 'catch_clause' || (node.type === 'call_expression' && /\.catch$/.test(text(child(node, 'function')))))
    .filter(({ node }) => !isOpen(node))
    .map(({ node }) => ({ line: node.line, message: outside
      ? `makes an answer out of a failure; throw what you do not expect, or return '${COULD_NOT}'. "No" and "no answer" are said by the other side`
      : 'swallows everything, a fault and a damaged file too; throw what you do not expect, or say in a comment inside why any failure is fine here' }));
}
