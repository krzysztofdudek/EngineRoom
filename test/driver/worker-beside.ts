// A worker of its own, as far as the programs of a job go: each line that it reads is one call of the port, and each that it says an
// answer or something that a program printed. Its folder and the name of its side are its arguments. On a Mac
// it spares the program `security` in that folder.
import { createInterface } from 'node:readline';
import * as linux from '../../src/run/adapters/programs/linux.ts';
import * as macos from '../../src/run/adapters/programs/macos.ts';
import type { Started } from '../../src/run/ports/programs.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';

const [, , home = '', side = ''] = process.argv;
const programs = ({ ...linux, ...macos } as unknown as Record<string, typeof linux.programsOn & typeof macos.programsOnMac>)[side]?.(home, realClock, undefined, `${home}/security`);
if (!programs) throw new Error(`no such side: ${side}`);
const says = (what: object) => process.stdout.write(`${JSON.stringify(what)}\n`);
const started = new Map<number, Started>();
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');

for await (const line of createInterface({ input: process.stdin })) {
  const { call, name, given } = JSON.parse(line);
  const answer = async () => {
    if (name === 'start') {
      const [what, folder, variables, measures] = given;
      const one = await programs.start(what, folder, variables, (from, bytes) => says({ of: call, prints: from, bytes: text(bytes) }), measures);
      started.set(call, one);
      void one.exit.then((exit) => says({ of: call, exit }));
      void one.silent.then(() => says({ of: call, silent: true }));
      return null;
    }
    if (name === 'reads') return started.get(given[0])?.reads(given[1]) ?? null;
    if (name === 'write') return programs.write(Buffer.from(given[0], 'base64'));
    if (name === 'read') return text(await programs.read(given[0], given[1]));
    if (name === 'begin') return programs.begin(given[0], given[1]);
    if (name === 'end') return await programs.end(given[0], given[1]) ?? null;
    if (name === 'shows') return programs.shows(given[0], given[1]);
    if (name === 'release') return programs.release();
    return programs.running();
  };
  void answer().then((what) => says({ answers: call, what }));
}
