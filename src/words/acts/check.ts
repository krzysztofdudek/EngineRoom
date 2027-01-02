// Looks at what is installed on this computer, and starts, restarts and changes nothing.
import { isName, isWholePath, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import { knownFrom, lacksAddress, type KeyFiles, type Peek, type SettingsFile, type ToOwnQueue } from '../../talk/offers.ts';
import { readComputers, readMoved } from '../../line/offers.ts';
import { faultsIn, type FaultForm, type RentForm } from '../../telling/offers.ts';
import { changedSince, computersIn, type OfQueue, type RentHolds } from '../domain/computers.ts';
import { judged, type ComputerKey, type Found, type Unusable } from '../domain/check.ts';
import type { Check } from '../forms/check.ts';
import type { Installed } from '../ports/installed.ts';
import type { Fault } from '../../talk/offers.ts';

export type ToCheck = { readonly home: WholePath; readonly memory: number; readonly installed: Installed; readonly settings: SettingsFile; /** `computers.json` of the queue that is kept here, what the first start made it of, and `tuning.json`, which said it before. */ readonly computers: SettingsFile; readonly moved: SettingsFile; readonly tuning: SettingsFile; readonly keys: KeyFiles; readonly now: () => number; readonly receiver: Peek; readonly queue: ToOwnQueue };
/** `queue`: what is said of the computers, where the queue is kept here. `faults`, `number`, that of the receiver's program, and `unaddressed`, see `lacksAddress`, are for the lines that a person reads. */
export type Checked = { readonly form: Check; readonly faults: readonly Fault[]; readonly number: number | null; readonly unaddressed: boolean; readonly queue: OfQueue | null; /** When this was looked at. */ readonly now: number };

const UNUSABLE = { 'open-to-others': 'open-to-others', 'no-key': 'not-32-bytes', 'not-its-own': 'same-as-another', 'could not ask': 'unread' } as const satisfies Record<string, Unusable>;

async function keysOf(keys: KeyFiles, folder: WholePath): Promise<NonNullable<Found['keeps']>['computers']> {
  const found = await keys.all(folder);
  // No folder of keys, or nothing in it that could be one: nobody has been let in yet.
  if (found === 'absent' || found === 'no-key') return [];
  if (typeof found === 'string') return found;
  const all: ComputerKey[] = [...[...found.keys.keys()].filter(isName).map((name) => ({ name, usable: true, why: null })), ...found.wrong.map(({ name, why }) => ({ name, usable: false, why: UNUSABLE[why] }))];
  return all.toSorted((a, b) => a.name < b.name ? -1 : 1);
}

const DAY_MS = 86_400_000;
const parsed = (text: string): unknown => { try { return JSON.parse(text); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; } };
function rentHolds(own: Awaited<ReturnType<ToOwnQueue['rent']>> | null): RentHolds {
  const its = typeof own === 'object' && own && 'form' in own ? (parsed(new TextDecoder().decode(own.form)) as RentForm | undefined)?.rented : null;
  return { most: its?.wanted ?? null, day: its?.limit_day ?? null, month: its?.limit_month ?? null };
}
async function ofQueue({ computers, moved, tuning }: Pick<ToCheck, 'computers' | 'moved' | 'tuning'>, known: readonly Name[], runs: boolean, holds: RentHolds, now: number): Promise<OfQueue> {
  const [said, once, old] = [await computers.read(), await moved.read(), await tuning.read()];
  const made = typeof once === 'object' ? readMoved(parsed(once.text)) ?? null : null;
  const its = typeof said === 'object' ? readComputers(said.text, now) : null;
  return {
    stands: said === 'absent' ? said : its && 'tuned' in its ? computersIn(its, known, now, holds) : { unread: its && 'line' in its ? its.line : null },
    made, isNew: made !== null && now - made.at < DAY_MS, changed: made && typeof said === 'object' ? changedSince(made, said.text) : [], hasOld: typeof old === 'object', runs, now,
  };
}

export async function checked({ home, memory, installed, settings, computers, moved, tuning, keys, now, receiver, queue }: ToCheck): Promise<Checked> {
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
  const stands = kept === true ? await queue.status() : null;
  // A receiver on the same computer may bring what the queue says too.
  const inside = [...new Map([typeof stands === 'object' && stands && 'form' in stands ? stands.form : null, typeof peeked === 'object' ? peeked.status ?? null : null]
    .flatMap((form): readonly FaultForm[] => form ? faultsIn(parsed(new TextDecoder().decode(form))) : []).map((one) => [JSON.stringify([one.at, one.job, one.does]), one])).values()];
  const keeps = kept !== true ? null : { answers: own !== null && own !== 'nobody' && !(typeof own === 'object' && 'refused' in own && own.refused === 'connection-ended'), computers: await keysOf(keys, folder) };
  const wrong = judged({
    version, laid: typeof laid === 'object' ? 'whole' : laid, faults, services, keeps, inside,
    asks: key === null ? null : { key: typeof key === 'object' ? 'right' : key },
    receiver: typeof peeked === 'object' ? { version: running, trouble: peeked.trouble, queue: peeked.queue } : peeked,
  });
  const all = kept === 'could not ask' && !wrong.some(({ code }) => code === 'could-not-ask') ? [...wrong, { code: 'could-not-ask' as const, of: null }] : wrong;
  return { form: { version, receiver_version: running, whole: !all.length, wrong: all, computers: keeps && typeof keeps.computers === 'object' ? keeps.computers : null, ...inside.length && { faults: inside } }, faults, number, unaddressed, queue: keeps && await ofQueue({ computers, moved, tuning }, typeof keeps.computers === 'object' ? keeps.computers.map(({ name }) => name) : [], keeps.answers, rentHolds(own), now()), now: now() };
}
