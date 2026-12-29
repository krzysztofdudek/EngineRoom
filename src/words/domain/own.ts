// What `lease status --json` adds to the form of the queue: the jobs that were typed on this computer. A field keeps its name and its meaning.
import type { OwnJob } from '../../talk/offers.ts';
import type { Status } from '../../telling/offers.ts';

/** They stand beside the form and never in it: the form goes over the queue, and nobody elsewhere gets a folder or a command. */
export const withOwn = (form: Status, own: readonly OwnJob[]): string =>
  JSON.stringify({ ...form, own: own.map(({ number, state, folder, whole, run, session, title }) => ({ number, state, folder, command: whole, run, session, title })) });
