import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { back, commitsIn, inventedBundle, inventedStore, type InventedCommit } from '../../../sim/ports/shared/store.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { storesIn } from '../../../src/shared/adapters/store/git.ts';
import type { Held } from '../../../src/shared/domain/held.ts';
import { isCommitNumber, isFileName, isMark, type Bytes, type CommitNumber, type Mark } from '../../../src/shared/domain/texts.ts';
import type { Came, Looks, Store } from '../../../src/shared/ports/store.ts';
import { NOT_REAL } from '../../driver/real.ts';

const [JOB, OTHER] = ['m4k2x8s1', 'w7d3n5q2'].map((text) => given(isMark, text)) as [Mark, Mark];
const FILE = given(isFileName, 'lease.json');
const comes = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { if (bytes.length) yield bytes; } });
const BREAKS_OFF: Bytes = { size: 9, async *pieces() { yield new TextEncoder().encode('one'); yield 'gone'; } };

/** `first`, `second` and `third` follow one another, each with a file of its name, and `brought` stands alone. The second one has settings. */
type Commits = Readonly<Record<'first' | 'second' | 'third' | 'brought', CommitNumber>>;
type Open = {
  readonly store: Store; readonly commits: Commits; readonly clock: ReturnType<typeof inventedClock>;
  again(): Promise<Store>;
  bundle(commits: readonly CommitNumber[], after?: readonly CommitNumber[]): Promise<Bytes>;
  /** All of the third one, but for something that only its history has. */
  lacking(): Promise<Bytes>;
  /** Which of the commits somebody has who had these before and takes the bundle. */
  unpacks(bytes: Bytes, had?: readonly CommitNumber[]): Promise<readonly string[]>;
  breaks(store: Mark): Promise<void>;
  /** The stores of which anything lies there, bundles that were made ready too. */
  lies(): Promise<readonly string[]>;
};
async function allOf(bytes: Bytes): Promise<Buffer> {
  const out: Uint8Array[] = [];
  for await (const one of bytes.pieces()) { assert.ok(one !== 'gone'); out.push(one); }
  const all = Buffer.concat(out);
  assert.equal(all.length, bytes.size);
  return all;
}
const only = (work: CommitNumber, more: Partial<Came> = {}): Came => ({ work, others: [], brought: null, ...more });
/** Lets everything in, and notes what it was shown. */
function shown(rules = 'one', may: (part: string) => boolean = () => true): Looks & { readonly saw: string[]; readonly held: Held[] } {
  const [saw, all_]: [string[], Held[]] = [[], []];
  return {
    rules, file: FILE, saw, held: all_,
    async looks(part, text, printed, held) {
      all_.push(held);
      let all = '';
      for await (const one of printed) { assert.ok(one !== 'could not ask'); all += new TextDecoder().decode(one); }
      saw.push(`${part} ${text ?? 'no text'}: ${['first', 'second', 'third', 'brought'].filter((name) => all.includes(`text of ${name}`)).join(' ')}`);
      return may(part);
    },
  };
}
const bytesFrom = (some: Bytes | 'nothing' | 'no room'): Bytes => { assert.ok(typeof some !== 'string', String(some)); return some; };

function contract(side: string, open: (t: TestContext, form: 'sha1' | 'sha256') => Promise<Open>, skip: string | false) {
  const about = (what: string, does: (open: Open) => Promise<void>, form: 'sha1' | 'sha256' = 'sha1') => test(`${side} shared/store: ${what}`, { skip }, async (t) => does(await open(t, form)));

  for (const form of ['sha1', 'sha256'] as const) about(`only what is new travels, up and down, with numbers of the form ${form}`, async ({ store, commits: { first, second, third }, bundle, unpacks, again }) => {
    const mine = store.called('example');
    assert.deepEqual([await store.has(mine, 9), await store.holds(mine, only(first), 'one')], [[], false]);
    assert.equal(await store.gather(JOB, await bundle([first])), 'whole');
    assert.equal(await store.take(mine, JOB, only(first), shown()), 'taken');
    assert.deepEqual(await store.has(mine, 9), [first]);
    await store.gather(OTHER, await bundle([third], [first]));
    assert.equal(await store.take(mine, OTHER, only(third), shown()), 'taken');
    const next = await again();
    assert.deepEqual([await next.holds(mine, only(third), 'one'), (await next.has(mine, 9)).toSorted(), await next.has(mine, 1)], [true, [first, third].toSorted(), [third]]);
    assert.deepEqual(await unpacks(bytesFrom(await next.give(mine, only(third), []))), ['first', 'second', 'third']);
    assert.deepEqual(await unpacks(bytesFrom(await next.give(mine, only(third), [first])), [first]), ['first', 'second', 'third']);
    assert.equal(bytesFrom(await next.give(mine, only(third), [third])).size, 0);
    assert.deepEqual(await unpacks(bytesFrom(await next.give(mine, only(third), [given(isCommitNumber, 'e'.repeat(first.length)), first])), [first]), ['first', 'second', 'third'], 'one that is not known is passed over');
    assert.notEqual(second, third);
  }, form);

  about('what is there already has to come from nobody, and one store knows nothing of another', async ({ store, commits: { first, second, third, brought }, bundle, unpacks }) => {
    const [mine, theirs] = [store.called('one'), store.called('two')];
    assert.notEqual(mine, theirs);
    for (const one of [mine, theirs]) assert.match(one, /^[0-9a-f]{24}$/);
    await store.gather(JOB, await bundle([third, brought]));
    assert.equal(await store.take(mine, JOB, only(third, { brought, others: [first] }), shown()), 'taken');
    // The one before the last came along, and nobody has named it.
    assert.equal(await store.take(mine, OTHER, only(second), shown()), 'taken');
    assert.deepEqual(await unpacks(bytesFrom(await store.give(mine, only(third, { brought }), []))), ['first', 'second', 'third', 'brought']);
    assert.deepEqual([await store.has(theirs, 9), await store.give(theirs, only(third), []), await store.holds(theirs, only(third), 'one')], [[], 'nothing', false]);
    assert.equal(await store.take(theirs, OTHER, only(third), shown()), 'lacks');
  });

  about('somebody looks at each part once under the same rules, before any other job sees something of it', async ({ store, commits: { first, second, third, brought }, bundle }) => {
    const [mine, looks] = [store.called('one'), shown()];
    await store.gather(JOB, await bundle([second, brought]));
    assert.equal(await store.take(mine, JOB, only(second, { others: [first], brought }), looks), 'taken');
    await store.gather(OTHER, await bundle([third], [second]));
    assert.equal(await store.take(mine, OTHER, only(third, { others: [second], brought }), looks), 'taken');
    assert.deepEqual(looks.saw, ['history settings of second: first second', 'brought settings of second: brought', 'history no text: third']);
    assert.deepEqual(looks.held.map(({ files }) => files.map(({ name, bytes }) => [name, bytes]).filter(([name]) => name !== FILE).toSorted()), [[['first', 13], ['second', 14]], [['brought', 15]], [['first', 13], ['second', 14], ['third', 13]]], 'all that lies there now, also what is not new');
    assert.deepEqual(looks.held.map(({ commits }) => commits.toSorted()), [[first, second], [brought], [first, second, third]].map((some) => some.toSorted()));
    const later = shown('two');
    assert.equal(await store.holds(mine, only(third), 'two'), false);
    assert.equal(await store.take(mine, OTHER, only(third), later), 'taken');
    assert.deepEqual(later.saw, ['history no text: first second third'], 'other rules');
  });

  about('what may not stay leaves nothing behind', async ({ store, commits: { first, second, third, brought }, bundle }) => {
    const mine = store.called('one');
    await store.gather(JOB, await bundle([first]));
    await store.take(mine, JOB, only(first), shown());
    await store.gather(OTHER, await bundle([second, brought], [first]));
    assert.equal(await store.take(mine, OTHER, only(second, { brought }), shown('one', (part) => part === 'history')), 'refused');
    assert.deepEqual([await store.has(mine, 9), await store.holds(mine, only(second), 'one')], [[first], false]);
    await store.gather(OTHER, await bundle([third], [second]));
    assert.equal(await store.take(mine, OTHER, only(third), shown()), 'lacks', 'the one before it was thrown away');
  });

  about('what is not whole counts as nothing, and the store begins anew', async ({ store, commits: { first, second, third }, bundle }) => {
    const mine = store.called('one');
    await store.gather(JOB, await bundle([first]));
    await store.take(mine, JOB, only(first), shown());
    assert.equal(await store.gather(OTHER, BREAKS_OFF), 'gone');
    assert.deepEqual(await store.has(mine, 9), [first]);
    await store.gather(OTHER, await bundle([second], [first]));
    assert.equal(await store.take(mine, OTHER, only(third), shown()), 'lacks');
    assert.deepEqual(await store.has(mine, 9), []);
    await store.gather(OTHER, await bundle([third]));
    assert.equal(await store.take(mine, OTHER, only(third), shown()), 'taken');
  });

  about('what lacks something of its history alone is not whole either', async ({ store, commits: { third }, lacking }) => {
    const mine = store.called('one');
    await store.gather(JOB, await lacking());
    assert.equal(await store.take(mine, JOB, only(third), shown()), 'lacks');
    assert.equal(await store.holds(mine, only(third), 'one'), false);
  });

  about('a damaged store goes as soon as somebody finds out, and is brought whole', async ({ store, commits: { first, second, third }, bundle, breaks, unpacks }) => {
    const mine = store.called('one');
    const whole = async () => { await store.gather(JOB, await bundle([second])); assert.equal(await store.take(mine, JOB, only(second), shown()), 'taken'); };
    await whole();
    await breaks(mine);
    assert.equal(await store.give(mine, only(second), []), 'nothing');
    assert.deepEqual([await store.has(mine, 9), await store.holds(mine, only(second), 'one'), await store.list()], [[], false, []]);
    await whole();
    await breaks(mine);
    await store.gather(OTHER, await bundle([third], [second]));
    assert.equal(await store.take(mine, OTHER, only(third), shown()), 'lacks');
    await whole();
    assert.deepEqual(await unpacks(bytesFrom(await store.give(mine, only(second), [first])), [first]), ['first', 'second']);
  });

  about('says when each store was used and in how many parts it lies, and lets go of one', async ({ store, commits: { first, second }, bundle, clock }) => {
    const [mine, theirs] = [store.called('one'), store.called('two')];
    for (const [one, commit, after] of [[mine, first, []], [mine, second, [first]], [theirs, first, []]] as const) { await store.gather(JOB, await bundle([commit], after)); await store.take(one, JOB, only(commit), shown()); }
    const before = clock.now();
    await passes(clock, 60_000);
    await store.give(theirs, only(first), []);
    const all = new Map((await store.list()).map(({ store: name, ...more }) => [name, more]));
    assert.deepEqual([all.get(mine), all.get(theirs), all.size], [{ used: before, parts: 2 }, { used: before + 60_000, parts: 1 }, 2]);
    await store.drop(mine);
    await store.tidy(clock.now() + 1);
    assert.deepEqual((await store.list()).map(({ store: name }) => name), [theirs]);
    assert.notEqual(await store.give(theirs, only(first), []), 'nothing');
  });

  about('of a store that goes nothing stays, and what is made ready meanwhile goes too', async ({ store, commits: { first, second }, bundle, lies }) => {
    const [mine, theirs] = [store.called('one'), store.called('two')];
    for (const one of [mine, theirs]) { await store.gather(JOB, await bundle([second])); await store.take(one, JOB, only(second), shown()); await store.give(one, only(second), []); }
    assert.deepEqual((await lies()).toSorted(), [mine, theirs].toSorted());
    const late = store.give(mine, only(second), [first]);
    await store.drop(mine);
    await late;
    assert.deepEqual(await lies(), [theirs]);
    assert.equal(await store.give(mine, only(second), []), 'nothing');
  });
}

contract('simulated', async () => {
  const clock = inventedClock();
  const store = inventedStore(clock.now);
  const number = (sign: string) => given(isCommitNumber, sign.repeat(40));
  const commits = { first: number('1'), second: number('2'), third: number('3'), brought: number('b') };
  const one = (name: keyof Commits, before: CommitNumber | null, text: string | null = null): InventedCommit => ({ commit: commits[name], before, prints: `text of ${name}`, text });
  const lies = new Map([one('first', null), one('second', commits.first, 'settings of second'), one('third', commits.second), one('brought', null)].map((some) => [some.commit, some]));
  return {
    store, commits, clock, again: async () => store,
    async bundle(some, after = []) { const had = new Set(after.flatMap((from) => back(lies, from) ?? [])); return comes(inventedBundle([...new Set(some.flatMap((from) => back(lies, from) ?? []))].filter((of) => !had.has(of)))); },
    lacking: async () => comes(inventedBundle([...back(lies, commits.third) ?? []].filter(({ commit }) => commit !== commits.first))),
    async unpacks(bytes, had = []) {
      const all = new Map([...had.flatMap((from) => back(lies, from) ?? []), ...commitsIn(await allOf(bytes)) ?? []].map((some) => [some.commit, some]));
      return Object.entries(commits).filter(([, commit]) => back(all, commit)).map(([name]) => name);
    },
    async breaks(mine) { store.breaks(mine); },
    lies: async () => store.names(),
  };
}, false);

contract('real', async (t, form) => {
  const place = await mkdtemp(join(tmpdir(), 'store-'));
  t.after(() => rm(place, { recursive: true, force: true }));
  const variables = { PATH: process.env.PATH, HOME: place, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Alice', GIT_AUTHOR_EMAIL: 'alice@example.com', GIT_COMMITTER_NAME: 'Alice', GIT_COMMITTER_EMAIL: 'alice@example.com' };
  const git = (cwd: string, ...args: readonly string[]) => execFileSync('git', args, { cwd, env: variables, stdio: ['ignore', 'pipe', 'ignore'] });
  const [own, clock] = [join(place, 'own'), inventedClock()];
  await mkdir(own);
  git(own, 'init', '-q', '-b', 'main', `--object-format=${form}`);
  let seconds = 0;
  async function commit(name: string, more: Readonly<Record<string, string>> = {}): Promise<CommitNumber> {
    for (const [file, text] of Object.entries({ [name]: `text of ${name}`, ...more })) await writeFile(join(own, file), text);
    git(own, 'add', '-A');
    execFileSync('git', ['commit', '-q', '-m', name], { cwd: own, env: { ...variables, GIT_COMMITTER_DATE: `${1_700_000_000 + (seconds += 1)} +0000` } });
    return given(isCommitNumber, git(own, 'rev-parse', 'HEAD').toString().trim());
  }
  const first = await commit('first');
  const second = await commit('second', { [FILE]: 'settings of second' });
  await rm(join(own, FILE));
  const third = await commit('third');
  git(own, 'checkout', '-q', '--orphan', 'alone');
  git(own, 'rm', '-q', '-r', '-f', '.');
  const commits = { first, second, third, brought: await commit('brought') };
  const openAgain = async () => { const store = await storesIn(join(place, 'kept'), clockOf(clock)); assert.ok(store !== 'no git'); return store; };
  let files = 0;
  return {
    store: await openAgain(), commits, clock, again: openAgain,
    async bundle(some, after = []) {
      const file = join(place, `bundle-${files += 1}`);
      for (const one of some) git(own, 'update-ref', `refs/taken/${one}`, one);
      git(own, 'bundle', 'create', '-q', file, ...some.map((one) => `refs/taken/${one}`), ...after.map((one) => `^${one}`));
      return comes(await readFile(file));
    },
    async lacking() {
      const file = join(place, `bundle-${files += 1}`);
      git(own, 'update-ref', 'refs/taken/lacking', third);
      // Only the settings are as long as that, and the third one has none.
      git(own, 'bundle', 'create', '-q', file, '--filter=blob:limit=15', 'refs/taken/lacking');
      return comes(await readFile(file));
    },
    async unpacks(bytes, had = []) {
      const [at, file] = [join(place, `other-${files += 1}`), join(place, `came-${files}`)];
      await mkdir(at);
      git(at, 'init', '-q', `--object-format=${form}`);
      for (const one of had) git(at, 'fetch', '-q', own, `${one}:refs/had/${one}`);
      await writeFile(file, await allOf(bytes));
      git(at, 'bundle', 'unbundle', file);
      return Object.entries(commits).filter(([, one]) => { try { git(at, 'rev-list', '--objects', '--quiet', one); return true; } catch { return false; } }).map(([name]) => name);
    },
    async lies() {
      const all = await readdir(join(place, 'kept'), { recursive: true });
      return [...new Set(all.flatMap((one) => /[0-9a-f]{24}/.exec(one)?.[0] ?? []))];
    },
    async breaks(mine) {
      const packs = join(place, 'kept/stores', mine, 'objects/pack');
      for (const one of await readdir(packs)) if (one.endsWith('.pack')) { await chmod(join(packs, one), 0o600); await writeFile(join(packs, one), 'not a pack'); }
    },
  };
}, NOT_REAL);
