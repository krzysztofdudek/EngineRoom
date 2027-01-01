// `lease`, as it is typed on this computer.
import { realpath } from 'node:fs/promises';
import { homedir, hostname, tmpdir, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { command, type Place } from '../apps/command.ts';
import { cardsOn } from '../code/adapters/cards/disk.ts';
import { foldersOf } from '../code/adapters/folder/git.ts';
import { endOf } from '../passage/adapters/end/wire.ts';
import { waitingOn } from '../run/adapters/starts/linux.ts';
import { waitingOnMac } from '../run/adapters/starts/macos-own.ts';
import { realChance } from '../shared/adapters/chance/node.ts';
import { clockThatRests } from '../shared/adapters/clock/macos.ts';
import { startsReceiver } from '../talk/adapters/here/installed.ts';
import { beganOnLinux, elsewhere, serviceOnLinux } from '../talk/adapters/here/linux.ts';
import { serviceOnMac, beganOnMac } from '../talk/adapters/here/macos.ts';
import { hereIn } from '../talk/adapters/here/socket.ts';
import { settingsAt } from '../talk/adapters/settings/file.ts';
import { keyFiles } from '../talk/adapters/keys/files.ts';
import { installedOnLinux } from '../words/adapters/installed/linux.ts';
import { installedOnMac } from '../words/adapters/installed/macos.ts';
import { resultOnDisk } from '../words/adapters/result/node.ts';
import { runsInPlace } from '../words/adapters/runs/node.ts';
import { terminalOn } from '../words/adapters/terminal/node.ts';

type WholePath = Place['home'];
/** The receiver outlives this command and serves others too, so nothing else of whoever typed first goes along: it may be a key. */
const GOES_ALONG = /^(HOME|PATH|USER|LOGNAME|SHELL|LANG|LANGUAGE|LC_[A-Z]+|TZ|TMPDIR|SSH_AUTH_SOCK|DOCKER_HOST|XDG_[A-Z_]+)$/;

const own = Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
const onMac = process.platform === 'darwin';
const real = async (path: string) => { try { return await realpath(path) as WholePath; } catch { /* What is not there has no other name. */ return path as WholePath; } };
function folder(): string {
  try { return process.cwd(); } catch { /* Somebody deleted it. Whoever looks there finds that out, and says so. */ return own.PWD ?? '/'; }
}
const home = await real(homedir());
const lease = `${home}/.oma/engine-room/config`;

const [account, worker] = [process.getuid?.() ?? 0, [process.execPath, fileURLToPath(new URL('worker.ts', import.meta.url)), `${home}/.oma/engine-room/cache/jobs`]];
const receiver = { ...await startsReceiver(fileURLToPath(new URL('receiver.ts', import.meta.url)), process.execPath), variables: Object.fromEntries(Object.entries(own).filter(([name]) => GOES_ALONG.test(name))) };
const [doors, fresh] = [`${home}/.oma/engine-room/data/doors`, () => realChance.key().slice(0, 12)];
const code = await command(process.argv.slice(2), {
  folder: folder() as WholePath, home, temporary: [...new Set(await Promise.all(['/tmp', tmpdir()].map(real)))],
  name: (hostname().split('.')[0] || 'this computer') as Place['name'], system: onMac ? 'macos' : 'linux', variables: own, memory: totalmem(),
}, {
  terminal: terminalOn({ out: process.stdout, err: process.stderr }, process, () => process.stdin), runs: runsInPlace, result: resultOnDisk, clock: clockThatRests(), chance: realChance,
  folder: foldersOf(`${home}/.oma/engine-room/cache` as WholePath, { PATH: own.PATH ?? '/usr/bin:/bin', HOME: home, ...own.XDG_CONFIG_HOME && { XDG_CONFIG_HOME: own.XDG_CONFIG_HOME } }),
  cards: (secrets) => cardsOn({ areas: [`${home}/.oma/areas`, `${home}/.config/areas`] as WholePath[], projects: `${lease}/projects` as WholePath, secrets }),
  settings: settingsAt(`${lease}/computer.json`), computers: settingsAt(`${lease}/computers.json`), moved: settingsAt(`${lease}/computers.made.json`), tuning: settingsAt(`${lease}/tuning.json`),
  installed: onMac ? installedOnMac({ home, account }) : installedOnLinux({ home, account, units: `${own.XDG_CONFIG_HOME || `${home}/.config`}/systemd/user` }),
  keys: keyFiles,
  queue: hereIn({ folder: `${home}/.oma/engine-room/data/queue`, endOf, began: onMac ? beganOnMac : beganOnLinux, own: process.pid }),
  receiver: hereIn({
    folder: `${home}/.oma/engine-room/data`, endOf, began: onMac ? beganOnMac : beganOnLinux, own: process.pid,
    receiver: onMac ? { ...receiver, service: serviceOnMac(home, { account }) } : { ...elsewhere(receiver, account), service: serviceOnLinux(home, { account, variables: receiver.variables }) },
    waits: { at: folder(), of: onMac ? waitingOnMac({ own, worker, folder: doors }) : waitingOn({ number: account, own, worker, folder: doors, fresh }) },
  }),
});
// A connection or an alarm that is still there would keep it.
process.exit(code);
