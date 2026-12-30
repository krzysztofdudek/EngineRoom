import type { CommitNumber } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { joinedBytes, leavingIn, type Printed } from '../domain/exported.ts';
import { isNamed } from '../domain/folders.ts';
import type { SecretKind } from '../domain/found.ts';
import type { Forbidden, Seen } from '../domain/looked.ts';
import { lookThrough, secretName } from '../domain/secrets.ts';
import { isPacked, lookForWords, says } from '../domain/strangers.ts';
import type { Folder, Turn } from '../ports/folder.ts';

type Look = { readonly secret: ReturnType<typeof lookThrough>; readonly word: ReturnType<typeof lookForWords>; begins: readonly number[]; kind: SecretKind | null; isOfOthers: boolean };
export type Passed = (through: readonly CommitNumber[]) => Promise<void>;

/** Looks at all that comes, and stops at the first thing that may not leave. `passed` hears now and then up to which commits nothing was found. */
export async function look(source: Printed, { secrets, words }: Forbidden, passed: Passed = async () => {}): Promise<Seen | null> {
  const files = new Map<number, Look>();
  const fresh = (): Look => ({ secret: lookThrough(secrets?.values ?? []), word: lookForWords(words?.all ?? []), begins: [], kind: null, isOfOthers: false });
  let seen = 0;
  /** A commit on which no other one stands comes again each time. */
  const told = new Set<CommitNumber>();
  for await (const one of leavingIn(source)) {
    if (one === 'cut') return { what: 'could-not-look' };
    if ('through' in one) { if (seen >= PASSED_EACH) { seen = 0; await passed(one.through.filter((commit) => !told.has(commit))); for (const commit of one.through) told.add(commit); } continue; }
    const file = files.get(one.file) ?? fresh();
    files.set(one.file, file);
    if ('piece' in one) {
      seen += one.piece.length;
      if (file.begins.length < BEGINS) file.begins = [...file.begins, ...one.piece.subarray(0, BEGINS - file.begins.length)];
      if (secrets) file.kind ??= file.secret(one.piece);
      if (words?.all.length) file.isOfOthers ||= file.word(one.piece);
      continue;
    }
    const { lies } = one;
    if (file.isOfOthers || (words && (says(lies, words.all) || (words.packed && isPacked(lies, Uint8Array.from(file.begins)))))) return { what: 'of-others', lies };
    const kind = secrets && (secretName(lies) ?? file.kind);
    if (kind && !isNamed(secrets.not_secret, lies)) return { what: 'looks-like-password', lies, kind };
  }
  return null;
}
const BEGINS = 4;
/** After so many bytes it says how far it is. */
const PASSED_EACH = 8_000_000;

/** What is not larger is looked at on the spot: a program of its own would take longer to start. */
export const LIGHT = 4_000_000;
const ASKS_AGAIN_MS = 250;
/** So long nobody has to hear why it takes a while. */
const SAYS_AFTER_MS = 5_000;
export type Patient = { readonly folder: Pick<Folder, 'look' | 'turn'>; readonly clock: Clock };

/** Waits until nothing else on this computer looks through a project or packs one. `waits` is called when that takes some seconds, and again as long as it lasts, and `begins` when it is over. */
export async function inTurn({ folder, clock }: Pick<Patient, 'clock'> & { readonly folder: Pick<Folder, 'turn'> }, waits: () => void, begins: () => void = () => {}): Promise<{ readonly turn: Turn; readonly waited: boolean }> {
  const since = clock.awake();
  for (let waited = false; ; waited = true) {
    const turn = await folder.turn();
    if (turn !== 'held') { begins(); return { turn, waited }; }
    if (clock.awake() - since >= SAYS_AFTER_MS) waits();
    await new Promise<void>((resolve) => { clock.ring(ASKS_AGAIN_MS, resolve); });
  }
}

/**
 * Looks through what Git prints. What is much goes to a program of its own, one project at a time. `again` prints anew what is left to be
 * looked at: whoever had the turn before may have looked through the same project.
 */
export async function lookInTurn(around: Patient, printed: Printed, forbidden: Forbidden, { again, waits = () => {}, begins, passed }: { readonly again?: () => Printed; readonly waits?: () => void; readonly begins?: () => void; readonly passed?: Passed } = {}): Promise<Seen | null> {
  const come = printed[Symbol.asyncIterator]();
  const first: Uint8Array[] = [];
  const ends = async () => { await come.return?.(); };
  for (let size = 0; size <= LIGHT;) {
    const next = await come.next();
    if (next.done) return look(async function* () { yield joinedBytes(first); }(), forbidden);
    if (next.value === 'could not ask') { await ends(); return { what: 'could-not-look' }; }
    first.push(next.value);
    size += next.value.length;
  }
  async function* rest(): AsyncGenerator<Uint8Array | 'could not ask'> {
    try { yield* first.splice(0); for (let next = await come.next(); !next.done; next = await come.next()) yield next.value; } finally { await ends(); }
  }
  const { turn, waited } = await inTurn(around, waits, begins);
  try {
    if (!waited || !again) return await around.folder.look(rest(), forbidden, passed);
    await ends();
    return await around.folder.look(again(), forbidden, passed);
  } finally { turn.free(); }
}
