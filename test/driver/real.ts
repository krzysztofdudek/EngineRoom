/**
 * The real sides of a job start many programs, so they do not run with the others: `node test/real.mjs` runs them, on a computer with
 * Linux, in the account of whoever types it. Then the word stands in the variables, and otherwise this says why a test was left out.
 */
export const NOT_REAL: string | false = process.env.ENGINE_ROOM_RUN === 'real' ? false : 'only with node test/real.mjs';
/** Why nothing here can have a namespace of its own, which a Docker of its own and a small disk need on Linux. test/real.mjs has tried it once for all. */
export const NO_NAMESPACE: string | false = process.env.ENGINE_ROOM_NO_NAMESPACE || false;
/** Why a Docker of its own could start no container here, or nothing. */
export const NO_CONTAINER: string | false = process.env.ENGINE_ROOM_NO_CONTAINER || NO_NAMESPACE;
