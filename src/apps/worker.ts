// The worker: one connection, one job. It holds no key and no address, and does not know the queue.
import { calls, FORM, type Doors, type End } from '../passage/offers.ts';
import { passOn, work, type Around } from '../run/offers.ts';

const HOLDS = 100_000_000;

type Its = Omit<Around, 'door' | 'holds'> & { readonly doors: Doors; readonly holds?: number };

/** For a job in the person's own folder. Its command has started this worker, which waits until a receiver has a place for the job and knocks. */
export async function waiting(hang: (comes: (end: End) => void) => Promise<(() => void) | 'could not ask'>, around: Its): Promise<void> {
  const came: End[] = [];
  let wake = () => {};
  const shuts = await hang((end) => { came.push(end); wake(); });
  if (shuts === 'could not ask') return;
  for (;;) {
    const end = came.shift();
    if (!end) { await new Promise<void>((resolve) => { wake = resolve; }); continue; }
    // A receiver that is gone before it has said the job, or only looked, leaves it to the next one.
    if (await worker(end, around, () => { shuts(); for (const one of came) one.close(); }) !== 'nothing heard') return;
  }
}

/** From the moment the system has started it on a connection until nothing of its job is left. */
export async function worker(end: End, { doors, holds = HOLDS, ...around }: Its, hears = () => {}): Promise<'nothing heard' | void> {
  const link = calls(end);
  const asked = await link.ask({ form: FORM });
  if (typeof asked === 'string') { end.close(); return 'nothing heard'; }
  hears();
  if (asked.do === 'run') return work({ end, calls: link }, asked, { ...around, holds, door: (comes) => doors.hang(asked.run, comes) });
  if (asked.do === 'pass-on') {
    const other = await doors.knock(asked.run);
    if (other !== 'could not ask') return passOn(end, other);
  }
  end.close();
}
