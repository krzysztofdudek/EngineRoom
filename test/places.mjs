// Whether a planted fault still finds its place. Code moves on, and a fault that plants nothing proves nothing.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Says what is gone, or nothing. */
export function lostIn(folder, { at, swap, tests }) {
  if (!existsSync(join(folder, at))) return `there is no ${at}`;
  if (readFileSync(join(folder, at), 'utf8').split(swap[0]).length !== 2) return `its text does not stand once in ${at}`;
  const gone = tests.find((path) => !existsSync(join(folder, path)));
  return gone && `there is no ${gone} to notice it`;
}
