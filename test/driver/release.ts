// Makes a release as the installer looks for it: the archive for this kind of processor, and the file that says the version and the sums.
// Run on another kind with the same version and folder, it adds that one.
// On a Mac it makes the one for a Mac.
//   node test/driver/release.ts <version> <folder for the release> [<folder with the program>]
import '../node.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

/** What ships. Of Node the program itself and its licence, which lies beside it where Node is unpacked from its own archive. */
export function release(version: string, folder: string, from = '.', node = process.execPath, licence = join(dirname(process.execPath), '..', 'LICENSE'), arch: string = process.arch, system: 'linux' | 'macos' = process.platform === 'darwin' ? 'macos' : 'linux'): void {
  const it = mkdtempSync(join(tmpdir(), 'release-'));
  try {
    copyFileSync(node, join(it, 'node'));
    copyFileSync(licence, join(it, 'LICENSE of Node'));
    for (const one of ['src', 'package.json', 'LICENSE']) cpSync(join(from, one), join(it, one), { recursive: true });
    // `lease check` looks for each of these, so that nobody keeps a list by hand.
    const program = readdirSync(join(it, 'src'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => relative(it, join(one.parentPath, one.name)));
    writeFileSync(join(it, 'files'), [...program, 'package.json', ''].join('\n'));
    for (const one of ['.claude-plugin', 'plugin']) cpSync(join(from, one), join(it, 'marketplace', one), { recursive: true });
    const archive = `engine-room-${system}-${arch}.tar.gz`;
    mkdirSync(folder, { recursive: true });
    // The installer of a release fetches that release, so that one which is kept brings its own number again.
    const installer = join(from, 'install/install');
    if (existsSync(installer)) {
      const pinned = readFileSync(installer, 'utf8').replace(/^FROM=.*$/m, `FROM='https://github.com/krzysztofdudek/EngineRoom/releases/download/v${version}'`);
      // In the archive too: whoever takes Engine Room off needs no download.
      for (const place of [it, folder]) writeFileSync(join(place, 'install'), pinned);
    }
    // Each of the two is fetched by itself, before there is a program.
    if (existsSync(join(from, 'rented/begin'))) copyFileSync(join(from, 'rented/begin'), join(folder, 'begin'));
    const { status, stderr } = spawnSync('tar', ['-czf', join(folder, archive), '-C', it, '.'], { encoding: 'utf8', env: { ...process.env, COPYFILE_DISABLE: '1' } });
    if (status !== 0) throw new Error(stderr);
    const [head, file] = [`version ${version}`, join(folder, 'release')];
    const others = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
    const kept = others[0] === head ? others.slice(1).filter((line) => !line.endsWith(` ${archive}`)) : [];
    const sum = createHash('sha256').update(readFileSync(join(folder, archive))).digest('hex');
    writeFileSync(file, [head, ...kept, `${sum}  ${archive}`, ''].join('\n'));
  } finally { rmSync(it, { recursive: true }); }
}
if (import.meta.main) {
  const [version = '', folder = '', from = '.'] = process.argv.slice(2);
  release(version, resolve(folder), from);
}
