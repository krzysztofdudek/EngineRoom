import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { unquoted, leavingIn } from '../../../src/code/domain/exported.ts';
import { isCopy, isEverywhere, isPacked, lookForWords, metIn, says, sharedWith } from '../../../src/code/domain/strangers.ts';
import { addressOf, hostOf, canMean, means, patternOf, withHost } from '../../../src/code/domain/address.ts';
import { actsOutside, isInContainer, namedBy, systemOf } from '../../../src/code/domain/command.ts';
import { holds, isNamed, names } from '../../../src/code/domain/folders.ts';
import { readJson } from '../../../src/code/domain/json.ts';
import { isBuilt, isNamedLikeBuilt } from '../../../src/code/domain/packages.ts';
import { isOfMany, isOfSystem, isTemporary, joined, partsOf, pathsIn, relative, staysInside } from '../../../src/code/domain/paths.ts';
import { lookThrough, secretIn, secretInWords, secretName } from '../../../src/code/domain/secrets.ts';
import type { Named } from '../../../src/code/domain/settings.ts';
import { filesIn } from '../../../src/shared/domain/held.ts';
import { isAddress, isCommandWord, isWholePath } from '../../../src/shared/domain/texts.ts';

const path = (text: string) => given(isWholePath, text);
const address = (text: string) => given(isAddress, text);

test('every way to write an address names the same repository, and what is unclear names none', () => {
  for (const said of ['git@example.com:brook/tidebook.git', 'example.com:brook/tidebook', 'https://example.com/brook/tidebook', 'https://alice@example.com/Brook/Tidebook.git/', 'ssh://git@example.com:22/brook/tidebook.git', 'git+ssh://example.com/brook/tidebook', 'HTTPS://EXAMPLE.COM/brook/tidebook.GIT', 'git://example.com//brook/tidebook'])
    assert.equal(addressOf(said), 'example.com/brook/tidebook', said);
  assert.equal(addressOf('git@example.com:brook/ferries/tidebook.git'), 'example.com/brook/ferries/tidebook');
  for (const said of ['', '/srv/git/tidebook.git', '../tidebook', 'file:///srv/tidebook', 'C:\\tidebook', 'C:/tidebook', 'https://example.com', 'https://example.com/', 'git@example.com:', 'https://example.com/brook/../osprey', 'https://example.com/brook//tidebook', 'https://example.com/brook/./tidebook', 'ftp://example.com/brook/tidebook'])
    assert.equal(addressOf(said), null, said);
});

test('a pattern of a card means what a person would say it means', () => {
  const table: readonly (readonly [pattern: string, address: string, lets: boolean, keeps: boolean])[] = [
    ['example.com/brook/*', 'example.com/brook/tidebook', true, true], ['example.com/brook/*', 'example.com/brook/ferries/tidebook', false, true],
    ['example.com/brook/*', 'example.com/brooks/tidebook', false, false], ['example.com/brook/tidebook', 'example.com/brook/tidebook', true, true],
    ['example.com/brook/tidebook', 'example.com/brook/tidebook/deep', false, true], ['example.com/brook/tide*', 'example.com/brook/tidebook', true, true], ['example.com/brook/*book', 'example.com/brook/tidebook', true, true],
    ['example.com/brook/t*b*k', 'example.com/brook/tidebook', true, true], ['example.com/brook/t*x*k', 'example.com/brook/tidebook', false, false], ['example.com/brook/tidebook*book', 'example.com/brook/tidebook', false, false],
    ['example.com/*/tidebook', 'example.com/brook/tidebook', true, true], ['*/brook/*', 'example.com/brook/tidebook', true, true], ['*', 'example.com/brook/tidebook', true, true], ['example.com/*', 'example.com/brook/tidebook', false, true],
    ['brook/tidebook', 'example.com/brook/tidebook', false, true], ['brook/tidebook', 'example.net/ferries/brook/tidebook', false, true], ['brook/*', 'example.com/brook/tidebook', false, true], ['brook/*', 'brook/tidebook', false, true], ['brook/tide*', 'example.com/brook/tidebook', false, true],
    ['brook/tidebook', 'example.com/brook/letters', false, false], ['brook/tidebook', 'example.com/osprey/tidebook', false, false], ['tidebook/brook', 'example.com/brook/tidebook', false, false], ['letters/brook', 'example.com/osprey/letters', false, false],
    ['mainland/brook/tidebook', 'example.com/brook/tidebook', false, true], ['work/brook/tidebook', 'work/brook/tidebook', true, true], ['example.com/brook/tidebook', 'work/brook/tidebook', false, true], ['example.com/brook/tidebook', 'example.net/brook/tidebook', false, false],
    ['example.com/brook', 'example.com/brook/tidebook', false, true], ['example.com/brook/tidebook/tree/main', 'example.com/brook/tidebook', false, true], ['brook/tidebook/tree/main', 'example.com/brook/tidebook', false, true],
  ];
  for (const [pattern, of, lets, keeps] of table) assert.deepEqual([means(pattern, address(of)), canMean(pattern, address(of))], [lets, keeps], `${pattern} and ${of}`);
  for (const [said, meant] of [['Example.com/Brook/*', 'example.com/brook/*'], ['git@example.com:brook/letters.git', 'example.com/brook/letters'], ['*', '*'], ['https://example.com/brook/letters', 'example.com/brook/letters'], ['Brook/Letters', 'brook/letters'], ['letters', null], ['', null], ['example.com/brook/[ab]', null], ['example.com/../x', null], ['example.com//x', null]] as const) assert.equal(patternOf(said), meant, said);
});

test('a link stays inside only when it says the way from where it lies, and never goes up behind a name', () => {
  for (const [name, leads, is] of [['a', 'b', true], ['a', './b/c', true], ['a', '.', true], ['a', '..', false], ['a', '../b', false], ['a', '/b', false], ['d/a', '../b', true], ['d/a', '..', true], ['d/a', '../../b', false], ['d/e/a', '.././../b/', true], ['d/a', 'b/../c', false], ['d/a', '../b/../../c', false], ['a', '..b', true]] as const)
    assert.equal(staysInside(name, leads), is, `${name} -> ${leads}`);
});

test('only the host of an address is asked and replaced', () => {
  for (const [url, host, after] of [['work@work:brook/tidebook', 'work', 'work@example.com:brook/tidebook'], ['ssh://example.net/brook/example.net', 'example.net', 'ssh://example.com/brook/example.net'], ['ssh://git@example.net:22/brook/x', 'example.net', 'ssh://git@example.com:22/brook/x'], ['https://example.net/brook/x', null, 'https://example.net/brook/x'], ['/srv/x', null, '/srv/x'], ['-oProxy:x', null, '-oProxy:x']] as const)
    assert.deepEqual([hostOf(url), withHost(url, 'example.com')], [host, after], url);
});

test('a folder on a card means itself and all below it', () => {
  const table: readonly (readonly [string, string, boolean, boolean])[] = [
    ['/home/alice/films/**', '/home/alice/films', true, true], ['/home/alice/films', '/home/alice/films/a/b', true, false], ['/home/alice/films/*', '/home/alice/films/a', true, true],
    ['/home/alice/films', '/home/alice/films2', false, false], ['/home/alice/*/raw', '/home/alice/a/raw/b', true, false], ['/home/alice/*/raw', '/home/alice/a/b/raw', false, false], ['/home/alice/films', '/home/alice', false, true], ['/home/alice/films', '/', false, true],
  ];
  for (const [pattern, folder, isNamedBy, isAbove] of table) assert.deepEqual([names(path(pattern), path(folder)), holds(path(folder), path(pattern))], [isNamedBy, isAbove], `${pattern} and ${folder}`);
  for (const [pattern, file, is] of [['test/keys/*', 'test/keys/a', true], ['test/keys/*', 'test/keys/a/b', true], ['test/keys', 'test/keys/a', true], ['test/keys/*', 'test/keys2/a', false], ['*.pem', 'a.pem', true], ['*.pem', 'deep/a.pem', false], ['**/*.pem', 'very/deep/a.pem', true], ['**/*.pem', 'a.pem', true], ['./a', 'a', true], ['a', 'b/a', false], ['.', 'a', false], ['a.b', 'axb', false]] as const)
    assert.equal(isNamed([pattern], file), is, `${pattern} and ${file}`);
});

const letters = (count: number) => 'Ab3x'.repeat(count).slice(0, count);
const [BEGIN, END] = ['-----BEGIN', 'KEY-----'];
test('passwords are known by their shape, and nothing that only looks a little like one', () => {
  const found: readonly (readonly [string, string | null])[] = [
    [`${BEGIN} OPENSSH PRIVATE ${END}\n${letters(64)}`, 'private-key'], [`${BEGIN} PRIVATE ${END}\\n${letters(64)}`, 'private-key'], [`${BEGIN} RSA PRIVATE ${END}\nProc-Type: 4,ENCRYPTED\n\n${letters(64)}`, 'private-key'],
    [`AK${'IA'}${'ABCD1234'.repeat(2)}`, 'token'], [`gi${'thub_pat_'}${letters(60)}`, 'token'], [`sk${'-ant-'}${letters(40)}`, 'token'], [`sk${'_live_'}${letters(24)}`, 'token'], [`xo${'xb-'}${letters(30)}`, 'token'], [`AI${'za'}${letters(35)}`, 'token'],
    [`gl${'pat-'}${letters(20)}`, 'token'], [`np${'m_'}${letters(36)}`, 'token'], [`h${'f_'}${letters(34)}`, 'token'], [`ts${'key-auth-'}${letters(12)}`, 'token'], [`ey${'J'}${letters(20)}.ey${'J'}${letters(20)}.${letters(24)}`, 'token'],
    [`postgres://alice:${letters(12)}@example.com/db`, 'password'], [`"password": "${letters(24)}"`, 'password'], [`api_key = '${letters(24)}'`, 'password'],
    [`PassWord  :  "${letters(24)}"`, 'password'], [`AUTH-TOKEN="${letters(400)}"`, 'password'], [`REDIS://:x:y REDIS://alice:${letters(8)}@Example.com`, 'password'], [`x://${'u'.repeat(100)}:${letters(200)}@example.com`, null], [`xy://${'u'.repeat(100)}:${letters(200)}@example.com`, 'password'],
  ];
  for (const [text, kind] of found) {
    assert.equal(secretIn(`before ${text} after`), kind, text.slice(0, 20));
    const look = lookThrough([]);
    const bytes = new TextEncoder().encode(text);
    assert.equal(look(bytes.subarray(0, 9)) ?? look(bytes.subarray(9)), kind, 'cut into two pieces');
  }
  for (const text of [`${BEGIN} PUBLIC ${END}\n${letters(64)}`, `${BEGIN} PRIVATE ${END}\n...`, 'sk-short', 'password = "please-write-one-of-your-own"', 'const secret = "config.server.Password123.value"', 'https://alice@example.com/x', 'postgres://user:${PASSWORD}@example.com', 'a'.repeat(5000)]) assert.equal(secretIn(text), null, text.slice(0, 40));
  assert.equal(secretIn('one ferry-harbour-19 two', ['ferry-harbour-19']), 'value-of-this-computer');
  assert.equal(secretIn('anything', ['']), null);
  const look = lookThrough(['Übung/Zażółć']);
  assert.equal(look(new TextEncoder().encode('x Übung/Zażółć')), 'value-of-this-computer', 'letters outside English count by their bytes');
  // Put together here, so that no text in this file has the shape of one.
  const signIn = (user: string, password: string, host: string) => `postgres://${user}:${password}@${host}/app`;
  const POSTGRES = 'postgres';
  for (const [user, password, host, kind] of [
    [POSTGRES, POSTGRES, 'localhost:5432', null], ['username', 'password', '127.0.0.1', null], ['tidebook', 'tidebook', 'localhost', null], ['username', 'password', 'example.com', null], ['admin', 'password123', '0.0.0.0', null],
    ['alice', letters(12), 'localhost', 'password'], [POSTGRES, POSTGRES, 'db.example.org', 'password'], [POSTGRES, POSTGRES, 'localhost.example.org', 'password'], [POSTGRES, POSTGRES, 'kettle:5432', 'password'],
  ] as const) assert.equal(secretIn(`psql "${signIn(user, password, host)}"`), kind, `${user} at ${host}`);
  assert.equal(secretIn(`${signIn(POSTGRES, POSTGRES, 'localhost')} ${signIn('alice', letters(12), 'example.com')}`), 'password', 'the second one of two');
  const [pieces, whole] = [lookThrough([]), signIn(POSTGRES, POSTGRES, 'localhost')];
  assert.deepEqual([whole.slice(0, -8), whole.slice(-8)].map((piece) => pieces(new TextEncoder().encode(piece))), [null, null], 'a piece that ends in the host');
  for (const [name, kind] of [['.env', 'file-of-passwords'], ['a/.env.local', 'file-of-passwords'], ['.env.example', null], ['env.ts', null], ['x/.netrc', 'file-of-passwords'], ['id_ed25519', 'key-file'], ['id_ed25519.pub', null], ['a.P12', 'key-file'], ['.envrc', null]] as const) assert.equal(secretName(name), kind, name);
  for (const words of [['x', '--token', 'abc'], ['x', '--api-key=abc'], ['x', '-H', `Authorization: Bearer ${letters(24)}`], ['x', '--db-password', 'p'], [`gh${'p_'}${letters(36)}`]]) assert.equal(secretInWords(words), true, words.join(' '));
  for (const words of [['npm', 'test'], ['x', '--token'], ['x', '--no-token', '--fast'], ['x', '--tokens', '5'], ['node', 'token', 'x']]) assert.equal(secretInWords(words), false, words.join(' '));
});

test('what acts on the outside is known by its words', () => {
  for (const text of ['git push', 'git  push origin main', 'npm publish', 'npm test && npm publish', 'gh pr create', 'docker push x', './scripts/deploy.sh', 'npm run deploy', 'make release', 'npm run deploy:production', 'yarn release', 'pnpm run publish', 'just deploy', 'bash -e scripts/deploy.sh now', 'node scripts/publish.mjs', 'CI=1 ./release', 'env A=1 vercel --prod', 'npx vercel', 'npm ci && netlify deploy', 'uv run deploy.py', 'scp a b', 'sh -c (cd x; ./deploy)']) assert.ok(actsOutside(text), text);
  for (const text of ['npm test', 'git status', 'node test/deploy-plan.test.ts', 'npm run published', 'grep push', 'docker build .', 'npm run test:deployed', 'npm run test:release', 'npm run build:release', 'npm run release:check', 'pytest tests/deploy', 'pytest tests/release', 'vitest run src/publish', 'npm test -- vercel', 'cargo build --release', 'node --test test/publish.test.ts', 'grep -r deploy src', 'node test/run.mjs release']) assert.equal(actsOutside(text), null, text);
  for (const words of [['docker', 'exec', 'x', 'npm', 'test'], ['docker', 'compose', '-f', 'a.yml', 'exec', 'web', 'x'], ['devcontainer', 'exec', '--workspace-folder', '.', 'x'], ['sh', '-c', 'docker exec x y'], ['/usr/bin/docker', 'container', 'exec', 'x']]) assert.equal(isInContainer(words), true, words.join(' '));
  for (const words of [['docker', 'run', 'x'], ['npm', 'exec', 'x'], ['docker', 'build', 'exec']]) assert.equal(isInContainer(words), false, words.join(' '));
});

test('the first job of the settings that the words are gives what holds for them', () => {
  const jobs = ['npm test *', 'npm test', 'npm run e2e', './tools/check *', 'node *.ts'].map((command) => ({ command: given(isCommandWord, command) }) as Named);
  for (const [words, command] of [['npm test', 'npm test *'], ['npm test a b', 'npm test *'], ['npm run e2e', 'npm run e2e'], ['npm run e2e x', undefined], ['npm', undefined], ['tools/check x', './tools/check *'], ['./tools/check', './tools/check *'], ['npm tests', undefined], ['node a.ts', undefined], ['node *.ts', 'node *.ts']] as const) assert.equal(namedBy(jobs, words.split(' '))?.command, command, words);
  assert.equal(namedBy(jobs, ['npm', 'run e2e']), undefined, 'where a quote was is not guessed');
  for (const [command, words, isIt] of [
    ['"my tools/check.sh" *', ['my tools/check.sh', 'all'], true], ["'./my tools/check.sh'", ['my tools/check.sh'], true], ['my\\ tools/check.sh *', ['./my tools/check.sh'], true], ['bash "my tools"/check.sh', ['bash', 'my tools/check.sh'], true],
    ['my tools/check.sh *', ['my tools/check.sh'], false], ['"my tools/check.sh" *', ['my', 'tools/check.sh'], false], ['grep \\.ts', ['grep', '\\.ts'], true], ["say don't *", ['say', "don't", 'x'], true],
  ] as const) assert.equal(namedBy([{ command: given(isCommandWord, command) } as Named], words) !== undefined, isIt, command);
  for (const [asked, named, several, system] of [[undefined, undefined, false, 'any'], [undefined, undefined, true, 'no-system'], ['linux', undefined, true, 'linux'], [undefined, 'macos', true, 'macos'], ['linux', 'any', true, 'linux'], ['any', 'linux', true, 'linux'], ['macos', 'linux', true, 'another-system']] as const) assert.equal(systemOf(asked, named, several), system, `${asked} ${named}`);
});

test('paths are read as a shell would find them', () => {
  for (const [from, to, whole] of [['/a/b', '../c', '/a/c'], ['/a', './b//c/', '/a/b/c'], ['/a', '/../x', '/x'], ['/a', '', '/a']] as const) assert.equal(joined(from, to), whole);
  for (const [from, to, way] of [['/a/b', '/a/c', '../c'], ['/a', '/a/b/c', 'b/c'], ['/a', '/a', '.'], ['/a/b/c', '/x', '../../../x']] as const) assert.equal(relative(from, to), way);
  assert.deepEqual([partsOf('--config=/tmp/a=b'), partsOf('a=b'), partsOf('-x')], [{ before: '--config=', path: '/tmp/a=b' }, { before: '', path: 'a=b' }, { before: '', path: '-x' }]);
  const known = { home: path('/home/alice'), temporary: [path('/tmp'), path('/')] };
  for (const [one, many, temporary] of [['/', true, false], ['/home', true, false], ['/home/alice', true, false], ['/home/alice/.config', true, false], ['/home/alice/x', false, false], ['/tmp', true, true], ['/tmp/x', false, true], ['/srv/x', false, false]] as const) assert.deepEqual([isOfMany(one, known), isTemporary(one, known)], [many, temporary], one);
  assert.deepEqual(['/usr/bin/node', '/etc', '/home/alice/usr', '/usrx/a', '/Applications/X.app'].map(isOfSystem), [true, true, false, false, true]);
  assert.deepEqual(pathsIn('cd /tmp/x && node "/home/alice/a.ts" --at=/srv/y;ls /usr/bin ./tmp/z https://example.com/tmp/no /tmp/x'), ['/tmp/x', '/home/alice/a.ts', '/srv/y']);
});

test('a file that a person wrote is read whole, or the line is named where it stops being JSON', () => {
  assert.deepEqual(readJson('\uFEFF{ "a": [1, -2.5e3, true, null, "\\u0041\\n"], "b": {} }'), { json: { a: [1, -2500, true, null, 'A\n'], b: {} }, twice: [] });
  assert.deepEqual(readJson('{\n "a": 1,\n "b": 2,\n "a": 3 }'), { json: { a: 3, b: 2 }, twice: [{ field: 'a', line: 4 }] });
  for (const [text, line, wants] of [['{\n "a": 1\n "b": 2 }', 2, 'comma'], ['{ "a": 1,\n}', 2, null], ['', 1, null], ['{}\n{}', 2, null], ['{ a: 1 }', 1, null], ['[1\n', 2, null], ["{ 'a': 1 }", 1, null], ['01', 1, null], ['"a\nb"', 1, null], ['[1, 2\n 3]', 1, 'comma'], ['{ "a" 1 }', 1, null], ['['.repeat(200), 1, null]] as const) assert.deepEqual(readJson(text), { line, wants }, text.slice(0, 20));
  const { json } = readJson('{ "__proto__": { "x": 1 } }') as { json: Record<string, unknown> };
  assert.deepEqual([Object.hasOwn(json, '__proto__'), ({} as Record<string, unknown>).x], [true, undefined]);
});

test('what was built for one system is known by its name or its first bytes', () => {
  assert.deepEqual(['x.node', 'libx.so.1.2', 'x.dll', 'x.js', 'node'].map(isNamedLikeBuilt), [true, true, true, false, false]);
  assert.deepEqual([[0x7f, 0x45, 0x4c, 0x46], [0xcf, 0xfa, 0xed, 0xfe], [0x4d, 0x5a, 0, 0], [0x23, 0x21, 0x2f, 0x75], []].map((bytes) => isBuilt(Uint8Array.from(bytes))), [true, true, true, false, false]);
});

test('a word is found in letters of any size, across two pieces, and in two bytes for a sign', () => {
  const ODD = 'Übung/Zażółć';
  const bytes = (text: string) => new TextEncoder().encode(text);
  const twice = (text: string) => Uint8Array.from([...text].flatMap((sign) => [sign.charCodeAt(0), sign.charCodeAt(0) >> 8]));
  const finds = (...pieces: readonly Uint8Array[]) => { const look = lookForWords(['Osprey', ODD]); return pieces.map((piece) => look(piece)).includes(true); };
  for (const [what, pieces, found] of [
    ['large letters', [bytes('x OSPREY y')], true], ['two pieces', [bytes('x osp'), bytes('rey')], true], ['a sign cut in two', [bytes(ODD).slice(0, 1), bytes(ODD).slice(1)], true], ['an accent of its own', [bytes(ODD.normalize('NFD'))], true],
    ['two bytes', [twice('to Osprey')], true], ['two bytes at an odd place', [Uint8Array.of(1), twice(ODD)], true], ['another word', [bytes('os prey'), bytes('gull')], false],
  ] as const) assert.equal(finds(...pieces), found, what);
  assert.deepEqual([says('a/Osprey/b', ['osprey']), says('osprey', [])], [true, false]);
  assert.deepEqual([['a.PDF', []], ['a.txt', [0x50, 0x4b, 3, 4]], ['a.txt', [0x50, 0x4b]], ['zip', []]].map(([name, begins]) => isPacked(name as string, Uint8Array.from(begins as number[]))), [true, true, false, false]);
  assert.deepEqual(['LICENSE', 'x/OFL.txt', 'a.woff2', 'x/licenses.ts', 'LICENSE/a.ts'].map(isEverywhere), [true, true, true, false, false]);
});

const MIT = 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';
test('one file in common with a client is enough, but for what everybody has, what a starter writes and a licence', async () => {
  const STARTERS = [['file.svg', '004145cddf3f9db91b57b9cb596683c8eb420862'], ['AGENTS.md', '706ebbb4cbed1413a0e2e3dab0b14e384fb35331']] as const;
  const theirs = { files: new Set(['a1', 'a2']), commits: new Set(['c1']) };
  const met = (name: string, { number = 'a1', commit = 'c2', text = 'x'.repeat(300) as string | null, bytes = text?.length ?? 30_000, also = [] as readonly string[] }: { number?: string; commit?: string; text?: string | null; bytes?: number; also?: readonly string[] } = {}) =>
    metIn(theirs, { files: [{ name: 'own.ts', number: 'b1' }, { name, number }], commits: [commit] }, { but: async () => ({ files: also.map((one) => ({ name: one, number })), commits: [] }), written: async () => ({ bytes, text }) });
  for (const name of ['src/fares.ts', 'tsconfig.ts', 'package-lock.json', 'vendor/tsconfig.json/x.ts', 'web/tsconfig.app.json', 'min.js', 'x.min.js/fares.ts', 'x.min.ts', 'LICENSE', 'license-mit.txt', 'fonts/a.woff2', 'gradlew', 'eslint.config.js']) assert.deepEqual(await met(name), { name }, name);
  for (const name of ['tsconfig.json', 'web/tsconfig.json', '.gitignore', 'a/.gitignore', 'a/.editorconfig', '.gitattributes', 'a/.gitattributes', 'web/gsap.min.js', 'x.min.css']) assert.equal(await met(name), 'nothing', name);
  assert.deepEqual(await met('a/tsconfig.json', { also: ['c/tsconfig.json', 'b/fares.ts'] }), { name: 'b/fares.ts' });
  for (const text of [MIT, `MIT License\n\nCopyright (c) 2024 Osprey\n\n${MIT.replaceAll(' ', '\n')}`]) assert.equal(await met('of-osprey.txt', { text }), 'nothing');
  assert.deepEqual([await met('x', { text: `${MIT} And the fares.` }), await met('x', { text: `${'fares '.repeat(100)}${MIT}` }), await met('x', { text: null })], [{ name: 'x' }, { name: 'x' }, { name: 'x' }], 'a licence with more in it');
  assert.equal(await met('x.ts', { bytes: 200 }), 'nothing');
  for (const [name, number] of STARTERS) assert.equal(await metIn({ files: new Set([number]), commits: new Set() }, { files: [{ name, number }], commits: [] }, { but: async () => 'could not ask', written: async () => 'could not ask' }), 'nothing', name);
  assert.deepEqual([await met('x.ts', { number: 'b2' }), await met('x.ts', { number: 'b2', commit: 'c1' }), await met('one\ntwo.ts')], ['nothing', { name: null }, { name: 'one?two.ts' }]);
  assert.equal(await metIn({ files: new Set(['a1']), commits: new Set() }, { files: [{ name: 'a.ts', number: 'abcd' }], commits: ['abce'] }, { but: async () => 'could not ask', written: async () => 'could not ask' }), 'counts otherwise');
});

test('a copy shares a quarter of the files that can be compared, or a commit, and nobody compares two ways to count', () => {
  const kept = (files: readonly string[], commits: readonly string[] = []) => ({ files: new Set(files), commits: new Set(commits) });
  const held = (...files: readonly (readonly [string, string, number?])[]) => ({ files: files.map(([name, number, bytes = 201]) => ({ name, number, bytes })), commits: ['c1'] });
  assert.deepEqual([kept([]), kept(['cd']), kept(['cdef']), kept(['cd', 'cdef']), kept([], ['cdef'])].map((one) => sharedWith(one, held(['a', 'ab'])) !== null), [true, true, false, false, false]);
  assert.deepEqual(sharedWith(kept(['a1', 'a2', 'a3', 'a4']), held(['a', 'a1'], ['b', 'a1'], ['short', 'a2', 200], ['LICENSE', 'a3'], ['own', 'b1'])), { files: ['a', 'b'], of: 3, hasCommit: false });
  assert.equal(sharedWith(kept([], ['c1']), held())?.hasCommit, true);
  for (const [files, of, hasCommit, is] of [[0, 0, false, false], [0, 9, true, true], [1, 4, false, true], [1, 5, false, false], [3, 12, false, true], [2, 9, false, false]] as const) assert.equal(isCopy({ files: Array<string>(files).fill('a'), of, hasCommit }), is, `${files} of ${of}`);
  assert.deepEqual(filesIn('100644 blob a1      12\ta b\n.ts\x00160000 commit a2       -\tlib\x00'), [{ name: 'a b\n.ts', number: 'a1', bytes: 12 }]);
});

test('how far a history was read is said by the commits on which no other one stands yet, and never of the last', async () => {
  const [a, b, c, d] = ['a1', 'b2', 'c3', 'd4'].map((two) => two.repeat(20));
  const commit = (mark: number, number: string | undefined, ...from: string[]) => `commit refs/x\nmark :${mark}\noriginal-oid ${number}\ndata 0\n${from.map((one, nth) => `${nth ? 'merge' : 'from'} ${one}\n`).join('')}M 100644 :1 a\n\n`;
  async function* printed() { yield Buffer.from(`blob\nmark :1\noriginal-oid ${'e5'.repeat(20)}\ndata 1\nx\nreset refs/x\n${commit(2, a)}${commit(3, b, ':2')}reset refs/x\n${commit(4, c, 'f6'.repeat(20))}${commit(5, d, ':3', ':4')}blob\nmark :6\ndata 0\n${commit(7, 'e5'.repeat(20), ':5')}`); }
  const out: unknown[] = [];
  for await (const one of leavingIn(printed())) if (one !== 'cut' && 'through' in one) out.push(one.through);
  assert.deepEqual(out, [[a], [b], [b, c], [d]]);
});
test('whoever stops reading what Git exports ends it', async () => {
  let isEnded = false;
  async function* printed() { try { yield Buffer.from('blob\nmark :1\ndata 1\nx\n'); yield Buffer.from('blob\n'); } finally { isEnded = true; } }
  for await (const _ of leavingIn(printed())) break;
  assert.ok(isEnded);
});
test('what Git exports is read in pieces of any size, and nothing in it is passed over', async () => {
  assert.deepEqual(['a b', '"a\\tb\\"\\\\"', `"${[...Buffer.from('Übung/Zażółć')].map((byte) => `\\${byte.toString(8).padStart(3, '0')}`).join('')}"`].map(unquoted), ['a b', 'a\tb"\\', 'Übung/Zażółć']);
  const export_ = 'feature done\nblob\nmark :1\ndata 5\nM 1 x\nblob\nmark :2\ndata 0\n\nreset refs/x\ncommit refs/x\nmark :3\nauthor A <a@example.com> 0 +0000\ncommitter A <a@example.com> 0 +0000\ndata 3\nmsgfrom :9\nM 100644 :1 a b\nM 100755 :2 "x\\ty"\nM 160000 aaaaaaaa lib\nD old\n\ndone\n';
  const read = async (text: string, size: number) => {
    const out: unknown[] = [];
    async function* pieces() { for (let at = 0; at < text.length; at += size) yield Buffer.from(text.slice(at, at + size)); }
    const texts = new Map<number, string>();
    for await (const one of leavingIn(pieces())) if (one === 'cut') out.push(one); else if ('through' in one) continue; else if ('piece' in one) texts.set(one.file, (texts.get(one.file) ?? '') + Buffer.from(one.piece).toString()); else out.push([one.lies, texts.get(one.file) ?? '']);
    return out;
  };
  for (const size of [1, 7, 10_000]) assert.deepEqual(await read(export_, size), [['', 'msg'], ['a b', 'M 1 x'], ['x\ty', '']], `${size}`);
  assert.ok((await read(export_.slice(0, 35), 4)).includes('cut'), 'it broke off in a file');
  assert.ok((await read('blob\nmark :1\ndata 1\nx\nrename a b\n', 4)).includes('cut'), 'a line that nobody knows');
  assert.ok((await read('commit refs/x\nM 100644 inline a\n', 4)).includes('cut'), 'a file whose text is not named');
});
