// What `node:test` leads to when test/warm/process.mjs runs the tests. Node's own runner watches every promise that a test makes, and
// the worlds make millions of them: it took more time than the tests. A single file still runs with `node --test` as well.

/** The tests and the last deeds of the file that is being loaded. */
let into = { tests: [], after: [] };
export function gathers() { return into = { tests: [], after: [] }; }

export default function test(name, ...rest) {
  const does = rest.find((one) => typeof one === 'function');
  const { skip = false, timeout, ...more } = rest.find((one) => typeof one === 'object') ?? {};
  if (typeof name !== 'string' || !does || Object.keys(more).length) throw new Error(`test/warm/tests.mjs does not know this way to write a test: ${String(name)} ${Object.keys(more).join(', ')}`);
  into.tests.push({ name, does, skip, timeout });
}
export { test };
export const after = (does) => { into.after.push(does); };
