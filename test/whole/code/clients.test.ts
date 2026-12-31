// What a client has on this computer, wherever and however it lies there, keeps a project of one's own from rented computers. All with Git itself.
import assert from 'node:assert/strict';
import { chmod, mkdir, rename, rm } from 'node:fs/promises';
import test from 'node:test';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import { onDisk, type RealComputer } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { CLIENT, lays, OWN, pictures, tidebook, typing } from '../../driver/typing.ts';

const long = (text: string) => `${text}\n`.repeat(60);
const FARES = long('fares');
const BOOKING = { origin: 'https://example.com/osprey/booking' };
/** `src/App.css`, as the starter of Vite lays it into each new project with React. */
const STARTER = `#root {
  max-width: 1280px;
  margin: 0 auto;
  padding: 2rem;
  text-align: center;
}

.logo {
  height: 6em;
  padding: 1.5em;
  will-change: filter;
  transition: filter 300ms;
}
.logo:hover {
  filter: drop-shadow(0 0 2em #646cffaa);
}
.logo.react:hover {
  filter: drop-shadow(0 0 2em #61dafbaa);
}

@keyframes logo-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: no-preference) {
  a:nth-of-type(2) .logo {
    animation: logo-spin infinite 20s linear;
  }
}

.card {
  padding: 2em;
}

.read-the-docs {
  color: #888;
}
`;
const licence = (who: string) => `MIT License

Copyright (c) 2024 ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

type Does = (computer: RealComputer, goes: (words?: readonly string[]) => Promise<readonly [rented: boolean, why: unknown, note: unknown]>) => Promise<void>;
/** Her own project may go to a rented computer by its card, and a client has a booking service here. */
const about = (what: string, does: Does, card: object = CLIENT) => test(`real clients: ${what}`, { skip: NOT_REAL }, async (t) => {
  const computer = await onDisk(t, foldersOf, cardsOn);
  await tidebook(computer, { '.gitignore': 'out\nnode_modules\n' }, { own: { ...OWN, rented: true }, client: card });
  await does(computer, async (words = ['make']) => {
    const { picture } = await pictures(typing(computer), computer, words);
    return [picture.may_go !== 'home' && picture.may_go.rented, picture.to_rented, picture.notes[0]];
  });
});
const GOES = [true, undefined, undefined];
const met = (name: string) => [false, 'client-file', { what: 'client-file', name }];
const unseen = (why: string, path: string) => [false, 'not-compared', { what: 'not-compared', why, path }];
const clientHas = async (computer: RealComputer, name: string, files: Readonly<Record<string, string>>, remotes: Readonly<Record<string, string>> = BOOKING) => {
  await computer.repository(name, remotes);
  await computer.puts(Object.fromEntries(Object.entries(files).map(([file, text]) => [`${name}/${file}`, text])));
  await computer.commits(name);
};
const takes = (computer: RealComputer, name = 'fares.ts', text = FARES) => computer.puts({ [`tidebook/${name}`]: text });

about('a folder of theirs behind a link is found, and a link that goes round ends', async (computer, goes) => {
  await clientHas(computer, '/srv/osprey/booking', { 'fares.ts': FARES });
  await computer.links('clients', computer.path('/srv/osprey'));
  await computer.links('round/again', computer.path('round'));
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
});
about('a folder that their card names as a link leads to it is theirs', async (computer, goes) => {
  await clientHas(computer, '/srv/osprey/booking', { 'fares.ts': FARES }, {});
  await computer.links('clients', computer.path('/srv/osprey'));
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
}, { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/clients'] } });
const NAMED = { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/harb*/**'] } };
const many = (computer: RealComputer, name: string) => Promise.all(Array.from({ length: 31 }, async (_, at) => { for (let one = 0; one < 1_000; one += 1) await mkdir(computer.path(`${name}/${at}/${one}`), { recursive: true }); }));
about('a folder that does not open is passed over where no client is expected', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await mkdir(computer.path('shut/deep'), { recursive: true });
  await chmod(computer.path('shut'), 0);
  assert.deepEqual(await goes(), GOES);
}, NAMED);
about('a folder that does not open is a doubt in the folder that their card names, and it is named', async (computer, goes) => {
  await mkdir(computer.path('harbour/shut'), { recursive: true });
  await chmod(computer.path('harbour/shut'), 0);
  assert.deepEqual(await goes(), unseen('cannot-read', computer.path('harbour/shut')));
}, NAMED);
about('a folder that does not open is a doubt in a repository of theirs, also in a hidden working copy', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await mkdir(computer.path('booking/shut'));
  await chmod(computer.path('booking/shut'), 0);
  assert.equal((await goes())[1], 'not-compared');
  await chmod(computer.path('booking/shut'), 0o755);
  assert.deepEqual(await goes(), GOES);
  await computer.git('booking', ['worktree', 'add', '-q', computer.path('.agents/one')]);
  await mkdir(computer.path('.agents/one/shut'));
  await chmod(computer.path('.agents/one/shut'), 0);
  assert.deepEqual(await goes(), unseen('cannot-read', computer.path('booking')));
});
about('files in a folder that their card names as a link leads to it count', async (computer, goes) => {
  await computer.puts({ '/srv/osprey/notes/fares.ts': FARES });
  await computer.links('harbour', computer.path('/srv/osprey'));
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
}, { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/harbour'] } });
about('a repository whose addresses nobody can read is a doubt, and it is named', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'fares.ts': FARES });
  await takes(computer);
  await computer.puts({ 'booking/.git/config': '[remote "origin\n' });
  assert.deepEqual(await goes(), unseen('cannot-read', computer.path('booking')));
});
about('more folders than anybody looks through keep nothing at home, and do not use up the look at what their card names', async (computer, goes) => {
  await many(computer, 'many');
  assert.deepEqual(await goes(), GOES);
  await clientHas(computer, 'harbour/a/b/c/booking', { 'fares.ts': FARES });
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
}, NAMED);
about('too many folders are a doubt in the folder that their card names', async (computer, goes) => {
  await many(computer, 'harbour');
  assert.deepEqual(await goes(), unseen('too-many', computer.path('harbour')));
}, { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/harbour'] } });
about('too many folders are a doubt in a repository of theirs', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await many(computer, 'booking/out');
  assert.deepEqual(await goes(), unseen('too-many', computer.path('booking')));
});
about('a repository in the folder of theirs is theirs, whatever its address says', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await clientHas(computer, 'booking/tools', { 'fares.ts': FARES }, { origin: 'https://example.org/gull/tools' });
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
});

about('what is in no commit counts in each working copy, also in one below a hidden folder', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await computer.git('booking', ['worktree', 'add', '-q', computer.path('booking/.agents/one')]);
  await computer.puts({ 'booking/.agents/one/fares.ts': FARES });
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
});
about('files in a folder that their card names count, although no repository holds them', async (computer, goes) => {
  await computer.puts({ 'harbour/notes/fares.ts': FARES, 'harbour/node_modules/x/index.js': long('of everybody') });
  await takes(computer, 'index.js', long('of everybody'));
  assert.deepEqual(await goes(), GOES);
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
  await computer.puts({ 'harbour/notes/fares.ts': long('written anew') });
  assert.deepEqual(await goes(), GOES, 'as they lie there now');
}, { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/harb*'] } });

for (const name of ['playwright.config.ts', 'tailwind.config.ts', 'LICENSE-fares.ts', 'LICENSE', '.gitattributes', 'fares.woff2']) about(`${name} counts by what stands in it`, async (computer, goes) => {
  await clientHas(computer, 'booking', { [name]: FARES });
  await takes(computer, `web/${name}`);
  assert.deepEqual(await goes(), met(`web/${name}`));
});
about('a file that has the name of one that everybody has, and another one too, counts by the other', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'tsconfig.json': FARES });
  await takes(computer, 'a/tsconfig.json');
  assert.deepEqual(await goes(), GOES);
  await takes(computer, 'b/fares.ts');
  assert.deepEqual(await goes(), met('b/fares.ts'));
  await computer.commits('tidebook');
  await computer.deletes('tidebook/b/fares.ts');
  await computer.commits('tidebook');
  assert.deepEqual(await goes(), met('b/fares.ts'), 'and where only the history has it');
});
about('what a starter writes into each project, and a licence, say nothing', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'web/src/App.css': STARTER, 'COPYING': licence('Osprey') });
  await takes(computer, 'site/App.css', STARTER);
  await takes(computer, 'deep/of-osprey.txt', licence('Osprey'));
  assert.deepEqual(await goes(), GOES);
});

for (const [what, files, words] of [
  ['packages that Git does not ignore', { 'web/.venv/lib/x.py': 'x' }, ['make']],
  ['packages of Yarn', { '.yarn/cache/x.zip': 'x' }, ['make']],
  ['packages that the command names', { 'out/.venv/lib/x.py': 'x' }, ['sh', './out/.venv/lib/x.py']],
] as const) about(`${what} go to no rented computer`, async (computer, goes) => {
  await computer.puts(Object.fromEntries(Object.entries(files).map(([name, text]) => [`tidebook/${name}`, text])));
  const [name = ''] = Object.keys(files);
  const folder = /^.*(\.venv|\.yarn\/cache)/.exec(name)?.[0];
  assert.deepEqual(await goes(words), [false, 'packages', { what: 'packages', folder }]);
});
about('packages of a folder in no repository go to no rented computer', async (computer) => {
  await lays(computer, { own: { ...OWN, rented: true, recognise: { ...OWN.recognise, folders: ['~/loose'] } } });
  await computer.deletes('config/areas/client.json');
  await computer.puts({ 'loose/a.js': 'a', 'loose/node_modules/x/index.js': 'x' });
  const { picture } = await pictures(typing(computer), computer, ['make'], 'loose');
  assert.deepEqual([picture.may_go !== 'home' && picture.may_go.rented, picture.to_rented], [false, 'packages']);
});
about('a file of a second project that the command takes along brings the area of that one', async (computer) => {
  await lays(computer, { films: { ...OWN, name: 'Films', rented: true, recognise: { repositories: ['example.com/films/*'], words: ['Films'] } } });
  await clientHas(computer, 'cutter', { 'tool.sh': 'echo cut' }, { origin: 'https://example.com/films/cutter' });
  const { found, picture } = await pictures(typing(computer), computer, ['sh', '../cutter/tool.sh']);
  assert.deepEqual([(found as { also?: unknown }).also, picture.may_go !== 'home' && picture.may_go.rented], [['Films'], true]);
}, { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['Osprey'] } });
about('packages in a commit are code and go', async (computer, goes) => {
  await computer.puts({ 'tidebook/.yarn/cache/x.zip': 'x' });
  await computer.commits('tidebook');
  assert.deepEqual(await goes(), GOES);
});

about('a working copy that Git has forgotten, and a repository beside its working copies, are read', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await computer.copies('side', 'booking');
  await rm(computer.path('booking/.git/worktrees'), { recursive: true });
  assert.deepEqual(await goes(), GOES);
  await computer.puts({ 'side/fares.ts': FARES });
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
  await computer.deletes('side');
  await computer.deletes('booking');
  await clientHas(computer, 'around', { 'a.ts': long('a') });
  await rename(computer.path('around/.git'), computer.path('around/.bare'));
  await computer.git('around/.bare', ['config', 'core.bare', 'true']);
  await computer.puts({ 'around/.git': 'gitdir: ./.bare\n' });
  assert.deepEqual(await goes(), GOES);
  await computer.puts({ 'around/fares.ts': FARES });
  assert.deepEqual(await goes(), met('fares.ts'));
});
about('a repository of theirs that counts in another way cannot be compared, and it is named', async (computer, goes) => {
  await mkdir(computer.path('booking'));
  await computer.git('booking', ['init', '-q', '-b', 'main', '--object-format=sha256']);
  await computer.git('booking', ['remote', 'add', 'origin', BOOKING.origin]);
  await computer.puts({ 'booking/a.ts': long('a') });
  await computer.commits('booking');
  assert.deepEqual(await goes(), unseen('counts-otherwise', computer.path('booking')));
});
about('of a repository of hers around their folder only that folder is theirs, now and before', async (computer, goes) => {
  await clientHas(computer, 'work', { 'own.ts': long('own'), 'harbour/fares.ts': FARES, 'harbour/old.ts': long('old') }, { origin: 'https://example.com/brook/work' });
  await computer.deletes('work/harbour/old.ts');
  await computer.commits('work');
  await takes(computer, 'own.ts', long('own'));
  assert.deepEqual(await goes(), GOES);
  await takes(computer, 'x.ts', long('old'));
  assert.deepEqual(await goes(), met('x.ts'));
  await computer.deletes('tidebook/x.ts');
  await takes(computer);
  assert.deepEqual(await goes(), met('fares.ts'));
}, { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['~/work/harbour/**'] } });
about('an unchanged repository of theirs is counted once, and a new commit is seen', async (computer, goes) => {
  await clientHas(computer, 'booking', { 'a.ts': long('a') });
  await takes(computer);
  assert.deepEqual([await goes(), await goes()], [GOES, GOES]);
  await computer.puts({ 'booking/fares.ts': FARES });
  await computer.commits('booking');
  await computer.deletes('booking/fares.ts');
  assert.deepEqual(await goes(), met('fares.ts'));
});
