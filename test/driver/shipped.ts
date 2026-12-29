// How the tests start the programs that ship: each is the file that ships, in Node, and only its start and its clock are faster.
import { writeFileSync } from 'node:fs';
import { getCompileCacheDir } from 'node:module';
import { dirname } from 'node:path';

const dir = getCompileCacheDir();
/** Node lays a folder of its version into the one that it was given. */
const MODULES = dir ? dirname(dir) : '';
const before = (faster: number, itself: string) => `--import=${new URL('faster.ts', import.meta.url)}?${[String(faster), MODULES, itself].map(encodeURIComponent).join('&')}`;

/** The words that stand before the file of such a program. */
export const nodeWith = (faster = 1): readonly [string, string] => [process.execPath, before(faster, '')];
/** Lays a Node at that path whose programs start each other in the same way. */
export function laysNode(path: string, faster = 1): string {
  writeFileSync(path, `#!/bin/sh\nexec '${process.execPath}' '${before(faster, path)}' "$@"\n`, { mode: 0o755 });
  return path;
}
