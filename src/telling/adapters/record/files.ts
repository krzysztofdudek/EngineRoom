import { readdir, readFile } from 'node:fs/promises';
import { addLines, folder, isNoRoom, remove } from '../../../careful/files.ts';
import type { Ended } from '../../domain/ended.ts';
import { endedForm, readEnded } from '../../forms/ended.ts';
import type { Record } from '../../ports/record.ts';

const DAY = /^(\d{4}-\d\d-\d\d)\.ndjson$/;
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
/** A line that is no JSON was torn, and tells nothing. */
function jsonIn(line: string): unknown {
  try { return JSON.parse(line); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; }
}

/** One file for each day, so that forgetting deletes whole files and never writes one anew. */
export function recordIn(place: string): Record {
  const days = async () => { await folder(place, 0o700); return (await readdir(place)).flatMap((name) => DAY.exec(name)?.[1] ?? []).sort(); };
  return {
    async add(ended) {
      try {
        await folder(place, 0o700);
        await addLines(`${place}/${dayOf(ended.endedAt)}.ndjson`, [JSON.stringify(endedForm(ended))]);
        return 'kept';
      } catch (error) { if (isNoRoom(error)) return 'not kept'; throw error; }
    },
    async since(at) {
      const all = new Map<Ended['job'], Ended>();
      for (const day of (await days()).filter((one) => one >= dayOf(at))) {
        for (const line of (await readFile(`${place}/${day}.ndjson`, 'utf8')).split('\n')) {
          const ended = readEnded(jsonIn(line));
          if (ended && ended.endedAt >= at) all.set(ended.job, ended);
        }
      }
      return [...all.values()];
    },
    async forget(before) { for (const day of await days()) if (day < dayOf(before)) await remove(`${place}/${day}.ndjson`); },
  };
}
