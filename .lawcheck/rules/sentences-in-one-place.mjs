import { KEEPER, SENTENCES } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const OURS = /^\s*(lease|unusual|hint):/i;
/** Four words in a row are a sentence. A code, a name or an argument has fewer. */
const COMPARES = /\.(includes|startsWith|endsWith|indexOf|lastIndexOf|search|split|some|every|find|findIndex)$/;
const SENTENCE = /[A-Za-z][\w'-]*(,? [A-Za-z][\w'-]*){3}/;

export async function check({ files: [file] }) {
  if (file.path.startsWith(SENTENCES)) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  /** What only a defect can cause is told to whoever mends the program. */
  const inFault = new Set([...walk(root)].filter(({ node }) => node.type === 'call_expression' && text(child(node, 'function')) === 'fault').flatMap(({ node }) => [...walk(node)].map(({ node: one }) => one)));
  /** What another program says is recognised by its words. A text that is only compared is shown to nobody. */
  const parents = new Map([...walk(root)].map(({ node, parent }) => [node, parent]));
  function isCompared(node) {
    const parent = parents.get(node);
    if (parent?.type === 'array') return isCompared(parent);
    if (parent?.type === 'member_expression') return COMPARES.test(text(parent));
    if (parent?.type === 'arguments') return COMPARES.test(text(child(parents.get(parent), 'function')));
    return parent?.type === 'switch_case' || (parent?.type === 'binary_expression' && /^\s*[=!]==?\s*$/.test(file.text.slice(child(parent, 'left').end, child(parent, 'right').start)));
  }
  return [...walk(root)].filter(({ node }) => ['string', 'template_string'].includes(node.type) && !inFault.has(node) && !isCompared(node)).flatMap(({ node }) => {
    const said = text(node).slice(1, -1);
    if (OURS.test(said)) return [{ line: node.line, message: `prints a line of lease ("${said.slice(0, 30)}"); give back a code with its numbers, and let ${SENTENCES}sentences/ make the line` }];
    return SENTENCE.test(said) && file.path !== KEEPER ? [{ line: node.line, message: `holds a sentence ("${said.slice(0, 30)}"); give back a code with its numbers, and let ${SENTENCES}sentences/ say it. The words of another program stand inside the comparison` }] : [];
  });
}
