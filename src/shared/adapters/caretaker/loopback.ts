import { readFile } from 'node:fs/promises';
import { askedHere } from '../../../careful/wires.ts';
import { doorIn } from '../../domain/caretaker.ts';
import type { Caretaker } from '../../ports/caretaker.ts';

const ANSWERS = 2_000;
/** `settings`: the file in which it keeps the number of its door. That is read each time, because it can come and go while this program runs. */
export const caretakerAt = (settings: string): Caretaker => ({
  async state() {
    try {
      const port = doorIn(JSON.parse(await readFile(settings, 'utf8')));
      const said = port === null ? undefined : await askedHere(port, '/state', ANSWERS);
      return said === undefined ? 'could not ask' : { said: JSON.parse(said) as unknown };
    } catch { /* No such file, or no text that anybody can read: then it has said nothing. */ return 'could not ask'; }
  },
});
