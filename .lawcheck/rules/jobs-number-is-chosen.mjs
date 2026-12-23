// The first number that Linux gives away, 1000, is also the usual user of images: a container of the person's under it could be
// ended by a job. The first range for containers, 100000, may be another account's. So a function picks both.
import { NUMBERS } from './lib/project.mjs';
import { child, textIn, walk } from './lib/tree.mjs';

const MAKES = /(^|[\s'"`/])(useradd|adduser|sysadminctl)(?=['"`\s])/;
const CHANGES = /(^|[\s'"`/])(useradd|adduser|sysadminctl|usermod|dscl)(?=['"`\s])/;
const SAYS = /['"`\s](--uid|-u|-UID)(['"`\s,=]|$)/;
const BY_HAND = /['"`\s](--uid|-u|-UID|UniqueID|--add-sub[ug]ids)['"`]?[\s,=]+['"`]?\d/;

const judged = (text, line) => [
  MAKES.test(text) && !SAYS.test(text) && { line, message: `makes an account without saying its number, so the system gives away the first free one, often 1000; take it from ${NUMBERS}` },
  CHANGES.test(text) && BY_HAND.test(text) && { line, message: `writes a number for the jobs' account by hand; ${NUMBERS} picks one that no account and no container on this computer uses` },
].filter(Boolean);

export async function check({ files: [file] }) {
  if (!file.path.endsWith('.ts')) return file.lines.flatMap((line, index) => judged(line.replace(/(^|\s)#.*$/, ''), index + 1));
  const { root } = await file.tree();
  const text = textIn(file);
  return [...walk(root)].filter(({ node }) => node.type === 'call_expression').flatMap(({ node }) => judged(text(child(node, 'arguments')), node.line));
}
