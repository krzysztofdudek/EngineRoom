import { TO_ROOT, TRAPS } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const ASKS = /^(\/\S*\/)?(sudo|su|doas|pkexec|run0|machinectl)(\s|$)|with administrator privileges/;
/** A container that may do everything, or that is given the whole disk. */
const WHOLE_COMPUTER = /^--privileged|^(-v|--volume=)?\/:\/|\b(source|src)=\/(,|$)/;
/** Only there does `uid` say under whom something starts. Elsewhere it is what the system told of a program. */
const STARTS = 'src/careful/';
/** It asks whether it could, and does nothing. */
const ONLY_ASKS = /^\(\s*['"`]\/usr\/bin\/sudo['"`],\s*\[\s*['"`]-n['"`],\s*['"`]true['"`]\s*\]/;
const BECOMES = new Set(['setuid', 'setgid', 'seteuid', 'setegid', 'setgroups', 'initgroups']);

export async function check({ files: [file] }) {
  if (file.path.startsWith(TO_ROOT)) return [];
  const { root } = await file.tree();
  const text = textIn(file);
  const say = `ask the port administrator; ${TO_ROOT} is the one way to such rights`;
  const trap = file.path.startsWith(TRAPS);
  const asking = new Set(trap ? [...walk(root)].filter(({ node }) => node.type === 'arguments' && ONLY_ASKS.test(text(node))).map(({ node }) => node.children.find(({ named }) => named)) : []);
  return [...walk(root)].flatMap(({ node }) => {
    if (asking.has(node)) return [];
    if (['string', 'template_string'].includes(node.type) && ASKS.test(text(node).slice(1, -1))) return [{ line: node.line, message: `asks for administrator's rights with ${text(node).slice(0, 30)}; ${say}` }];
    if (!trap && ['string', 'template_string'].includes(node.type) && WHOLE_COMPUTER.test(text(node).slice(1, -1))) return [{ line: node.line, message: `gives a container the whole computer with ${text(node).slice(0, 30)}, which is as good as administrator's rights; give it the one folder it needs` }];
    if (/identifier/.test(node.type) && BECOMES.has(text(node))) return [{ line: node.line, message: `becomes another account with ${text(node)}; ${say}` }];
    if (node.type === 'pair' && file.path.startsWith(STARTS) && ['uid', 'gid'].includes(text(child(node, 'key')))) return [{ line: node.line, message: `starts something under another account (${text(child(node, 'key'))}); the port worker opens the door to the jobs' account, and for the rest ${say}` }];
    return [];
  });
}
