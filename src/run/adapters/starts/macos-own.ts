// Workers of jobs in the person's own folder on a Mac. The command that was typed starts each one itself, in a session of processes of its own: so it outlives
// the terminal, and still reaches all that the person reaches there. It shares the coalition of that terminal, which therefore says nothing here.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isNoRoom, remove, write } from '../../../careful/files.ts';
import { isEmpty, startAsking } from '../../../careful/programs.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import type { Mark } from '../../../shared/domain/texts.ts';
import type { Program, Seen } from '../../domain/group.ts';
import { apartFrom, leadersOf, leftOf, type Line, type Told } from '../../domain/kin.ts';
import { doorOf, isWaitingAt, jobsIn, jobsWaiting, noteOf, readNote, workedOn, type Note, type Worked } from '../../domain/waits.ts';

const LOOKS = fileURLToPath(new URL('../programs/macos.py', import.meta.url));
/** It goes at once, so the worker is no child of the command: whoever ends a command with all its children, as an agent does at a limit, would end it too. */
const APART = fileURLToPath(new URL('macos-apart.ts', import.meta.url));
const FORCE = 9;
/** How often all of a job are looked for again while they are ended, and how long that rests. */
const [ROUNDS, REST] = [100, 20];

async function unlessAbsent<T>(read: () => Promise<T>): Promise<T | undefined> {
  try { return await read(); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
}

type Its = { readonly note: Note; readonly known: readonly Program[]; readonly worked: Worked };
type Look = { readonly boot: string; readonly own: readonly Told[]; readonly everybody: readonly (readonly [start: number, by: number, number: number, coalition: number])[] };
/** A job and all its programs that are there, the oldest first. */
export type Own = { readonly job: Mark; readonly programs: readonly (Program & Pick<Seen, 'words'>)[] };
type Place = { readonly python: readonly [program: string, ...args: string[]]; readonly folder: string; readonly spared: string; readonly within: number; readonly clock: Pick<Clock, 'ring'> };

export function ownOnMac({ python: [python, ...alone], folder, spared, within, clock }: Place) {
  const ask = startAsking(python, [...alone, LOOKS, spared], within, clock.ring);
  const jobs = new Map<Mark, Its>();
  async function asked(order: string): Promise<string> {
    const said = await ask(order);
    if (said === undefined) throw new Error(LOOKS);
    return said;
  }
  async function keeps(job: Mark, note: Note): Promise<void> {
    // On a full disk it stands only in memory, and the job goes on.
    try { await write(noteOf(folder, job), JSON.stringify(note), 0o600); } catch (error) { if (!isNoRoom(error)) throw error; }
  }
  /** `early`: also the workers that have not hung their door yet, which only a look at every program shows. */
  async function looks(early: boolean): Promise<readonly Own[]> {
    // First the doors and then the programs: a worker is there before its door.
    const names = new Set([...jobsIn(await unlessAbsent(() => readdir(folder)) ?? []), ...jobs.keys()]);
    // Without Apple's tools nobody can look, and no job has a place here.
    if (!names.size && (!early || isEmpty(python))) return [];
    const { boot, own, everybody } = JSON.parse(await asked('look')) as Look;
    const all = own.map((one) => ({ ...one, words: one.words.map((word) => Buffer.from(word, 'latin1').toString()) }));
    const lines: readonly Line[] = everybody.map(([start, by]) => ({ start, by }));
    if (early) for (const job of jobsWaiting(folder, all)) names.add(job);
    const out: Own[] = [];
    for (const job of names) {
      const old = jobs.get(job) ?? await noted(job, boot);
      const worker = all.find(isWaitingAt(doorOf(folder, job)));
      const its = old ?? (worker && { note: { boot, worker: { number: worker.number, start: worker.start, coalition: worker.coalition }, leaders: [] }, known: [], worked: { seen: 0, lost: 0 } });
      const left = its ? apartFrom(leftOf(all, lines, its.note.worker, its.known), all, lines, process.pid).filter(({ file }) => file !== spared) : [];
      if (!its || !left.length) { await forgets(job); continue; }
      const known = [...left.map(({ number, start }) => ({ number, start })), ...its.known.filter(({ start }) => !left.some((one) => one.start === start))].filter(({ start, number }) => left.some((one) => one.start === start || one.processes === number || one.session === number));
      const note = { ...its.note, leaders: leadersOf(left, its.known) };
      if (JSON.stringify(note) !== JSON.stringify(its.note) || !old) await keeps(job, note);
      jobs.set(job, { note, known, worked: its.worked });
      out.push({ job, programs: left.map(({ number, start, words }) => ({ number, start, words })).toSorted((a, b) => a.start - b.start) });
    }
    return out;
  }
  async function noted(job: Mark, boot: string): Promise<Its | undefined> {
    const note = readNote(await unlessAbsent(() => readFile(noteOf(folder, job), 'utf8')) ?? null, boot);
    return note && { note, known: note.leaders, worked: { seen: 0, lost: 0 } };
  }
  async function forgets(job: Mark): Promise<void> {
    jobs.delete(job);
    await Promise.all([remove(doorOf(folder, job)), remove(noteOf(folder, job))]);
  }
  /** One look after the other, because each stands on what the last one knew. */
  let last: Promise<unknown> = Promise.resolve();
  function all(early = false): Promise<readonly Own[]> {
    const look = () => looks(early);
    const next = last.then(look, look);
    last = next;
    return next;
  }
  return {
    all,
    async end(job: Mark): Promise<void> {
      for (let round = 0; round < ROUNDS; round += 1) {
        const its = (await all(true)).find((one) => one.job === job);
        if (!its) break;
        for (const { start, number } of its.programs) await asked(`end ${start} ${number} ${FORCE}`);
        await new Promise<void>((resolve) => { clock.ring(REST, resolve); });
      }
      await remove(doorOf(folder, job));
    },
    /** What a job has used in all, when its programs that are there say so much now. */
    worked(job: Mark, now: number): number {
      const its = jobs.get(job);
      if (!its) return now;
      const worked = workedOn(its.worked, now);
      jobs.set(job, { ...its, worked });
      return worked.seen + worked.lost;
    },
  };
}
/** What starts such a worker. It gets all of `own`, whatever stands there, and nothing of it is written anywhere. */
export const waitingOnMac = ({ own, worker, folder }: { readonly own: Readonly<Record<string, string>>; readonly worker: readonly string[]; readonly folder: string }) => (job: Mark) =>
  ({ program: process.execPath, args: [APART, ...worker, doorOf(folder, job), Object.keys(own).join('=')], variables: own });
