import { live } from './world.ts';
import { madeUp, PLAIN } from './worlds/one-job.ts';

// node sim/main.ts [<seed> [<step at which the receiver vanishes> [<step at which the worker does>]]]
const [seed, receiver, worker] = process.argv.slice(2).map(Number);
const { journal, result, run } = await live({ seed: seed || 1, script: seed ? madeUp(seed) : PLAIN, trouble: { receivers: receiver ? [receiver] : [], workers: worker ? [worker] : [] } });
console.log(`Real: nothing. World: ${seed ? `one job from the seed ${seed}` : 'one plain job'}.\n${journal.join('\n')}\nended: ${result}, exit ${run.progress?.ended?.exit ?? 'none'}, files ${[...run.files.keys()].join(', ') || 'none'}`);
