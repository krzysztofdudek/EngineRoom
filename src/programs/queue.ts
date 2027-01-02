// Keeps the queue on this computer. It says on its output where its door hangs, and at its end why it ends, each as a line of JSON.
import { realpath } from 'node:fs/promises';
import { homedir, hostname, tmpdir } from 'node:os';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { queue, startsWith } from '../apps/queue.ts';
import { cardsOn } from '../code/adapters/cards/disk.ts';
import { foldersOf } from '../code/adapters/folder/git.ts';
import { endOf } from '../passage/adapters/end/wire.ts';
import { pictureIn, rentingAt } from '../rent/adapters/renting/service.ts';
import { serviceKeyAt } from '../rent/adapters/service-key/file.ts';
import { waysBySsh } from '../rent/adapters/renting/ssh.ts';
import { realChance } from '../shared/adapters/chance/node.ts';
import { realClock } from '../shared/adapters/clock/node.ts';
import { clockThatRests } from '../shared/adapters/clock/macos.ts';
import { sqliteKeeper } from '../shared/adapters/keeper/sqlite.ts';
import { placeAt, shelfIn } from '../shared/adapters/shelf/files.ts';
import { storesIn } from '../shared/adapters/store/git.ts';
import { beganOnLinux } from '../talk/adapters/here/linux.ts';
import { beganOnMac } from '../talk/adapters/here/macos.ts';
import { hereIn } from '../talk/adapters/here/socket.ts';
import { settingsAt } from '../talk/adapters/settings/file.ts';
import { keyFiles } from '../talk/adapters/keys/files.ts';
import { keyedWire } from '../talk/adapters/wire/tls.ts';
import { recordIn } from '../telling/adapters/record/files.ts';

type Code = Parameters<typeof queue>[0]['code'];
type WholePath = Code['here']['home'];
const real = async (path: string) => { try { return await realpath(path) as WholePath; } catch { /* What is not there has no other name. */ return path as WholePath; } };
const says = (some: object) => { process.stdout.write(`${JSON.stringify(some)}\n`); };
/** Whatever has to end with this program. */
let closes = () => {};
const ends = (why: string, exit: number): never => { closes(); says({ ends: why.replaceAll(' ', '-') }); process.exit(exit); };

const home = await real(homedir());
/** The folder of a version is named by its number. */
const program = fileURLToPath(new URL('../..', import.meta.url));
const starts = startsWith(process.argv.slice(2), home, hostname());
if (typeof starts === 'string') ends(starts, 2);
else {
  const { folder, line, tuning, computers, moved, computer, keys_in, service_key, host, port, system } = starts;
  await placeAt(folder);
  const clock = process.platform === 'darwin' ? clockThatRests() : realClock;
  const store = await storesIn(`${folder}/code`, clock);
  const [areas, projects] = [[`${home}/.oma/areas`, `${home}/.config/areas`] as WholePath[], `${home}/.oma/engine-room/config/projects` as WholePath];
  const code: Code = {
    folder: foldersOf(`${home}/.oma/engine-room/cache` as WholePath, { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, ...process.env.XDG_CONFIG_HOME && { XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME } }),
    cards: (secrets) => cardsOn({ areas, projects, secrets }),
    here: { name: system, system: process.platform === 'darwin' ? 'macos' : 'linux', several: true, home, temporary: [...new Set(await Promise.all(['/tmp', tmpdir()].map(real)))] },
  };
  const ways = waysBySsh({ at: `${folder}/ways`, door: { host, port } });
  closes = ways.close;
  const held = store === 'no git' ? store : await queue({
    renting: (key) => rentingAt({ key, clock, starts_from: pictureIn(`${home}/.oma/engine-room/config/rented-from`), release: basename(program), ways }),
    service_key: serviceKeyAt(service_key), tuning: settingsAt(tuning), computers: settingsAt(computers), moved: settingsAt(moved), says, computer: settingsAt(computer), keys: keyFiles, keys_in, clock, chance: realChance, release: basename(program) as Code['here']['name'], keeper: sqliteKeeper(line), shelf: shelfIn(`${folder}/shelf`), store, code, record: recordIn(`${folder}/record`),
    here: hereIn({ folder, endOf, began: process.platform === 'darwin' ? beganOnMac : beganOnLinux, own: process.pid }),
    wire: keyedWire({ host, port, endOf, chance: realChance, hangs: (at) => says({ hangs: at }) }),
  });
  if (typeof held === 'string') ends(held, 1);
  else {
    says({ answers: held.computers, wrong: held.wrong });
    for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => void held.close().then(() => ends('closed', 0)));
    ends(await held.over, 1);
  }
}
