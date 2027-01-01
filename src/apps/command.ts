// The command `lease`. It says what came of the words, and leaves the exit code to whoever started it.
import { codeOf, type Around } from '../code/offers.ts';
import type { Name, WholePath } from '../shared/domain/texts.ts';
import type { Chance } from '../shared/ports/chance.ts';
import type { Clock } from '../shared/ports/clock.ts';
import { knownFrom, peeksAt, seesEnded, toOwnQueue, toReceiver, withoutQueue, type Here, type KeyFiles, type SettingsFile } from '../talk/offers.ts';
import { checked, heldLines, lease, ownOf, say, showing, typedPath, type Installed, type ResultFile, type Runs, type Terminal } from '../words/offers.ts';

export type Ports = {
  readonly terminal: Terminal; readonly runs: Runs; readonly result: ResultFile; readonly clock: Clock; readonly chance: Chance; readonly folder: Around['folder'];
  /** The cards of this computer, for the files whose values are secret. */
  cards(secrets: readonly WholePath[]): Around['cards'];
  readonly receiver: Here; /** The door of the queue, where this account keeps one here. */ readonly queue: Here; readonly settings: SettingsFile; /** See `checked`. */ readonly computers: SettingsFile; readonly moved: SettingsFile; readonly tuning: SettingsFile;
  readonly installed: Installed; readonly keys: KeyFiles;
};
/** Where somebody types, and what the system says of itself. */
export type Place = {
  readonly folder: WholePath; readonly home: WholePath; readonly temporary: readonly WholePath[]; readonly name: Name; readonly system: 'linux' | 'macos';
  readonly variables: Readonly<Record<string, string>>;
  /** All that this computer has, in bytes. */
  readonly memory: number;
};

export async function command(words: readonly string[], place: Place, { terminal, runs, result, clock, chance, folder, cards, receiver, queue, settings, computers, moved, tuning, installed, keys }: Ports): Promise<number> {
  const { home, temporary, system, memory } = place;
  const { settings: its, faults, unsure } = knownFrom(await settings.read(), home, memory);
  // Whoever cannot read which queue there is must not think that there is none.
  const several = unsure !== null || its.server !== null;
  const gives_cores = its.cores !== 0;
  const name = its.name ?? place.name;
  // Without the list of files whose values are secret, nobody can say that the code holds none of them.
  const isOpen = faults.every(({ field }) => field !== null && field !== 'secret_files');
  const mine: Around['cards'] = isOpen ? cards(its.secret_files) : { ...cards([]), values: async () => 'could not ask' };
  const key_file = its.server?.key_file ?? null;
  const own = ownOf(place.variables, place.folder);
  return lease(words, {
    terminal, runs, result, clock, chance, speaks: { say, showing, heldLines }, folder: place.folder, own, agent: own.session === null ? null : folder.sum(`agent ${own.session}`), who: its.who,
    mine: { name: several ? name : null, lone: !several, system, key: key_file && typedPath(key_file, home) }, faults,
    code: codeOf({ folder, cards: mine, clock, chance, here: { name, system, several, gives_cores, home, temporary } }),
    receiver: toReceiver(receiver, clock), seesEnded: seesEnded(receiver, clock), queue: toOwnQueue(queue, clock),
    check: () => checked({ home, memory, installed, settings, computers, moved, tuning, keys, now: () => clock.now(), receiver: peeksAt(receiver, clock), queue: toOwnQueue(queue, clock) }),
    async forgetsQueue() {
      const said = await settings.read();
      if (said === 'absent') return 'kept';
      const next = said === 'could not ask' ? undefined : withoutQueue(said.text);
      return next === undefined ? 'could not ask' : settings.write(next);
    },
  });
}
