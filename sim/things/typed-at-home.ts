// The whole command `lease` on the invented computer of Alice: her folders, her cards, her settings, and a receiver behind a door.
import { inventedKeys } from '../ports/talk/keys.ts';
import { inventedInstalled } from '../ports/words/installed.ts';
import { command } from '../../src/apps/command.ts';
import { isWholePath, type WholePath } from '../../src/shared/domain/texts.ts';
import type { Clock } from '../../src/shared/ports/clock.ts';
import { openHere, type HandIn, type Here } from '../../src/talk/offers.ts';
import { settled } from '../pace.ts';
import { cardsIn } from '../ports/code/cards.ts';
import { folderOn } from '../ports/code/folder.ts';
import { keysFrom } from '../ports/shared/chance.ts';
import { inventedDoorway } from '../ports/talk/here.ts';
import { inventedSettings } from '../ports/talk/settings.ts';
import { inventedResults } from '../ports/words/result.ts';
import { inventedRuns, type Does, type Tells } from '../ports/words/runs.ts';
import { inventedTerminal, type Screen } from '../ports/words/terminal.ts';
import { given } from '../worlds/one-job.ts';
import { chanceOf } from './chance.ts';
import { inventedClock, type Clock as World } from './clock.ts';
import type { Person } from './person.ts';
import { playing, receivingDisk, type Play } from './talking.ts';
import { nameOf, onDay } from './typing.ts';

const path = (text: string): WholePath => given(isWholePath, text);
export const HOME = '/home/alice';
export type AtHome = {
  readonly person: Person; readonly folder: string;
  /** `~/.oma/engine-room/config/computer.json`. */
  readonly computer?: string | 'absent' | 'could not ask';
  /** `~/.oma/engine-room/config/tuning.json`, `computers.json` and `computers.made.json`. */
  readonly tuning?: string | 'absent' | 'could not ask'; readonly computers?: string | 'absent' | 'could not ask'; readonly moved?: string | 'absent' | 'could not ask';
  readonly variables?: Readonly<Record<string, string>>;
  /** What the receiver says of each job. Without it nobody comes to the door. */
  readonly play?: Play;
  readonly does?: Does;
  /** What a program says that is asked who types. */
  readonly tells?: Tells;
  /** Keeps a queue on this computer, and gives the door of it. */
  readonly keeps?: (world: World) => Promise<Here>;
  /** What a person types where nobody sees it. */
  readonly keys?: readonly string[];
};
export type AtHomeCame = { readonly exit: number; readonly screen: Screen; readonly jobs: readonly HandIn[]; readonly ran: readonly (readonly string[])[]; readonly results: ReadonlyMap<string, string>; readonly computer: string; readonly asked: readonly (readonly string[])[] };

export async function typesAtHome(line: readonly string[], { person, folder, computer = 'absent', tuning = 'absent', computers = 'absent', moved = 'absent', variables = {}, play, does, tells, keeps, keys = [] }: AtHome): Promise<AtHomeCame> {
  const world = inventedClock();
  const clock: Clock = { now: () => onDay('10:12') + world.now(), awake: world.now, ring: (after, what) => world.ring(world.now() + after, what) };
  const [screen, disk, runs, result] = [inventedTerminal(), receivingDisk(), inventedRuns(() => does, () => tells ?? 'could not ask'), inventedResults()];
  const doorway = inventedDoorway({ clock: world, starts: (holder) => { if (play) void openHere(doorway.receiver(holder), clock, playing(world, play, disk, nameOf('412'))); } });
  for (const key of keys) screen.types(key);
  let lies = computer;
  const queue = keeps ? await keeps(world) : inventedDoorway({ clock: world }).command;
  const all = command(line, { folder: path(folder), home: path(HOME), temporary: [path('/tmp')], name: nameOf('heron'), system: 'linux', variables, memory: 32 * 2 ** 30 }, {
    terminal: screen, runs, result, clock, chance: keysFrom(chanceOf(7)), folder: folderOn(person), settings: inventedSettings(() => lies, (text) => { lies = text; }), computers: inventedSettings(() => computers), moved: inventedSettings(() => moved), tuning: inventedSettings(() => tuning), receiver: doorway.command, queue, installed: inventedInstalled(), keys: inventedKeys(new Map()),
    cards: (secrets) => cardsIn(person, { areas: [`${HOME}/.oma/areas`, `${HOME}/.config/areas`], projects: `${HOME}/.oma/engine-room/config/projects`, secrets }),
  });
  const came: { exit?: number; fault?: unknown } = {};
  all.then((exit) => { came.exit = exit; }, (fault: unknown) => { came.fault = fault; });
  for (;;) {
    await settled();
    if ('fault' in came) throw came.fault;
    if (came.exit !== undefined) return { exit: came.exit, screen, jobs: disk.jobs, ran: runs.started, results: result.lies, computer: lies, asked: runs.asked };
    if (!world.next()) throw new Error(`nothing goes on any more\n${screen.shown}`);
  }
}
