import assert from 'node:assert/strict';
import test from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import type { Card } from '../../../src/code/domain/cards.ts';
import type { MayGo } from '../../../src/code/domain/found.ts';
import type { Settings } from '../../../src/code/domain/settings.ts';
import { areasHere, areasOnlyHere, besides, both, keepsProject, keptNames, keptOf, letsRent, mayTell, rootsOf, together, whose, wordsOfOthers, type Laid, type Lying, type Place } from '../../../src/code/domain/whose.ts';
import { readCard } from '../../../src/code/forms/card.ts';
import { readProject } from '../../../src/code/forms/project.ts';
import { isName, isWholePath } from '../../../src/shared/domain/texts.ts';
import { savedOf } from '../../driver/saved.ts';
import { CLIENT, OWN, SETTINGS } from '../../driver/typing.ts';

const [HOME, HERE] = [given(isWholePath, '/home/alice'), given(isName, 'Heron')];
const card = (json: unknown, called = 'own') => readCard(typeof json === 'string' ? json : JSON.stringify(json), called, HOME);
const laid = (...cards: readonly unknown[]): readonly Laid[] => cards.map((json, at) => ({ file: given(isWholePath, `/home/alice/areas/${at}.json`), card: card(json, `card-${at}`) }));

test('a saved card and saved settings read as they always did', () => {
  assert.deepEqual(card(savedOf('code/card', 1)), { name: 'Own work', kind: 'own', repositories: ['example.com/brook/*'], folders: ['/home/alice/films/**'], words: null, heavy_on: ['Anvil', 'Heron'], rented: true, stays: ['example.com/brook/letters'], as_you: ['example.com/brook/computers'], seen_outside: 'counts', wrong: [] });
  const read = readProject(savedOf('code/project', 1));
  assert.ok('settings' in read);
  const { not_secret, history, jobs } = read.settings as Settings;
  assert.deepEqual([not_secret, history, jobs.length], [['test/keys/*'], [], 3]);
  const none = { variables: [], volumes: [], quiet_minutes: null, cores: null, remember: true, gap: null, needs: [], shares: null };
  const npm = { prepare: { text: 'npm ci', again_for: ['package-lock.json'] }, keep: ['node_modules'] };
  assert.deepEqual(jobs, [
    { ...none, ...npm, command: 'npm test *', name: 'Unit tests', system: 'any', programs: [{ name: 'node', least: '24' }], bring: [], minutes: null, rent: null },
    { ...none, ...npm, command: 'npm run e2e *', name: 'Browser tests', system: 'linux', programs: [{ name: 'node', least: '24' }, { name: 'docker', least: null }], bring: ['report/*'], minutes: 20, rent: 'no' },
    { ...none, command: 'npm run build:mac', name: 'The Mac app', system: 'macos', programs: [], prepare: null, keep: [], bring: ['dist/Tidebook.dmg'], minutes: null, rent: null },
  ]);
});

test('what is wrong on a card is read in the way that lets nothing out', () => {
  const strict: readonly (readonly [field: string, value: unknown, reads: unknown])[] = [['kind', 'mine', 'client'], ['heavy_on', 'Anvil', []], ['heavy_on', ['Anvil', 5], []], ['rented', 'yes', false], ['stays', 'x', ['*']], ['stays', ['example.com/brook/a', 'letters'], ['*']], ['as_you', 1, []], ['seen_outside', 'some', 'nothing']];
  for (const [field, value, reads] of strict) {
    const got = card({ ...OWN, rented: true, [field]: value }) as Card & Record<string, unknown>;
    assert.deepEqual([got[field], got.wrong.map((one) => one.field)], [reads, [field]], field);
  }
  for (const kind of ['client', undefined, 'mine']) assert.equal((card({ ...OWN, kind, rented: true }) as Card).rented, false, `no card of a client lets code go to a rented computer: ${kind}`);
  assert.deepEqual((card({ area: 1 }, 'fresh') as Card).kind, 'client', 'a card that says nothing is that of a client');
  const blank = card({ ...OWN, name: ' Own work ', heavy_on: ['Anvil ', '\u00a0Heron'] }) as Card;
  assert.deepEqual([blank.name, blank.heavy_on, blank.wrong], ['Own work', ['Anvil', 'Heron'], []], 'nobody sees a blank before or after a name');
  assert.deepEqual((card({ ...OWN, heavy_on: ['Anvil', ' '] }) as Card).heavy_on, [], 'a blank alone is no name');
  const words = (said: unknown) => { const got = card({ ...OWN, recognise: { ...OWN.recognise, words: said } }) as Card; return [got.words, got.wrong.map((one) => one.field)]; };
  for (const [said, reads, wrong] of [[['Osprey ', 'gull-19'], ['Osprey', 'gull-19'], []], [[], null, []], [undefined, null, []], ['osprey', null, ['recognise.words']], [['osprey', 5], null, ['recognise.words']], [['o'], null, ['recognise.words']]] as const) assert.deepEqual(words(said), [reads, wrong], JSON.stringify(said));
  const broken: readonly (readonly [what: unknown, why: string, field: string | null])[] = [
    ['', 'not-json', null], ['[]', 'wrong-value', null], [{ name: 'x' }, 'missing', 'area'], [{ ...OWN, area: 2 }, 'unknown-form', 'area'], [{ ...OWN, recognise: [] }, 'wrong-value', 'recognise'],
    [{ ...OWN, recognise: { repositories: ['tidebook'] } }, 'wrong-value', 'recognise.repositories'], [{ ...OWN, recognise: { folders: ['films'] } }, 'wrong-value', 'recognise.folders'], [{ ...OWN, recognise: { folders: ['/*'] } }, 'wrong-value', 'recognise.folders'], ['{ "area": 1, "stays": [], "stays": [] }', 'said-twice', 'stays'],
  ];
  for (const [what, why, field] of broken) { const got = card(what); assert.ok('broken' in got, JSON.stringify(what)); assert.deepEqual([got.broken.why, got.broken.field], [why, field]); }
});

test('the computer that keeps the queue lets a job go to a rented one only when its own cards say so, and every doubt keeps it', () => {
  const free = { ...OWN, rented: true };
  const [project, area] = [given(isName, 'brook/tidebook'), given(isName, 'Own work')];
  const its = { project, area, client: false };
  const table: readonly (readonly [what: string, cards: readonly unknown[] | 'could not ask', job: Partial<Parameters<typeof letsRent>[1]>, lets: boolean])[] = [
    ['its card says so', [free, CLIENT], {}, true],
    ['a folder without an address', [{ ...free, recognise: { folders: ['~/work'] } }], { project: given(isName, 'work') }, true],
    ['nobody can read the cards', 'could not ask', {}, false], ['no card', [], {}, false], ['no card of that area', [{ ...free, name: 'Other work' }], {}, false],
    ['a card that says nothing of it', [OWN], {}, false], ['a card that says no', [{ ...free, rented: false }], {}, false], ['another word than true', [{ ...free, rented: 'yes' }], {}, false],
    ['the card of a client', [{ ...free, kind: 'client' }], {}, false], ['a job with code of a client', [free], { client: true }, false],
    ['a card beside it that cannot be read', [free, '{ "area": 1,'], {}, false], ['two cards of that name', [free, free], {}, false],
    ['another card that could claim it', [free, { ...CLIENT, recognise: { repositories: ['example.net/brook/*'] } }], {}, false],
    ['a card of that area that does not name the project', [free], { project: given(isName, 'osprey/booking') }, false],
    ['a card that keeps it', [{ ...free, stays: ['example.com/brook/tidebook'] }], {}, false], ['a card that keeps something nobody can read', [{ ...free, stays: ['x'] }], {}, false],
    ['a second area that may go too', [free, { ...free, name: 'Films', recognise: { repositories: ['example.com/films/*'] } }], { also: [given(isName, 'Films')] }, true], ['a second area without a card', [free], { also: [given(isName, 'Films')] }, false],
    ['a second area that may not', [free, { ...free, name: 'Films', rented: false, recognise: { repositories: ['example.com/films/*'] } }], { also: [given(isName, 'Films')] }, false],
    ['a second area of a client', [free, { ...free, name: 'Films', kind: 'client', recognise: { repositories: ['example.com/films/*'] } }], { also: [given(isName, 'Films')] }, false],
    ['no name of a project', [free], { project: null }, false], ['no area', [free], { area: null }, false],
  ];
  for (const [what, cards, job, lets] of table) assert.equal(letsRent(cards === 'could not ask' ? cards : laid(...cards), { ...its, ...job }), lets, what);
});

test('whose code it is, and where it may go: every doubt ends at home', () => {
  const top = given(isWholePath, '/home/alice/work');
  const at = (remotes: readonly string[], around: readonly string[] = []): Place => ({ top, repository: { remotes, around, main: top, outside: [] } });
  const loose: Place = { top, repository: null };
  const [BROOK, OSPREY] = ['https://example.com/brook/tidebook', 'https://example.com/osprey/booking'];
  const free = { ...OWN, rented: true };
  const named = { ...free, recognise: { folders: ['~/work'] } };
  const table: readonly (readonly [what: string, place: Place, cards: readonly unknown[], goes: 'home' | readonly [readonly string[], boolean], why?: string])[] = [
    ['its own', at([BROOK]), [free, CLIENT], [['Anvil', 'Heron'], true]],
    ['no address, with a card that names its folder', at([]), [named], [['Anvil', 'Heron'], true]],
    ['an address that no card names, in a folder of one', at([OSPREY]), [named], 'home', 'no-card'],
    ['an address that nobody can read, in a folder of one', at(['/srv/git/x']), [named], 'home', 'no-card'],
    ['its own, beside a card that cannot be read', at([BROOK]), [free, ''], 'home', 'broken-card'],
    ['deeper than the card says', at(['https://example.com/brook/a/b']), [free], 'home', 'no-card'],
    ['a card names something that lies in it', at([BROOK]), [free, { ...CLIENT, recognise: { folders: ['~/work/booking'] } }], 'home', 'two-cards'],
    ['one that is kept, by its second address', at([BROOK, 'https://example.com/brook/letters']), [{ ...free, stays: ['example.com/brook/letters'] }], 'home', 'stays'],
    ['one that is kept by its short name', at(['https://example.net/brook/letters']), [{ ...free, recognise: { repositories: ['example.net/brook/*'] }, stays: ['Brook/Letters'] }], 'home', 'stays'],
    ['one that the card of somebody else keeps', at([BROOK]), [free, { ...CLIENT, stays: ['brook/tidebook'] }], 'home', 'stays'],
    ['its own, and what stays cannot be read', at([BROOK]), [{ ...free, stays: ['brook/letters', 'tide'] }], 'home', 'broken-card'],
    ['a card that names no host', at([BROOK]), [{ ...free, recognise: { repositories: ['brook/*'] } }], 'home', 'no-card'],
    ['a second card that names no host', at([BROOK]), [free, { ...CLIENT, recognise: { repositories: ['brook/tidebook'] } }], 'home', 'two-cards'],
    ['a loose folder, one card', loose, [free], [['Anvil', 'Heron'], false]],
    ['a loose folder that the only card names', loose, [named], [['Anvil', 'Heron'], true]],
    ['a loose folder, two cards', loose, [named, CLIENT], 'home', 'no-repository'],
    ['a loose folder, a card that cannot be read', loose, [free, ''], 'home', 'broken-card'],
    ['no cards', at([BROOK]), [], 'home', 'no-card'],
    ['a computer that two cards name', at([BROOK]), [OWN, { ...CLIENT, heavy_on: ['anvil'] }], [['Anvil', 'Heron'], false]],
    ['only rented ones', at([BROOK]), [{ ...free, heavy_on: [] }], [[], true]],
    ['a star on an own card', at([BROOK]), [{ ...OWN, heavy_on: ['*', 'Gable'] }], [['Gable', '*', 'Heron'], false]],
    ['a star on the card of a client', at([BROOK]), [{ ...OWN, kind: 'client', heavy_on: ['*'] }], 'home', 'names-no-computer'],
  ];
  for (const [what, place, cards, goes, why] of table) {
    const got = whose(place, laid(...cards), HERE);
    assert.deepEqual([got.may_go, got.stays?.why], [goes === 'home' ? goes : { computers: goes[0], rented: goes[1] }, why], what);
  }
  const films = { ...free, recognise: { ...free.recognise, folders: ['~/films'] } }, ferries = { ...CLIENT, recognise: { folders: ['~/ferries'] } };
  const lies = (its: string, main: string, more: Partial<Place['repository'] & object> = {}): Place => ({ top: given(isWholePath, `/home/alice/${its}`), repository: { remotes: [], around: [], main: given(isWholePath, `/home/alice/${main}`), outside: [], ...more } });
  const outside = ['/home/alice', '/home/alice/ferries'].map((one) => given(isWholePath, one));
  for (const [what, place, why] of [
    ['a working copy of its own', lies('films/side', 'films/tidebook'), undefined], ['one of a client in a folder of its own', lies('films/side', 'ferries/booking'), 'two-cards'],
    ['one whose repository no card names', lies('films/side', 'old/booking'), 'no-card'], ['one that no card names, of a repository of its own', lies('old/side', 'films/tidebook'), 'no-card'],
    ['one of a client in a folder of its own, with an address of its own', lies('films/side', 'ferries/booking', { remotes: [BROOK] }), 'two-cards'],
    ['one whose repository has an address of a client', lies('films/side', 'films/tidebook', { remotes: [BROOK], around: ['https://example.com/osprey/x'] }), 'two-cards'],
    ['in a repository of the whole home, beside a client', lies('films/tides', 'films/tides', { outside: outside.slice(0, 1) }), undefined], ['in a repository in the folder of a client', lies('films/tides', 'films/tides', { outside }), 'two-cards'],
  ] as const) assert.equal(whose(place, laid(films, { ...CLIENT, recognise: { ...CLIENT.recognise, ...ferries.recognise } }), HERE).stays?.why, why, what);
  assert.equal(whose(lies('films/side', 'films/letters'), laid({ ...films, stays: ['example.com/brook/letters'] }), HERE).stays?.why, 'stays', 'a working copy of one that is kept by its name');
  const letters: Place = { top: given(isWholePath, '/home/alice/copies/Letters/new'), repository: null };
  assert.equal(whose(letters, laid({ ...free, stays: ['example.com/brook/letters'] }), HERE).stays?.why, 'stays', 'a copy under its name');
  for (const [as_you, is] of [['example.com/brook/tidebook', true], ['brook/tidebook', true], ['brook/*', true], ['example.com/brook', false], ['example.net/brook/tidebook', false], ['ferries/tidebook', false]] as const)
    assert.equal(whose(at([BROOK]), laid({ ...free, as_you: [as_you] }), HERE).asYou, is, as_you);
  assert.equal(whose(at(['https://example.com/brook/tidebook/deep']), laid({ ...free, recognise: { repositories: ['example.com/brook/*/*'] }, as_you: ['brook/tidebook'] }), HERE).asYou, false, 'one that lies below it');
  assert.deepEqual(whose(at([BROOK]), 'could not ask', HERE).stays, { why: 'could-not-look' });
});

const [LETTERS, OSPREY] = ['example.com/brook/letters', { ...CLIENT, recognise: { ...CLIENT.recognise, folders: ['/tmp/ferries'], words: ['Osprey', 'gull-19'] } }];
test('what a script from a temporary folder may do: what the work may do for which it was typed', () => {
  const own = { ...OWN, rented: true, recognise: { ...OWN.recognise, folders: ['/tmp/films'] }, stays: [LETTERS] };
  const goes = (path: string, cards: readonly unknown[], at = 0) => { const all = laid(...cards); return besides(given(isWholePath, path), all, all[at]?.card as Card, HERE); };
  const computers = ['Anvil', 'Heron'];
  for (const [path, cards, expected] of [
    ['/tmp/x', [own, OSPREY], { computers, rented: false }], ['/tmp/films/x', [own, OSPREY], { computers, rented: true }], ['/tmp/ferries/x', [own, OSPREY], 'home'], ['/tmp', [own, OSPREY], 'home'],
    ['/tmp/Letters/x', [own, OSPREY], 'home'], ['/tmp/letters/x', [OWN, { ...OSPREY, stays: [LETTERS] }], 'home'], ['/tmp/x', [own, ''], 'home'],
  ] as const) assert.deepEqual(goes(path, cards), expected, path);
  assert.deepEqual([besides(given(isWholePath, '/tmp/x'), 'could not ask', card(own) as Card, HERE), besides(given(isWholePath, '/tmp/x'), laid(own), null, HERE)], ['home', 'home']);
  const words = (area: string | null, ...cards: readonly unknown[]) => wordsOfOthers(laid(...cards), area === null ? null : given(isName, area));
  assert.deepEqual([words('Own work', OWN, OSPREY), words('Osprey', OWN, OSPREY), words(null, OSPREY), words('Own work', OWN, CLIENT), words('Own work', OWN, ''), words('Own work', OWN)], [['Osprey', 'gull-19'], null, ['Osprey', 'gull-19'], null, null, []]);
});

test('which repositories a card keeps, and whether all of them lie here', () => {
  const lying = (name: string, ...remotes: readonly string[]): Lying => ({ main: given(isWholePath, `/home/alice/${name}`), folders: [], called: [], remotes });
  const [letters, tides, booking, nameless] = [lying('post', 'git@example.com:brook/letters.git'), lying('tides', 'https://example.com/brook/tides'), lying('booking', 'https://example.com/osprey/booking'), lying('old/Letters')];
  const kept = (stays: unknown, all: readonly Lying[], more: object = OWN) => { const got = keptOf(laid({ ...more, stays }), all); return [got.kept.map(({ main }) => main.slice('/home/alice/'.length)), got.isWhole, ...got.missing]; };
  for (const [stays, all, expected] of [
    [[LETTERS], [letters, tides, booking], [['post'], true]], [[LETTERS], [tides, booking], [[], false, LETTERS]], [[LETTERS], [nameless], [['old/Letters'], true]], [['example.com/brook/*'], [letters, tides, booking], [['post', 'tides'], true]],
    [['brook/letters'], [letters, tides, booking], [['post'], true]], [['brook/letters'], [nameless], [['old/Letters'], true]], [['brook/letters'], [tides], [[], false, 'brook/letters']], [['brook/*'], [letters, tides, booking], [['post', 'tides'], true]],
    [['example.com/brook/*'], [booking], [[], true]], [['*'], [letters, booking], [['post'], true]], ['letters', [letters], [['post'], false]], [[LETTERS, 'example.com/brook/map'], [letters], [['post'], false, 'example.com/brook/map']], [['example.com/brook/let*'], [tides], [[], false, 'example.com/brook/let*']], [[], [letters], [[], true]],
  ] as const) assert.deepEqual(kept(stays, all), expected, JSON.stringify(stays));
  assert.equal(keptOf(laid(OWN, ''), []).isWhole, false);
  assert.deepEqual(keptNames(laid({ ...OWN, stays: ['brook/letters', 'example.com/brook/diary', 'mainland/brook/map', 'brook/*', 'example.com/log'] })), ['brook/letters', 'brook/diary', 'mainland/brook/map', 'brook/map', 'log']);
  assert.deepEqual(rootsOf(laid({ ...OWN, recognise: { folders: ['~/films/**', '/srv/work/*/x', '/srv/brook'] } }, ''), HOME), ['/home/alice', '/home/alice/films', '/srv/work', '/srv/brook']);
  for (const [stays, project, keeps] of [[[LETTERS], 'brook/letters', true], [[LETTERS], 'letters', true], [[LETTERS], 'brook/tides', false], [['example.com/brook/*'], 'brook/tides', true], [['*'], 'brook/tides', true], [['*'], 'osprey/booking', false], [['*'], 'folder', false], [['brook/letters'], 'brook/letters', true], [['brook/letters'], 'letters', true], [['brook/letters'], 'brook/tides', false], [['brook/*'], 'brook/tides', true]] as const) assert.equal(keepsProject(laid({ ...OWN, stays }), project), keeps, `${stays} ${project}`);
});

test('two pieces of code in one job may do only what both cards allow', () => {
  const goes = (rented: boolean, ...computers: readonly string[]): MayGo => ({ computers: computers.map((name) => given(isName, name)), rented });
  for (const [one, other, expected] of [
    [goes(true, 'Anvil', 'Heron'), goes(true, 'anvil'), goes(true, 'Anvil')], [goes(true, 'Anvil'), goes(false, 'Anvil', 'Gable'), goes(false, 'Anvil')], [goes(true, 'Anvil'), goes(true, 'Gable'), goes(true)],
    [goes(false, 'Anvil'), goes(true, 'Gable'), 'home'], [goes(false, 'Anvil', 'Heron'), goes(false, 'Gable', 'heron'), 'home'], ['home', goes(true, 'Anvil'), 'home'], [goes(true, 'Anvil'), 'home', 'home'],
  ] as const) assert.deepEqual(both(one, other, HERE), expected, JSON.stringify([one, other]));
  const [own, client] = [card({ ...OWN, seen_outside: 'all' }), card({ ...CLIENT, seen_outside: 'counts' })] as [Card, Card];
  assert.deepEqual([together([own]), together([own, client]), together([own, null]), together([client])], [{ of_client: false, seen_outside: 'all' }, { of_client: true, seen_outside: 'counts' }, { of_client: true, seen_outside: 'nothing' }, { of_client: true, seen_outside: 'counts' }]);
});

test('a computer sees the jobs of the areas whose cards name it', () => {
  const only = (...heavy_on: readonly string[]) => ({ ...OWN, heavy_on });
  for (const [cards, sees] of [[[], []], [[only('Anvil', 'heron')], ['Own work']], [[only('Anvil')], []], [[only('Heron'), { ...CLIENT, heavy_on: ['Heron'] }], ['Own work', 'Osprey']], [[only('Anvil'), CLIENT], ['Osprey']]] as const) assert.deepEqual(areasHere(laid(...cards), HERE), sees, JSON.stringify(cards));
  const { heavy_on: _, ...silent } = OWN, star = only('*');
  const client = (heavy_on?: unknown) => ({ ...CLIENT, ...heavy_on !== undefined && { heavy_on } });
  for (const mine of [silent, star]) for (const [others, sees] of [
    [[], ['Own work']], [[client(['Anvil'])], ['Own work']], [[client()], ['Own work']], [[client(['heron'])], ['Osprey']], [[client(['*'])], ['Own work']], [[client('Heron')], []], [[''], []],
  ] as const) assert.deepEqual(areasHere(laid(mine, ...others), HERE), sees, JSON.stringify([mine, others]));
  assert.deepEqual(areasHere(laid(only('*', 'Heron'), client(['Heron'])), HERE), ['Own work', 'Osprey'], 'an own card that names it by its name still does');
  assert.deepEqual(areasHere('could not ask', HERE), []);
});

test('an area never leaves its computer when no card of that name lets a job go to another one', () => {
  const goes = (...heavy_on: readonly string[]) => ({ ...OWN, heavy_on });
  const { heavy_on: _, ...silent } = OWN;
  for (const [cards, stays] of [[[], []], [[goes('heron')], ['Own work']], [[goes('Heron', 'Anvil')], []], [[{ ...goes('Heron'), rented: true }], []], [[silent], []], [[{ ...silent, rented: true }], []], [[goes('Heron'), CLIENT], ['Own work']], [[goes('Heron'), goes('Heron', 'Anvil')], []], [[goes('Anvil')], []], [[{ ...goes('Heron', 'Anvil'), rented: true, stays: ['*'] }], ['Own work']], [[{ ...goes('Heron', 'Anvil'), stays: ['brook/*'] }], []]] as const) assert.deepEqual([...new Set(areasOnlyHere(laid(...cards), HERE))], stays, JSON.stringify(cards));
  assert.deepEqual(areasOnlyHere('could not ask', HERE), []);
  assert.deepEqual([mayTell(laid(goes('Anvil')), HERE), mayTell(laid(goes('heron')), HERE), mayTell([], HERE), mayTell('could not ask', HERE)], [true, false, false, false]);
});

test('each field of the settings is judged by itself, and all that is wrong comes at once', () => {
  const job = SETTINGS.jobs[0];
  const wrongs = (said: unknown) => { const got = readProject(typeof said === 'string' ? said : JSON.stringify(said)); return 'wrong' in got ? got.wrong.map(({ why, field, job, wants }) => [why, field, job, wants].filter((one) => one !== undefined).join(' ')) : []; };
  const of = (more: object) => wrongs({ form: 1, jobs: [{ ...job, ...more }] });
  assert.deepEqual(wrongs({ form: 1, jobs: [{ ...job, system: 'windows', minutes: 0 }, { name: 'x', colour: 'red' }], secret: 1 }), ['no-such-field secret', 'wrong-value system 1 system', 'wrong-value minutes 1 minutes', 'no-such-field colour 2', 'missing command 2']);
  for (const [said, expected] of [['{', ['not-json ']], [[], ['wrong-value  object']], [{}, ['missing form']], [{ form: 2 }, ['unknown-form form']], [{ form: 1, jobs: {} }, ['wrong-value jobs jobs']], [{ form: 1, jobs: ['x'] }, ['wrong-value  1 object']], ['{ "form": 1,\n "form": 1 }', ['said-twice form']], [{ form: 1, history: ['--all'] }, ['wrong-value history branches']], [{ form: 1, notSecret: ['../x'] }, ['wrong-value notSecret files-inside']]] as const) assert.deepEqual(wrongs(said), expected, JSON.stringify(said));
  const table: readonly (readonly [object, string])[] = [
    [{ command: '' }, 'wrong-value command 1 text'], [{ command: 'git push' }, 'acts-outside command 1'], [{ prepare: 'npm ci && npm publish' }, 'acts-outside prepare 1'], [{ needs: ['gpu'] }, 'wrong-value needs 1 needs'],
    [{ programs: ['node>24'] }, 'wrong-value programs 1 texts'], [{ programs: ['node>=24', '/opt/tides/bin/tides>=3'] }, 'version-of-path programs 1'], [{ keep: ['*'] }, 'wrong-value keep 1 folders-inside'], [{ keep: ['.'] }, 'wrong-value keep 1 folders-inside'], [{ keep: ['.git'] }, 'wrong-value keep 1 folders-inside'], [{ keep: ['../x'] }, 'wrong-value keep 1 folders-inside'],
    [{ bring: ['/etc/passwd'] }, 'wrong-value bring 1 files-that-come'], [{ env: { 'A B': 'x' } }, 'wrong-value env 1 variables'], [{ env: { A: 1 } }, 'wrong-value env 1 variables'], [{ minutes: 601 }, 'wrong-value minutes 1 minutes'], [{ quietMinutes: 1.5 }, 'wrong-value quietMinutes 1 minutes'], [{ cores: 0 }, 'wrong-value cores 1 cores'], [{ cores: 65 }, 'wrong-value cores 1 cores'],
    [{ remember: 'no' }, 'wrong-value remember 1 yes-or-no'], [{ gap: 0 }, 'wrong-value gap 1 exit-code'], [{ gap: 124 }, 'wrong-value gap 1 exit-code'], [{ rent: 'huge' }, 'wrong-value rent 1 rent'], [{ rent: 'default' }, 'wrong-value rent 1 rent'], [{ rentSize: 'large' }, 'no-such-field rentSize 1'], [{ name: 'x'.repeat(61) }, 'wrong-value name 1 short-text'],
    ...[{ words: '--share {k}' }, { words: '--share {k}/{n}', most: 1 }, { words: '--share {k}/{n}', most: 65 }, { words: '--share {k}/{n}', most: 2.5 }, { words: '--share "{k}/{n}"', most: 4 }, { words: '--share {n}', most: 4 }, { words: '--share {k}/{n}', most: 4, least: 2 }, '{k}/{n}'].map((shares) => [{ shares }, 'wrong-value shares 1 shares'] as const),
    [{ programs: ['docker'], system: 'macos' }, 'wrong-value system 1 system'], [{ env: { A: `gh${'p_'}${'Ab3'.repeat(12)}` } }, 'looks-like-password env 1'],
  ];
  for (const [more, expected] of table) assert.deepEqual(of(more), [expected], JSON.stringify(more));
  const docker = { programs: ['docker'], system: undefined };
  for (const volumes of [['/srv/store'], ['./store'], ['~/store'], ['a/b'], ['store:/s'], ['a'], ['-a'], ['.a'], [''], ['a b'], ['\u0142a'], ['a'.repeat(201)], [1], 'store', { store: {} }]) assert.deepEqual(of({ ...docker, volumes }), ['wrong-value volumes 1 volumes'], JSON.stringify(volumes));
  assert.deepEqual([of({ volumes: ['store'] }), of({ ...docker, volumes: ['store', 'Ab_9.x-y'] }), of({ volumes: [] })], [['without-docker volumes 1'], [], []]);
  assert.deepEqual(of({ volumes: ['store'], programs: ['docker>2'] }), ['wrong-value programs 1 texts'], 'nobody says that Docker is missing when the programs cannot be read');
  assert.deepEqual(of({ shares: { words: '--share {k}/{n}', most: 64 } }), []);
  assert.deepEqual(of({ programs: ['/opt/tides/bin/tides', 'tides>=3'] }), []);
  assert.deepEqual(of({ programs: ['docker'], system: undefined, gap: 123, minutes: 600 }), []);
});
