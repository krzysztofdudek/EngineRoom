// Looks at what is installed on this computer, and starts, restarts and changes nothing.
import { isName, isWholePath, type WholePath } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import { knownFrom, lacksAddress, type KeyFiles, type Peek, type SettingsFile, type ToOwnQueue } from '../../talk/offers.ts';
import { goneIn, idleLimits, type Gone, type Limit } from '../../line/offers.ts';
import { judged, type ComputerKey, type Found, type Unusable } from '../domain/check.ts';
import type { Check } from '../forms/check.ts';
import type { Installed } from '../ports/installed.ts';
import type { Fault } from '../../talk/offers.ts';

export type ToCheck = { readonly home: WholePath; readonly memory: number; readonly installed: Installed; readonly settings: SettingsFile; /** `tuning.json` of the queue that is kept here. */ readonly tuning: SettingsFile; readonly keys: KeyFiles; readonly now: () => number; readonly receiver: Peek; readonly queue: ToOwnQueue };
/** `gone`: the fields of the tuning that have no meaning any more. `idle`: its limits that say nothing, because what is really used decides wherever they stand. `faults`, `number`, that of the receiver's program, and `unaddressed`, see `lacksAddress`, are for the lines that a person reads. */
export type Checked = { readonly form: Check; readonly faults: readonly Fault[]; readonly number: number | null; readonly unaddressed: boolean; readonly gone: readonly Gone[]; readonly idle: readonly Limit[] };

const UNUSABLE = { 'open-to-others': 'open-to-others', 'no-key': 'not-32-bytes', 'not-its-own': 'same-as-another', 'could not ask': 'unread' } as const satisfies Record<string, Unusable>;

async function computers(keys: KeyFiles, folder: WholePath): Promise<NonNullable<Found['keeps']>['computers']> {
  const found = await keys.all(folder);
  // No folder of keys, or nothing in it that could be one: nobody has been let in yet.
  if (found === 'absent' || found === 'no-key') return [];
  if (typeof found === 'string') return found;
  const all: ComputerKey[] = [...[...found.keys.keys()].filter(isName).map((name) => ({ name, usable: true, why: null })), ...found.wrong.map(({ name, why }) => ({ name, usable: false, why: UNUSABLE[why] }))];
  return all.toSorted((a, b) => a.name < b.name ? -1 : 1);
}

const NONE = { gone: [], idle: [] } as const;
/** Whether the file is right is for the queue to say, in `lease status`. */
async function without(tuning: SettingsFile, now: number): Promise<Pick<Checked, 'gone' | 'idle'>> {
  const said = await tuning.read();
  if (typeof said === 'string') return NONE;
  try { const some: unknown = JSON.parse(said.text); return { gone: goneIn(some), idle: idleLimits(some, now) }; } catch (error) { if (error instanceof SyntaxError) return NONE; throw error; }
}

export async function checked({ home, memory, installed, settings, tuning, keys, now, receiver, queue }: ToCheck): Promise<Checked> {
  const said = await settings.read();
  const { settings: its, faults } = knownFrom(said, home, memory);
  const unaddressed = typeof said === 'object' && lacksAddress(said.text);
  const laid = await installed.laid();
  const kept = await installed.keepsQueue();
  const { server } = its;
  const key = !server ? null : server.key_file === null ? 'absent' as const : await keys.one(server.key_file);
  const services = { receiver: server ? await installed.service('receiver') : null, queue: kept === false ? null : await installed.service('queue') };
  const peeked = await receiver(server !== null);
  const number = typeof peeked === 'object' ? peeked.number : null;
  const running = number === null ? null : await installed.versionOf(number);
  const version = typeof laid === 'object' ? laid.version : null;
  const folder = `${home}/.oma/engine-room/config/keys`;
  if (!isWholePath(folder)) throw fault('the home is no whole path');
  const own = kept === true ? await queue.rent(null) : null;
  const keeps = kept !== true ? null : { answers: own !== null && own !== 'nobody' && !(typeof own === 'object' && 'refused' in own && own.refused === 'connection-ended'), computers: await computers(keys, folder) };
  const wrong = judged({
    version, laid: typeof laid === 'object' ? 'whole' : laid, faults, services, keeps,
    asks: key === null ? null : { key: typeof key === 'object' ? 'right' : key },
    receiver: typeof peeked === 'object' ? { version: running, trouble: peeked.trouble, queue: peeked.queue } : peeked,
  });
  const all = kept === 'could not ask' && !wrong.some(({ code }) => code === 'could-not-ask') ? [...wrong, { code: 'could-not-ask' as const, of: null }] : wrong;
  return { form: { version, receiver_version: running, whole: !all.length, wrong: all, computers: keeps && typeof keeps.computers === 'object' ? keeps.computers : null }, faults, number, unaddressed, ...kept === true ? await without(tuning, now()) : NONE };
}
