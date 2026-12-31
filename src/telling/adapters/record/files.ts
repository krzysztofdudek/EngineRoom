import { readdir, readFile } from 'node:fs/promises';
import { addLines, folder, isNoRoom, remove } from '../../../careful/files.ts';
import type { Ended } from '../../domain/ended.ts';
import { brakeForm } from '../../forms/brake.ts';
import { endedForm, readEnded } from '../../forms/ended.ts';
import { changedForm, saidForm } from '../../forms/said.ts';
import { lastResortForm } from '../../forms/last-resort.ts';
import { memoryForm } from '../../forms/memory.ts';
import type { Record } from '../../ports/record.ts';

const DAY = /^(\d{4}-\d\d-\d\d)\.ndjson$/;
/** What the brake would do lies in a file of its own for each day, so whoever reads the jobs meets nothing else. */
const EITHER = /^(\d{4}-\d\d-\d\d)(?:\.brake)?\.ndjson$/;
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
/** A line that is no JSON was torn, and tells nothing. */
function jsonIn(line: string): unknown {
  try { return JSON.parse(line); } catch (error) { if (error instanceof SyntaxError) return undefined; throw error; }
}

/** One file for each day, so that forgetting deletes whole files and never writes one anew. */
export function recordIn(place: string): Record {
  const days = async () => { await folder(place, 0o700); return (await readdir(place)).flatMap((name) => DAY.exec(name)?.[1] ?? []).sort(); };
  const adds = async (file: string, line: object) => {
    try {
      await folder(place, 0o700);
      await addLines(`${place}/${file}.ndjson`, [JSON.stringify(line)]);
      return 'kept';
    } catch (error) { if (isNoRoom(error)) return 'not kept'; throw error; }
  };
  return {
    add: (ended) => adds(dayOf(ended.endedAt), endedForm(ended)),
    brake: (change) => adds(`${dayOf(change.at)}.brake`, brakeForm(change)),
    memory: (change) => adds(`${dayOf(change.at)}.brake`, memoryForm(change)),
    lastResort: (change) => adds(`${dayOf(change.at)}.brake`, lastResortForm(change)),
    said: (change) => adds(`${dayOf(change.at)}.brake`, saidForm(change)),
    changed: (change) => adds(`${dayOf(change.at)}.brake`, changedForm(change)),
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
    async forget(before) {
      await folder(place, 0o700);
      for (const name of await readdir(place)) if ((EITHER.exec(name)?.[1] ?? '9') < dayOf(before)) await remove(`${place}/${name}`);
    },
  };
}
