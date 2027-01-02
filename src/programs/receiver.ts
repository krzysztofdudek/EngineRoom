// The receiver of this computer. A service keeps it, or the first command that finds none starts it with the word `until-idle`. It
// says on its output why it ends.
import { realpath } from 'node:fs/promises';
import { arch, homedir, hostname, tmpdir, totalmem } from 'node:os';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearing, receiverAt, tidying, type Place } from '../apps/receiver.ts';
import { cardsOn } from '../code/adapters/cards/disk.ts';
import { foldersOf } from '../code/adapters/folder/git.ts';
import { endOf } from '../passage/adapters/end/wire.ts';
import { heavyOnLinux } from '../guard/adapters/heavy/linux.ts';
import { heavyOnMac } from '../guard/adapters/heavy/macos.ts';
import { copiesIn } from '../run/adapters/copy/git.ts';
import { dockerOn } from '../run/adapters/docker/linux.ts';
import { noDocker } from '../run/adapters/docker/macos.ts';
import { programsOn } from '../run/adapters/programs/linux.ts';
import { programsOnMac } from '../run/adapters/programs/macos.ts';
import { startsOn } from '../run/adapters/starts/linux.ts';
import { startsOnMac } from '../run/adapters/starts/macos.ts';
import { caretakerAt } from '../shared/adapters/caretaker/loopback.ts';
import { realChance } from '../shared/adapters/chance/node.ts';
import { clockThatRests } from '../shared/adapters/clock/macos.ts';
import { realClock } from '../shared/adapters/clock/node.ts';
import { realDisk } from '../shared/adapters/disk/files.ts';
import { sqliteKeeper } from '../shared/adapters/keeper/sqlite.ts';
import { machineOn } from '../shared/adapters/machine/linux.ts';
import { machineOnMac } from '../shared/adapters/machine/macos.ts';
import { placeAt, shelfIn } from '../shared/adapters/shelf/files.ts';
import { beganOnLinux } from '../talk/adapters/here/linux.ts';
import { beganOnMac } from '../talk/adapters/here/macos.ts';
import { hereIn } from '../talk/adapters/here/socket.ts';
import { settingsAt } from '../talk/adapters/settings/file.ts';
import { keyFiles } from '../talk/adapters/keys/files.ts';
import { keyedWire } from '../talk/adapters/wire/tls.ts';
import { recordIn } from '../telling/adapters/record/files.ts';

type WholePath = Place['home'];
const real = async (path: string) => { try { return await realpath(path) as WholePath; } catch { /* What is not there has no other name. */ return path as WholePath; } };
const says = (some: object) => { process.stdout.write(`${JSON.stringify(some)}\n`); };
const ends = (why: string, exit: number): never => { says({ ends: why.replaceAll(' ', '-') }); process.exit(exit); };

const own = Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => value === undefined ? [] : [[name, value]]));
const home = await real(homedir());
const [lease, state, cache] = [`${home}/.oma/engine-room/config`, `${home}/.oma/engine-room/data`, `${home}/.oma/engine-room/cache`];
const [jobs, doors] = [`${cache}/jobs`, `${state}/doors`];

/** Why the queue cannot be asked with the key that lies here. It is said once, and again when it changes. */
let wrongKey: string | null = null;

for (const folder of [state, doors, cache, jobs]) await placeAt(folder);
const onMac = process.platform === 'darwin';
const [LEAVES, words] = ['until-idle', process.argv.slice(2)];
const clock = onMac ? clockThatRests() : realClock;
const searches = { PATH: own.PATH ?? '/usr/bin:/bin', HOME: home };
const person = {
  number: process.getuid?.() ?? 0, own, worker: [process.execPath, fileURLToPath(new URL('worker.ts', import.meta.url)), jobs], folder: doors, endOf,
  fresh: () => realChance.key().slice(0, 12),
};
const system = onMac ? {
  machine: machineOnMac(jobs, searches, clock), began: beganOnMac, programs: programsOnMac(jobs, clock), docker: noDocker, heavy: heavyOnMac(clock),
  // On a Mac another beginning for the names of its services comes as a word of its own.
  starts: startsOnMac({ ...person, clock, log: `${state}/workers.log`, kind: words.find((word) => word !== LEAVES) ?? 'engine-room.worker' }),
} : { machine: machineOn(jobs, searches, clock), began: beganOnLinux, starts: startsOn(person), programs: programsOn(jobs, clock), docker: dockerOn(jobs, clock, own), heavy: heavyOnLinux() };
// The workers live on, and the next receiver takes them up.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => ends('closed', 0));
const why = await receiverAt({
  name: (hostname().split('.')[0] || 'this computer') as Place['name'], system: onMac ? 'macos' : 'linux', arm: arch() === 'arm64', home, memory: totalmem(),
  temporary: [...new Set(await Promise.all(['/tmp', tmpdir()].map(real)))],
}, {
  clock, chance: realChance, disk: realDisk, shelf: shelfIn(`${state}/output`), keeper: sqliteKeeper(`${state}/line` as WholePath),
  machine: system.machine, caretaker: caretakerAt(`${home}/.oma/caretaker/config/settings.json`), record: recordIn(`${state}/record`), leaves: words.includes(LEAVES), results: `${cache}/results` as WholePath, settings: settingsAt(`${lease}/computer.json`),
  folder: foldersOf(cache as WholePath, { ...searches, ...own.XDG_CONFIG_HOME && { XDG_CONFIG_HOME: own.XDG_CONFIG_HOME } }),
  cards: (secrets) => cardsOn({ areas: [`${home}/.oma/areas`, `${home}/.config/areas`] as WholePath[], projects: `${lease}/projects` as WholePath, secrets }),
  wire: ({ host, port, key_file }, name) => keyedWire({
    host, port, endOf, chance: realChance,
    async own() {
      const key = key_file === null ? 'absent' : await keyFiles.one(key_file);
      const why = typeof key === 'string' ? key : null;
      if (why !== wrongKey) { wrongKey = why; says({ key: why === null ? 'right' : why.replaceAll(' ', '-') }); }
      return typeof key === 'string' ? key : { name, key };
    },
  }),
  faults: (error) => says({ guard: 'fault', why: error instanceof Error ? error.stack ?? error.message : String(error) }),
  meets: (fault) => says({ fault }), release: basename(fileURLToPath(new URL('../..', import.meta.url))) as Place['name'],
  docker: system.docker, heavy: system.heavy, clears: clearing({ copy: copiesIn(jobs, clock), docker: system.docker, programs: system.programs, clock }),
  tidiesCopies: tidying({ copy: copiesIn(jobs, clock), docker: system.docker, programs: system.programs, clock }),
  here: hereIn({ folder: state, endOf, began: system.began, own: process.pid }),
  starts: system.starts,
});
ends(why, why === 'new-settings' || why === 'idle' ? 0 : 1);
