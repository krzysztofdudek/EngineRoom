// A worker never ends the group in which it happens to stand. Started by a command, a test or an agent it stands in theirs, and
// to end that group would end them.

/** One program, as the system knows it. Its number can be given to another one later, so the moment of its start belongs to it. */
export type Program = { readonly number: number; readonly start: number };
export type Seen = Program & { readonly parent: number; readonly words: readonly string[] };

/** What the system calls the group of a worker. The name of the run stands in it, and behind it one that no other start has. */
export const unitOf = (run: string, name: string) => `engineroom-${run}-${name}`;

/** What a worker ends: all of its group, or only what it has started itself. */
export type Ends = 'the group' | 'only its own';

/** `sh` hands its last words on to the program that it starts, so whoever stands in front of the worker ends with the words of the worker. */
function isInFront(front: Seen, worker: Seen): boolean {
  const [shell = '', option] = front.words;
  const last = front.words.slice(-worker.words.length);
  return /^(.*\/)?(da|ba|z|k)?sh$/.test(shell) && option === '-c' && worker.words.length > 1 && front.words.length > last.length + 2 && last.every((word, at) => word === worker.words[at]);
}

/**
 * Asked once, before the worker has started anything. The group is its own when nobody stands in it but the worker and the `sh`
 * that was put in front of it to start it. One stranger is enough, also one that nobody can look at.
 */
export function endsOf(members: readonly (Seen | 'unknown')[] | 'could not ask', worker: number): Ends {
  if (members === 'could not ask') return 'only its own';
  const known = members.filter((one) => one !== 'unknown');
  const me = known.find(({ number }) => number === worker);
  if (!me || known.length < members.length) return 'only its own';
  return known.every((one) => one === me || (one.number === me.parent && isInFront(one, me))) ? 'the group' : 'only its own';
}

/** So long at most a run is taken for alive of which nobody knows by what to find its programs. */
const UNKNOWN_MOST = 7 * 24 * 3_600_000;
/** `printed`: when the last output of a run came, or nothing when it never began. */
export const mayStillRun = (printed: number | null, now: number): boolean => printed !== null && now - printed < UNKNOWN_MOST;
