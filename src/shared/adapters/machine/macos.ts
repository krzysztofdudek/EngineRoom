import { statfs } from 'node:fs/promises';
import { cpus, loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import { start, startAsking } from '../../../careful/programs.ts';
import { heldOnMac, isHotOnMac, isShortOnMac, isSpentOnMac, type Pages } from '../../domain/mac.ts';
import { untouchedOf, type Seat } from '../../domain/presence.ts';
import type { Clock } from '../../ports/clock.ts';
import type { Machine, Now } from '../../ports/machine.ts';
import { programsFor } from './programs.ts';

/** `-I` and `-S` keep away whatever the person has set for their own Python. */
const [PYTHON, ALONE] = ['/usr/bin/python3', ['-I', '-S']];
const [ASKS, CARD] = [fileURLToPath(new URL('macos.py', import.meta.url)), fileURLToPath(new URL('macos-card.py', import.meta.url))];
/** So long it may take to answer. A Mac that is out of breath needs seconds for it. */
const ANSWERS = 10_000;
/** So long a look at the memory alone waits. The helper itself has longer, because one that is ended would have to start anew just then. */
const [WAITS_FOR_ROOM, ANSWERS_ROOM] = [5_000, 30_000];
/** An answer that came after its look had gone serves the next one, when it is no older than this. */
const STILL_TRUE = 10_000;
/** A card that is broken can keep whoever asks for it waiting. Only the first look waits for it a little, and one that said nothing for so long is asked anew. */
const [FIRST, CARD_MOST] = [1_000, 60_000];
type Said = { readonly memory: number; readonly pages: Pages; readonly short: number; readonly battery: boolean; readonly heat: number; readonly state: number | null; readonly inside: Now['inside']; readonly seat: Seat | null };

/** What this computer does not have yet, such as the folder of the jobs, has no disk. */
async function freeAt(folder: string): Promise<number | null> {
  try { const { bavail, bsize } = await statfs(folder); return bavail * bsize; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
}

/** `folder`: where the jobs lie. `own`: the variables with which a job looks for its programs. */
export function machineOnMac(folder: string, own: { readonly PATH: string; readonly HOME: string }, { ring, now }: Pick<Clock, 'ring' | 'now'>, python: string = PYTHON): Machine {
  const ask = startAsking(python, [...ALONE, ASKS], ANSWERS, ring);
  // A program of its own: the other one answers one question after the other, and may wait for seconds with one of them.
  const asksRoom = startAsking(python, [...ALONE, ASKS], ANSWERS_ROOM, ring);
  let answer: Promise<{ readonly text: string | undefined; readonly at: number }> | undefined;
  /** It stays until a look has taken it. */
  async function roomSaid(): Promise<string | undefined> {
    const asked = answer ??= asksRoom('room').then((text) => ({ text, at: now() }));
    const its = await new Promise<Awaited<typeof asked> | undefined>((resolve) => { const calm = ring(WAITS_FOR_ROOM, () => resolve(undefined)); void asked.then((said) => { calm(); resolve(said); }); });
    if (!its) return undefined;
    answer = undefined;
    return Math.abs(now() - its.at) <= STILL_TRUE ? its.text : roomSaid();
  }
  let card: Now['gpu'] = 'could not ask';
  let [asked, isFirst] = [undefined as Promise<void> | undefined, true];
  /** A card neither comes nor goes, so one answer is enough. What Metal brings along would stay in a program for as long as that runs. */
  const asksCard = () => asked ??= start(python, [...ALONE, CARD], CARD_MOST).then(({ out }) => {
    const said = out.trim();
    if (said === '') asked = undefined; else card = said === '1';
  });
  async function cardNow(): Promise<Now['gpu']> {
    const answer = asksCard();
    if (isFirst) await new Promise<void>((resolve) => { const calm = ring(FIRST, resolve); void answer.then(() => { calm(); resolve(); }); });
    isFirst = false;
    return card;
  }
  return {
    program: programsFor(own),
    async room() {
      const said = JSON.parse(await roomSaid() ?? 'null') as Pick<Said, 'memory' | 'pages'> | null;
      if (!said) return 'could not ask';
      try { return { memory: said.memory, memory_free: Math.max(0, said.memory - heldOnMac(said.pages)), disk_free: await freeAt(folder) }; } catch { /* Nobody knows how much of the disk is free then. */ return 'could not ask'; }
    },
    async now() {
      const said = JSON.parse(await ask('look') ?? 'null') as Said | null;
      if (!said) return 'could not ask';
      const { memory, pages, short, battery, heat, state, inside, seat } = said;
      const all = cpus();
      const [held, disk_free, gpu] = [Math.min(memory, heldOnMac(pages)), await freeAt(folder), await cardNow()];
      return {
        // Of the same processors, whatever kind each of them is.
        processors: all.length, busy: all.reduce((sum, { times: { user, nice, sys, irq } }) => sum + user + nice + sys + irq, 0),
        memory, memory_free: memory - held, memory_held: held, memory_short: isShortOnMac(short), memory_spent: isSpentOnMac(short), disk_free, load: loadavg()[0] ?? null, battery, hot: isHotOnMac(heat, state), inside, untouched: seat && untouchedOf(seat), gpu,
      };
    },
  };
}
