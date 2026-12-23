import { FETCHES, FILES, KEEPER, LINE_FILE, ONE_WAY, SHELL_HERE, TRAPS } from './lib/project.mjs';
import { child, isOwn, outsideNamesOf, sourcesOf, textIn, walk } from './lib/tree.mjs';

const FS = /^(node:)?fs(\/promises)?$/;
const READS = /^(readFile|readdir|readlink|realpath|stat|lstat|statfs|access|exists|watch|createReadStream|constants)(Sync)?$/;
/** Programs that delete or write what they are given. `git` and `docker` look after their own things. */
const CHANGES = /^(\/\S*\/)?(rm|rmdir|unlink|shred|truncate|dd|mv|cp|tee|install|ln|rsync|tar|unzip)$/;
const OPENS = /(^|\.)(readFile|copyFile|cp|open|openAsBlob|createReadStream)(Sync)?$/;
const SHELL = /['"`](\/(usr\/)?bin\/)?(ba|z|da|k)?sh['"`]/;
const TEXT = /['"`]-[a-z]*c['"`]/;
/** A name that begins with a zero byte is a socket without a file and without rights, so every account may open it. */
const ABSTRACT = /^['"`]\\(0|x00|u0000|u\{0+\})[^'"`]/;

export async function check({ files: [file] }) {
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)];
  const out = [];
  for (const { line, name } of await sourcesOf(file)) {
    if (name === null) { out.push({ line, message: 'imports a module by a computed name; name it, so the law can see where it leads' }); continue; }
    if (isOwn(name)) continue;
    if (!name.startsWith('node:')) { out.push({ line, message: `imports ${name}; Engine Room takes no package, and what comes with Node is written with node:` }); continue; }
    if (FS.test(name) && file.path !== FILES && !all.some(({ node }) => node.type === 'import_statement' && node.line <= line && child(node, 'source')?.line === line)) out.push({ line, message: `takes the module for files while it runs; import what you read by name, and let ${FILES} write` });
    const way = ONE_WAY[/^node:([^/]+)/.exec(name)[1]];
    if (way !== undefined && way !== file.path) out.push({ line, message: way ? `uses ${name} by itself; ${way} is the one file that does` : `uses ${name}, which nothing here needs; computers talk through src/careful/wires.ts` });
  }
  if (!FETCHES.some((path) => file.path.startsWith(path))) for (const { line, name } of await outsideNamesOf(file)) if (['fetch', 'WebSocket', 'EventSource'].includes(name)) out.push({ line, message: `reaches the network by ${name}; only ${FETCHES.join(' and ')} ask somebody else's service` });
  if (file.path !== FILES) {
    const say = `${FILES} writes beside, renames in one move and deletes only what it is given by name`;
    for (const { node } of all) {
      if (node.type !== 'import_statement' || !FS.test(text(child(node, 'source')).slice(1, -1))) continue;
      const names = [...walk(node)].filter(({ node: one }) => one.type === 'import_specifier').map(({ node: one }) => one);
      if (!names.length) out.push({ line: node.line, message: `takes the whole module for files; name what you read. ${say}` });
      for (const one of names) if (!READS.test(text(child(one, 'name')))) out.push({ line: one.line, message: `changes files by itself with ${text(child(one, 'name'))}; ${say}` });
    }
  }
  for (const { node, parent } of all) {
    if (node.type === 'call_expression') {
      const first = child(node, 'arguments')?.children.find(({ named }) => named);
      if (/(^|\.)start$/.test(text(child(node, 'function'))) && CHANGES.test(text(first).slice(1, -1))) out.push({ line: node.line, message: `changes files by the program ${text(first)}; let ${FILES} do it` });
      if (file.path !== KEEPER && OPENS.test(text(child(node, 'function'))) && LINE_FILE.test(text(first))) out.push({ line: node.line, message: `opens the file of the line or of its lock; a program that opens the lock a second time loses it without an error. Ask ${KEEPER} for a copy` });
      if (!file.path.startsWith(SHELL_HERE) && SHELL.test(text(child(node, 'arguments'))) && TEXT.test(text(child(node, 'arguments')))) out.push({ line: node.line, message: 'gives a text to a shell; start the program itself with a list of arguments' });
    }
    if (['string', 'template_string'].includes(node.type) && ABSTRACT.test(text(node)) && !file.path.startsWith(TRAPS)) out.push({ line: node.line, message: 'names an abstract socket, which has neither a file nor rights, so every job may open it; use a path in a folder that is closed to others' });
    if (node.type === 'pair' && text(child(node, 'key')) === 'shell' && text(child(node, 'value')) !== 'false') out.push({ line: node.line, message: 'starts a shell; start the program itself with a list of arguments' });
    if (/identifier/.test(node.type) && ['getBuiltinModule', 'createRequire', 'binding', 'dlopen'].includes(text(node))) out.push({ line: node.line, message: `takes a module by ${text(node)}, where the law cannot see it; import it by its name` });
    if (/identifier/.test(node.type) && ['exec', 'execSync'].includes(text(node)) && parent?.type === 'import_specifier') out.push({ line: node.line, message: `uses ${text(node)}, which gives a text to a shell; start a program with a list of arguments` });
  }
  return out;
}
