// Nobody gives this program a password. A step that needs one would work for whoever is administrator without being asked, and
// stop everybody else.
import { child, textIn, walk } from './lib/tree.mjs';

const ASKS = /^(\/\S*\/)?(sudo|su|doas|pkexec|run0|machinectl)(\s|$)|with administrator privileges/;
/** The same word at the beginning of a command in a shell script. */
const IN_SHELL = /(?:^|[;&|(]|\b(?:then|do|else|exec)\s)\s*(?:\/\S*\/)?(sudo|su|doas|pkexec|run0|machinectl)(?=\s|$)/;
/** Only there does `uid` say under whom something starts. Elsewhere it is what the system told of a program. */
const STARTS = 'src/careful/';
const BECOMES = new Set(['setuid', 'setgid', 'seteuid', 'setegid', 'setgroups', 'initgroups']);
const say = 'everything here runs in the account of the person who typed it, and asks for no password';

export async function check({ files: [file] }) {
  if (!file.path.endsWith('.ts')) return file.lines.flatMap((line, index) => {
    const [, word] = IN_SHELL.exec(line.replace(/(^|\s)#.*$/, '')) ?? [];
    return word ? [{ line: index + 1, message: `asks for administrator's rights with ${word}; ${say}` }] : [];
  });
  const { root } = await file.tree();
  const text = textIn(file);
  return [...walk(root)].flatMap(({ node }) => {
    if (['string', 'template_string'].includes(node.type) && ASKS.test(text(node).slice(1, -1))) return [{ line: node.line, message: `asks for administrator's rights with ${text(node).slice(0, 30)}; ${say}` }];
    if (/identifier/.test(node.type) && BECOMES.has(text(node))) return [{ line: node.line, message: `becomes another account with ${text(node)}; ${say}` }];
    if (node.type === 'pair' && file.path.startsWith(STARTS) && ['uid', 'gid'].includes(text(child(node, 'key')))) return [{ line: node.line, message: `starts something under another account (${text(child(node, 'key'))}); ${say}` }];
    return [];
  });
}
