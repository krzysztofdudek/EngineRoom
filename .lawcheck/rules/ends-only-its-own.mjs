// Where the system gives a worker no group of its own, it stands in that of whoever started it: a shell, or an agent with all its
// programs.
import { ENDS, SHELL_HERE } from './lib/project.mjs';
import { child, takenFrom, textIn, walk } from './lib/tree.mjs';

const EVERYBODY = /^(0|-\s*1|-\s*process\.p?pid)$/;
const BY_NAME = /^['"`](\/\S*\/)?(pkill|killall)['"`]$/;
const KILL = /^['"`](\/\S*\/)?kill['"`]$/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)].map(({ node }) => node);
  const asks = file.path.startsWith(SHELL_HERE) && (await takenFrom(file, (path) => path === ENDS)).includes('endsOf');
  const out = [];
  for (const node of all) {
    if (node.type === 'call_expression') {
      const [name, first] = [text(child(node, 'function')), text(child(node, 'arguments')?.children.find(({ named }) => named))];
      const say = 'also ends whoever started this program; end each one by its number';
      if (/(^|\.)kill$/.test(name) && EVERYBODY.test(first)) out.push({ line: node.line, message: `${name}(${first}) ${say}` });
      if (/(^|\.)start$/.test(name) && (BY_NAME.test(first) || (KILL.test(first) && /['"`](0|-1)['"`]/.test(text(child(node, 'arguments')))))) out.push({ line: node.line, message: `${first} ${say}` });
    }
    const said = ['string', 'template_string'].includes(node.type) ? text(node) : '';
    if ((/cgroup\.kill/.test(said) || (file.path.startsWith(SHELL_HERE) && /cgroup\.procs/.test(said))) && !asks) out.push({ line: node.line, message: `takes a whole group without a look whose it is; only a file of ${SHELL_HERE} does, and it asks endsOf of ${ENDS} first` });
  }
  return out;
}
