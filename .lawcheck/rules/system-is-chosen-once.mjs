import { CHOOSES } from './lib/project.mjs';
import { child, sourcesOf, textIn, walk } from './lib/tree.mjs';

const ASKS = /^(platform|arch|type|release|machine|version)$/;

export async function check({ files: [file] }) {
  if (file.path.startsWith(CHOOSES)) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  const fromOs = new Set((await sourcesOf(file)).filter(({ name }) => /^(node:)?os$/.test(name ?? '')).map(({ line }) => line));
  const say = (what) => `asks which system this is (${what}); write one file for each system, and let ${CHOOSES} choose`;
  return [...walk(root)].flatMap(({ node }) => {
    if (node.type === 'member_expression' && ['process', 'os'].includes(text(child(node, 'object'))) && ASKS.test(text(child(node, 'property')))) return [{ line: node.line, message: say(text(node)) }];
    return node.type === 'import_specifier' && fromOs.has(node.line) && ASKS.test(text(child(node, 'name'))) ? [{ line: node.line, message: say(text(child(node, 'name'))) }] : [];
  });
}
