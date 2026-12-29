import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedInstalled } from '../../../sim/ports/words/installed.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isName } from '../../../src/shared/domain/texts.ts';
import { installedOnLinux } from '../../../src/words/adapters/installed/linux.ts';
import { installedOnMac } from '../../../src/words/adapters/installed/macos.ts';
import type { Installed } from '../../../src/words/offers.ts';
import { NOT_REAL } from '../../driver/real.ts';

type System = 'linux' | 'macos';
type Lies = {
  readonly installed: Installed;
  lays(version: string, whole: boolean): Promise<void>;
  serves(which: 'receiver' | 'queue', runs: boolean, ofThisHome?: boolean): Promise<void>;
  /** Starts a receiver of that version, and says its number. */
  runs(version: string): Promise<number>;
};
function contract(side: string, open: (t: TestContext) => Promise<Lies>, skip: string | false = false, how = '') {
  test(`${side} installed: ${how}nothing laid, a whole version and one that is not all there are three answers`, { skip }, async (t) => {
    const { installed, lays } = await open(t);
    assert.deepEqual([await installed.laid(), await installed.service('receiver'), await installed.service('queue'), await installed.keepsQueue()], ['absent', 'absent', 'absent', false]);
    await lays('1.0.0', true);
    assert.deepEqual(await installed.laid(), { version: '1.0.0' });
    await lays('1.1.0', false);
    assert.equal(await installed.laid(), 'incomplete');
  });
  test(`${side} installed: ${how}a service of this home runs or does not, and one of another home is none`, { skip }, async (t) => {
    const { installed, serves } = await open(t);
    await serves('receiver', true);
    await serves('queue', false);
    assert.deepEqual([await installed.service('receiver'), await installed.service('queue'), await installed.keepsQueue()], ['runs', 'stopped', true]);
    await serves('receiver', true, false);
    assert.equal(await installed.service('receiver'), 'absent');
  });
  test(`${side} installed: ${how}the version of a receiver is told by its number, and of no other program`, { skip }, async (t) => {
    const { installed, runs } = await open(t);
    assert.equal(await installed.versionOf(await runs('1.2.0')), '1.2.0');
    assert.equal(await installed.versionOf(process.pid), null);
  });
}

contract('simulated', async () => {
  const invented = inventedInstalled();
  const { is } = invented;
  return {
    installed: invented,
    async lays(version, whole) { is.laid = whole ? { version: given(isName, version) } : 'incomplete'; },
    async serves(which, runs, ofThisHome = true) { is[which] = ofThisHome ? runs ? 'runs' : 'stopped' : 'absent'; if (which === 'queue') is.keeps = true; },
    async runs(version) { is.runs.set(7, given(isName, version)); return 7; },
  };
});

async function real(t: TestContext, system: System): Promise<Lies & { readonly home: string }> {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'installed-')));
  t.after(() => rm(home, { recursive: true }));
  const root = join(home, '.oma/engine-room/program');
  const put = async (path: string, text: string, mode = 0o644) => { await mkdir(dirname(path), { recursive: true }); await writeFile(path, text); await chmod(path, mode); };
  const running = new Map<string, boolean>();
  /** The stand-in of the system reads how each service stands. */
  const says = () => put(join(home, 'stands'), [...running].map(([name, runs]) => `${name} ${runs ? 'runs' : 'stopped'}`).join('\n'));
  await says();
  await put(join(home, 'systemctl'), `#!/bin/sh\ngrep -qx "\${4%.service} runs" '${home}/stands' || exit 3\n`, 0o755);
  await put(join(home, 'launchctl'), `#!/bin/sh\nname=\${2##*/}\ngrep -qx "$name runs" '${home}/stands' && { printf '\\tpid = 7\\n'; exit 0; }\nexit 113\n`, 0o755);
  await put(join(home, 'ps'), `#!/bin/sh\ntr '\\0' ' ' </proc/$4/cmdline 2>/dev/null || exec /bin/ps "$@"\n`, 0o755);
  const units = join(home, system === 'linux' ? '.config/systemd/user' : 'Library/LaunchAgents');
  return {
    home,
    installed: system === 'linux' ? installedOnLinux({ home, account: 1000, units, systemctl: join(home, 'systemctl') })
      : installedOnMac({ home, account: 1000, launchctl: join(home, 'launchctl'), ...process.platform === 'linux' && { ps: join(home, 'ps') } }),
    async lays(version, whole) {
      const programs = ['src/programs/command.ts', 'src/programs/queue.ts'];
      for (const name of [`${version}/node`, ...(whole ? programs : programs.slice(1)).map((one) => `${version}/${one}`), 'start', 'lease']) await put(join(root, name), '');
      await put(join(root, version, 'files'), `${programs.join('\n')}\n`);
      await mkdir(join(home, '.local/bin'), { recursive: true });
      await rm(join(home, '.local/bin/lease'), { force: true });
      await symlink(join(root, 'lease'), join(home, '.local/bin/lease'));
      await rm(join(root, 'current'), { force: true });
      await symlink(version, join(root, 'current'));
    },
    async serves(which, runs, ofThisHome = true) {
      const from = ofThisHome ? root : '/home/carol/.oma/engine-room/program';
      await put(join(units, `engine-room.${which}.${system === 'linux' ? 'service' : 'plist'}`), `exec '${from}/start' ${which}\n`);
      running.set(`engine-room.${which}`, runs);
      await says();
    },
    async runs(version) {
      const child = spawn(process.execPath, ['-e', 'process.stdin.resume()', join(root, version, 'src/programs/receiver.ts')], { stdio: ['pipe', 'ignore', 'ignore'] });
      t.after(() => { child.kill(); });
      await new Promise((resolve) => { child.once('spawn', resolve); });
      return child.pid ?? 0;
    },
  };
}
const HERE: System = process.platform === 'darwin' ? 'macos' : 'linux';
for (const system of ['linux', 'macos'] as const) test(`real installed: ${system}: a file of the program or the command that is gone leaves it incomplete, and a command of somebody else does not`, { skip: NOT_REAL || (HERE === 'macos' && system === 'linux' && 'not here') }, async (t) => {
  const { installed, lays, home } = await real(t, system);
  const at = (name: string) => join(home, name);
  const [root, command] = ['.oma/engine-room/program', at('.local/bin/lease')];
  for (const gone of [`${root}/1.0.0/src/programs/queue.ts`, `${root}/1.0.0/files`]) {
    await lays('1.0.0', true);
    await rm(at(gone));
    assert.equal(await installed.laid(), 'incomplete', gone);
  }
  await lays('1.0.0', true);
  await rm(command);
  assert.equal(await installed.laid(), 'incomplete', 'no command');
  await writeFile(command, 'somebody else');
  assert.deepEqual(await installed.laid(), { version: '1.0.0' });
  await rm(command);
  await symlink(at('elsewhere'), command);
  assert.deepEqual(await installed.laid(), { version: '1.0.0' });
});

contract('real', (t) => real(t, HERE), NOT_REAL);
// Linux has what the way of a Mac needs, with stand-ins in the place of what only a Mac has.
contract('real', (t) => real(t, 'macos'), NOT_REAL || (HERE === 'macos' && 'run above'), 'on a Mac, ');
