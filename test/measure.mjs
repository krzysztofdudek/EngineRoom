// A small fixed piece of work, done again and again in each process of tests. How much processor time it takes says what a second is worth
// there: on this computer, with this Node, beside whatever else runs. Nothing in it is code of the program, or slow code would make its
// own limit larger. A change to it changes the limit, so PIECE_MS in test/run.mjs has to be measured again.

// Once a process has given a buffer away, Node works more slowly with the bytes of all others, and this piece takes more than half as long
// again. Web streams do that in some tests. So it is done here before the first round, or the piece would tell which tests ran before it.
const given = new ArrayBuffer(8);
structuredClone(given, { transfer: [given] });
const next = async (one) => { await undefined; return one + 1; };
async function promises(count) {
  let sum = 0;
  for (let at = 0; at < count; at += 1) {
    const { promise, resolve } = Promise.withResolvers();
    resolve(at);
    sum += await next(await promise);
  }
  return sum;
}
function data(rounds) {
  let sum = 0;
  for (let round = 0; round < rounds; round += 1) {
    const bytes = new Uint8Array(20_000);
    for (let at = 0; at < bytes.length; at += 1) bytes[at] = (at * 7 + round) % 256;
    const lines = new Map();
    for (let at = 0; at < 200; at += 1) lines.set(`line ${at}`, { at, part: bytes.subarray(at, at + 50) });
    sum += JSON.stringify([...lines].map(([text, { at }]) => ({ text, at }))).length + bytes[round];
  }
  return sum;
}

/** What one round takes in milliseconds of processor time. It is over before anything else in this process has a turn. */
export async function round() {
  const from = process.cpuUsage();
  data(192);
  await promises(15_000);
  const { user, system } = process.cpuUsage(from);
  return (user + system) / 1000;
}
export const middle = (all) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
/** `piece`: what one round takes in milliseconds; `all`: what measuring it has cost. */
export async function piece() {
  const took = [];
  for (let nth = 0; nth < 4; nth += 1) took.push(await round());
  // The first one also pays for the compiler.
  return { piece: middle(took.slice(1)), all: took.reduce((sum, one) => sum + one, 0) };
}
