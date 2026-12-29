import { access } from 'node:fs/promises';
import { join } from 'node:path';

const isThere = (path: string) => access(path).then(() => true, () => false);
/**
 * What starts a receiver that goes when nobody needs it. An old command can wait for hours, and the version may have changed since. So
 * it leaves to the script of the installer which one begins, and only a command that nobody has installed starts the one beside it.
 */
export async function startsReceiver(beside: string, node: string): Promise<{ readonly program: string; readonly args: readonly string[] }> {
  const root = join(beside, '..', '..', '..', '..');
  return await isThere(join(root, 'start')) && await isThere(join(root, 'current')) ? { program: join(root, 'start'), args: ['receiver', 'until-idle'] } : { program: node, args: [beside, 'until-idle'] };
}
