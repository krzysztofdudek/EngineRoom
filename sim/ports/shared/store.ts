import { isCommitNumber, isMark, type Bytes, type CommitNumber, type Mark } from '../../../src/shared/domain/texts.ts';
import type { Came, Store } from '../../../src/shared/ports/store.ts';

/** A commit with the one before it, what Git would print of it, and the text of the file that says how to look at it. */
export type InventedCommit = { readonly commit: CommitNumber; readonly before: CommitNumber | null; readonly prints: string; readonly text: string | null };
type Lies = InventedCommit & { readonly body?: Uint8Array };
type Kept = { readonly lies: Map<CommitNumber, Lies>; readonly clean: Map<string, Set<CommitNumber>>; used: number; parts: number };

const write = (some: string) => new TextEncoder().encode(some);
const bytesOf = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { if (bytes.length) yield bytes; } });
const BUNDLE = '# invented bundle\n';
export const inventedBundle = (commits: readonly InventedCommit[]): Uint8Array => write(commits.length ? `${BUNDLE}${JSON.stringify(commits)}` : '');
export function commitsIn(bytes: Uint8Array): readonly InventedCommit[] | undefined {
  const text = new TextDecoder().decode(bytes);
  return text.startsWith(BUNDLE) ? JSON.parse(text.slice(BUNDLE.length)) : undefined;
}
const commitsOf = ({ work, others, brought }: Came) => [...new Set([work, ...others, ...brought ? [brought] : []])];
/** A commit and all before it, the newest first. Nothing when one of them is missing. */
export function back<T extends InventedCommit>(lies: ReadonlyMap<CommitNumber, T>, from: CommitNumber): readonly T[] | undefined {
  const out: T[] = [];
  for (let at: CommitNumber | null = from; at !== null;) { const one: T | undefined = lies.get(at); if (!one) return undefined; out.push(one); at = one.before; }
  return out;
}

/** The file of a commit has the name that its text ends with. */
const fileOf = ({ prints }: Lies) => /[\w.-]+$/.exec(prints.slice(-40))?.[0] ?? 'a.txt';
/** As Git prints a commit with one file. */
const exported = (one: Lies, { commit, prints } = one) => `blob\nmark :1\ndata ${write(prints).length}\n${prints}\ncommit refs/commits/${commit}\nmark :2\ndata 0\nM 100644 :1 ${fileOf(one)}\n\n`;
/** `full` refuses whatever comes. `breaks` has a store forget what it holds, and nobody has found out yet. What is no invented bundle is taken for the whole code of the job that brings it. */
export type Stores = Store & { full(is: boolean): void; breaks(store: Mark): void; names(): readonly Mark[] };
export function inventedStore(now: () => number): Stores {
  const stores = new Map<Mark, Kept>();
  const coming = new Map<Mark, Uint8Array>();
  let isFull = false;
  const allOf = async (bytes: Bytes) => { const out: Uint8Array[] = []; for await (const one of bytes.pieces()) { if (one === 'gone') return 'gone'; out.push(one); } return Uint8Array.from(out.flatMap((one) => [...one])); };
  const partsOf = ({ work, others, brought }: Came, rules: string) => [{ part: 'history' as const, commits: [...new Set([work, ...others])], under: rules }, ...brought ? [{ part: 'brought' as const, commits: [brought], under: `brought ${rules}` }] : []];
  return {
    called(text) {
      let [a, b] = [7n, 11n];
      for (const sign of text) { a = (a * 1_000_003n + BigInt(sign.codePointAt(0) ?? 0)) % (1n << 61n); b = (b * 16_777_619n + a) % (1n << 61n); }
      const mark = `${a.toString(16).padStart(16, '0').slice(-12)}${b.toString(16).padStart(16, '0').slice(-12)}`;
      if (!isMark(mark)) throw new Error(mark);
      return mark;
    },
    has: async (store, most) => [...stores.get(store)?.lies.keys() ?? []].filter((one) => [...stores.get(store)?.clean.values() ?? []].some((some) => some.has(one))).toReversed().slice(0, most),
    async holds(store, code, rules) { const kept = stores.get(store); return kept !== undefined && partsOf(code, rules).every(({ commits, under }) => commits.every((one) => kept.clean.get(under)?.has(one))); },
    async gather(job, bytes) {
      coming.delete(job);
      const all = await allOf(bytes);
      if (all === 'gone') return all;
      if (isFull && all.length) return 'no room';
      if (all.length) coming.set(job, all);
      return 'whole';
    },
    async take(store, job, code, { rules, looks }) {
      const came = coming.get(job);
      coming.delete(job);
      if (isFull) return 'no room';
      const kept: Kept = stores.get(store) ?? { lies: new Map(), clean: new Map(), used: 0, parts: 0 };
      const body = came && commitsIn(came) === undefined ? came : undefined;
      const anew: readonly Lies[] = body ? commitsOf(code).map((commit) => ({ commit, before: null, prints: new TextDecoder().decode(body), text: null, body })) : came ? commitsIn(came) ?? [] : [];
      const lies = new Map([...kept.lies, ...anew.map((one) => [one.commit, one] as const)]);
      if (!commitsOf(code).every((one) => back(lies, one))) { stores.delete(store); return 'lacks'; }
      for (const { part, commits, under } of partsOf(code, rules)) {
        const seen = new Set([...kept.clean.get(under) ?? []].flatMap((one) => back(lies, one)?.map(({ commit }) => commit) ?? []));
        if (commits.every((one) => kept.clean.get(under)?.has(one))) continue;
        const fresh = new Map(commits.flatMap((one) => back(lies, one) ?? []).filter(({ commit }) => !seen.has(commit)).map((one) => [one.commit, one]));
        async function* printed() { for (const one of fresh.values()) yield write(exported(one)); }
        const held = { files: (back(lies, commits[0] as CommitNumber) ?? []).map((one) => ({ name: fileOf(one), number: one.commit, bytes: write(one.prints).length })), commits: [...new Set(commits.flatMap((one) => back(lies, one) ?? []).map(({ commit }) => commit))] };
        if (!await looks(part, lies.get(code.work)?.text ?? null, printed(), held)) return 'refused';
      }
      for (const { commits, under } of partsOf(code, rules)) kept.clean.set(under, new Set([...kept.clean.get(under) ?? [], ...commits]));
      for (const [commit, one] of lies) kept.lies.set(commit, one);
      stores.set(store, Object.assign(kept, { used: now(), parts: kept.parts + (came ? 1 : 0) }));
      return 'taken';
    },
    async give(store, code, has) {
      const kept = stores.get(store);
      if (!kept) return 'nothing';
      kept.used = now();
      const known = new Set(has.filter(isCommitNumber).flatMap((one) => back(kept.lies, one)?.map(({ commit }) => commit) ?? []));
      const all = commitsOf(code).map((one) => back(kept.lies, one));
      if (all.some((one) => one === undefined)) { stores.delete(store); return 'nothing'; }
      if (isFull) return 'no room';
      const fresh = [...new Map(all.flatMap((one) => one ?? []).filter(({ commit }) => !known.has(commit)).map((one) => [one.commit, one])).values()];
      return bytesOf(fresh[0]?.body ?? inventedBundle(fresh));
    },
    list: async () => [...stores].map(([store, { used, parts }]) => ({ store, used, parts })),
    async drop(store) { stores.delete(store); },
    async tidy() { coming.clear(); },
    full(is) { isFull = is; },
    breaks(store) { stores.get(store)?.lies.clear(); },
    names: () => [...stores.keys()],
  };
}
