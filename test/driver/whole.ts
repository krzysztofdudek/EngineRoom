import assert from 'node:assert/strict';
import { flat, type Told } from '../../sim/world.ts';
import type { Script } from '../../sim/worlds/one-job.ts';

type Flat = ReturnType<typeof flat>;
/** Compares the output of two jobs. `deepEqual` explains a difference letter by letter, and with much output that takes all memory. */
export function sameOutput(is: Flat, was: Flat, where: string) {
  for (const part of ['bytes', 'from'] as const) {
    const [one, other] = [Buffer.from(is[part]), Buffer.from(was[part])];
    if (one.equals(other)) continue;
    const at = one.findIndex((byte, index) => byte !== other[index]);
    assert.fail(`${where}: ${one.length} bytes instead of ${other.length}, and another ${part} from ${at < 0 ? one.length : at} on`);
  }
}

/** How often the command was started, over all runs of the job. */
export const starts = ({ runs }: Told) => runs.reduce((sum, { really }) => sum + really.began, 0);

/** The result is whole, and holds what the job did and nothing else. */
export function whole({ result, run, left }: Told, script: Script, where: string) {
  assert.equal(result, 'whole', where);
  sameOutput(flat(run.printed), flat(run.really.printed), where);
  assert.equal(run.progress?.ended?.exit, script.exit, where);
  const meant = script.noRoom ? [] : script.made.filter((made) => made.meant);
  assert.deepEqual([...run.files], meant.map(({ name, length, runs, packed }) => [name, { length, runs, packed, how: 'right' }]), where);
  assert.equal(left, false, where);
}
