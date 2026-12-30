// The first command, typed for real in a home of its own. Architecture 7.
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { given } from '../../../sim/worlds/one-job.ts';
import { endOf } from '../../../src/passage/adapters/end/wire.ts';
import { startsOnMac } from '../../../src/run/adapters/starts/macos.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';
import { HERE, home, type System } from '../../driver/installing.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { LEAVES } from '../../driver/starts.ts';
import { isKeptOnMac, NOT_ALONE, takesAway, TRIAL } from '../../driver/system.ts';

/** On Linux both, because most of the installer is one for both. */
const SYSTEMS: readonly System[] = HERE === 'macos' ? ['macos'] : ['linux', 'macos'];
const about = (what: string, does: (at: ReturnType<typeof home>, t: TestContext, system: System) => Promise<void>, systems = SYSTEMS) => {
  for (const system of systems) test(`real installer: ${system === 'macos' ? 'on a Mac, ' : ''}${what}`, { skip: NOT_REAL }, async (t) => {
    const at = home(system);
    t.after(at.leaves);
    await does(at, t, system);
  });
};
type Home = ReturnType<typeof home>;
const current = (at: Home) => readlinkSync(at.path(at.version('current')));
const lease = (at: Home, ...words: readonly string[]) => spawnSync(at.path('.local/bin/lease'), words, { encoding: 'utf8' }).stdout.trim();
const WHOLE = ['1.0.0', 'cannot-start.cjs', 'current', 'lease', 'marketplace', 'start'];
const QUEUE = ['--queue', '127.0.0.1', '4700'];
const OLD = ['kept by 1.0.0'];
const COMPUTER = '.oma/engine-room/config/computer.json';
const RECEIVER = 'engine-room.receiver';
/** A file that says which queue this computer asks. */
const ASKS = '{"server":{"address":"127.0.0.1:4700"}}';

about('--from brings the version that lies there, also an older one that is laid already', async (at) => {
  at.offers('1.0.0');
  at.keeps('old');
  await at.types();
  at.offers('1.1.0');
  await at.types();
  const back = await at.types(['--from', at.path('old')]);
  assert.equal(back.exit, 0, back.out);
  assert.match(back.out, /^Engine Room 1\.0\.0 is here instead of 1\.1\.0\. /m);
  assert.deepEqual([current(at), lease(at, 'status')], ['1.0.0', '1.0.0 status']);
  assert.match((await at.types(['--from', `file://${at.path('old')}`])).out, /^Engine Room 1\.0\.0 is here already\.$/m);
  for (const [from, exit, says] of [['http://example.com/it', 1, /https:\/\/ or file:\/\//], [at.path('nowhere'), 1, /there is no folder/], ['https://127.0.0.1:1/it', 3, /does not answer\. Nothing changed/]] as const) {
    const came = await at.types(['--from', from]);
    assert.equal(came.exit, exit, came.out);
    assert.match(came.out, says);
    assert.equal(current(at), '1.0.0');
  }
});

about('the installer that came with the program takes it off without a download, though it lies in what goes', async (at) => {
  at.offers('1.0.0');
  await at.types();
  const laid = at.version('current/install');
  assert.match(at.says(laid), /^FROM='https:\/\/github\.com\/krzysztofdudek\/EngineRoom\/releases\/download\/v1\.0\.0'$/m, 'and fetches its own number again');
  assert.equal(at.says('newest/install'), at.says(laid));
  at.takes('newest');
  const { exit, out } = await at.types(['--remove'], true, laid);
  assert.equal(exit, 0, out);
  assert.match(out, /^Engine Room is gone\.$/m);
  assert.deepEqual(at.lies(), []);
});

about('brings the command, and the same one typed again changes nothing', async (at) => {
  at.offers('1.0.0');
  const first = await at.types();
  assert.equal(first.exit, 0, first.out);
  assert.equal(lease(at, 'cpu', '--', "it's", 'a b'), "1.0.0 cpu -- it's a b");
  assert.match((await at.types()).out, /^Engine Room 1\.0\.0 is here already, and there is no newer one\.$/m);
  at.offers('1.1.0');
  assert.match((await at.types()).out, /^Engine Room 1\.1\.0 is here instead of 1\.0\.0\. Jobs went on meanwhile\.$/m);
  assert.equal(lease(at, 'status'), '1.1.0 status');
  assert.deepEqual(at.lies(), ['1.0.0', '1.1.0', 'cannot-start.cjs', 'current', 'lease', 'marketplace', 'start']);
});

about('the plugin lies at one path, with the files of the newest version, and Codex is named as long as it holds another one', async (at) => {
  const HOOK = at.version('marketplace/plugin/hooks/engine-room.sh');
  const CODEX = /Codex keeps the one before until you type {2}codex plugin add engine-room@engine-room-marketplace {2}and trust its hooks once more\.$/m;
  const ITS = '.codex/plugins/cache/engine-room-marketplace/engine-room';
  /** What `codex plugin add` does. */
  const adds = () => { at.takes(ITS); cpSync(at.path(at.version('marketplace/plugin')), at.path(`${ITS}/2`), { recursive: true }); };
  // What Codex leaves when the plugin was taken out.
  mkdirSync(at.path('.codex/plugins/cache/engine-room-marketplace'), { recursive: true });
  at.offers('1.0.0');
  assert.doesNotMatch((await at.types()).out, CODEX, 'nobody has it yet');
  cpSync(at.path(at.version('marketplace/plugin')), at.path(`${ITS}/1`), { recursive: true });
  assert.deepEqual([at.says(HOOK), at.has(at.version('marketplace/.claude-plugin/marketplace.json'))], ['as it was', true]);
  at.put(at.version('marketplace/plugin/of-before'), '');
  at.offers('1.1.0');
  assert.doesNotMatch((await at.types()).out, CODEX);
  assert.equal(at.has(at.version('marketplace/plugin/of-before')), false);
  at.offers('1.2.0', 'good', undefined, 'another');
  assert.match((await at.types()).out, CODEX);
  assert.equal(at.says(HOOK), 'another');
  assert.match((await at.types()).out, CODEX, 'whoever missed it hears it again');
  adds();
  assert.doesNotMatch((await at.types()).out, CODEX, 'Codex has the newer one');
  at.takes('.codex');
  at.offers('1.3.0');
  assert.doesNotMatch((await at.types()).out, /Codex/, 'whoever has no plugin there hears nothing of it');
  at.takes(at.version('marketplace'));
  assert.equal((await at.types()).exit, 0);
  assert.equal(at.says(HOOK), 'as it was', 'the same one typed again lays it once more');
});
about('--remove names the programs that still have the plugin, and leaves their settings alone', async (at) => {
  const SETTINGS = { claude: '.claude/plugins/known_marketplaces.json', codex: '.codex/config.toml', copilot: '.copilot/settings.json' };
  for (const [with_it, words] of [[true, 'engine-room-marketplace'], [false, 'another-marketplace']] as const) {
    for (const path of Object.values(SETTINGS)) at.put(path, words);
    at.offers('1.0.0');
    await at.types();
    const { exit, out } = await at.types(['--remove']);
    assert.equal(exit, 0, out);
    for (const [name, path] of Object.entries(SETTINGS)) assert.deepEqual([new RegExp(`This takes it out: {2}${name} plugin ${name === 'copilot' ? '' : '(uninstall|remove) engine-room@engine-room-marketplace; [a-z]+ plugin '}marketplace remove ${name === 'copilot' ? '--force ' : ''}engine-room-marketplace$`, 'm').test(out), at.says(path)], [with_it, words], out);
  }
});

about('one whose words nobody reads does its work all the same, and leaves nothing behind', async (at, _t, system) => {
  at.offers('1.0.0');
  await at.types([], false);
  assert.deepEqual([at.lies(), lease(at, 'status')], [WHOLE, '1.0.0 status']);
  at.put(COMPUTER, ASKS);
  at.takes('.local/bin/lease');
  if (system === 'linux') at.put('stands-in/loginctl', '#!/bin/sh\nexit 1\n', 0o755);
  assert.match((await at.types(QUEUE)).out, system === 'linux' ? /^This account runs programs only while you are signed in, .*\.\nEngine Room 1\.0\.0 is here already/m : /^Engine Room 1\.0\.0 is here already/m);
  at.offers('1.1.0', 'good', undefined, 'another');
  await at.types([], false);
  assert.deepEqual([at.lies(), current(at), at.says(at.version('marketplace/plugin/hooks/engine-room.sh'))], [['1.0.0', '1.1.0', ...WHOLE.slice(1)], '1.1.0', 'another']);
  at.offers('1.2.0', 'slow');
  await at.types([], false);
  assert.deepEqual([at.lies(), current(at)], [['1.0.0', '1.1.0', '1.2.0', ...WHOLE.slice(1)], '1.1.0'], 'also when the queue stays at the version before');
});

/** `curl` of this home answers the way a source that is in trouble would. */
const answers = (at: Home, code: number, status = '000') => at.put('stands-in/curl', `#!/bin/sh\nprintf '${status}'\nexit ${code}\n`, 0o755);

about('what passes by itself ends with 3, and a release that is not there with 1', async (at) => {
  at.offers('1.0.0');
  await at.types();
  at.offers('1.1.0');
  for (const [code, status, exit, says] of [
    [22, '500', 3, /answers with 500/], [22, '503', 3, /answers with 503/], [22, '429', 3, /answers with 429/], [22, '404', 1, /could not be fetched/],
    ...[18, 52, 55, 56, 92].map((code) => [code, '000', 3, /did not arrive whole\. Type the command again/] as const),
    [35, '000', 3, /does not answer/],
  ] as const) {
    answers(at, code, status);
    const came = await at.types();
    assert.equal(came.exit, exit, `${code} ${status}: ${came.out}`);
    assert.match(came.out, says);
    assert.match(came.out, /Nothing changed$/m);
    assert.equal(current(at), '1.0.0');
  }
  at.takes('stands-in/curl');
  appendFileSync(at.archive(), 'x');
  const came = await at.types();
  assert.equal(came.exit, 3, came.out);
  assert.match(came.out, /did not arrive whole\. Type the command again\. Nothing changed$/m);
});

about('a folder whose path holds spaces and brackets brings its version', async (at) => {
  at.offers('1.0.0');
  at.keeps('an old [1] {2} #3');
  const came = await at.types(['--from', at.path('an old [1] {2} #3')]);
  assert.equal(came.exit, 0, came.out);
  assert.equal(current(at), '1.0.0');
});

about('a command whose program has a part gone says so in one sentence, and ends with 1', async (at) => {
  at.offers('1.0.0');
  await at.types();
  at.put(at.version('1.0.0/package.json'), '{"type":"module"}');
  at.put(at.version('1.0.0/src/programs/command.ts'), "import '../line/offers.ts';\n");
  for (const words of [['check'], ['check', '--json']]) {
    const { status, stdout, stderr } = spawnSync(at.path('.local/bin/lease'), words, { encoding: 'utf8' });
    assert.deepEqual([status, stdout], [1, ''], stderr);
    assert.match(stderr, /^Engine Room: it cannot start, because a part of it is missing or damaged \(.*line\/offers\.ts.*\)\. Type the first command of the installation again[^\n]*\n$/);
  }
});

about('what Node has made of the program is kept for the next start, goes with the version, and is missed by nobody', async (at) => {
  const MADE = '.oma/engine-room/cache/compiled';
  const made = () => at.has(MADE) ? readdirSync(at.path(MADE), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).length : 0;
  // The run of the tests has a place of its own for this, and Node would take that one.
  const { NODE_COMPILE_CACHE: _, ...env } = process.env;
  const starts = () => new Promise<string>((resolve) => { execFile(at.path('.local/bin/lease'), ['status'], { env }, (_error, out) => resolve(out.trim())); });
  at.offers('1.0.0');
  await at.types();
  assert.equal(made(), 0);
  assert.equal(await starts(), '1.0.0 status');
  assert.ok(made() > 0, 'the first start keeps it');
  assert.equal(statSync(at.path('.oma/engine-room/cache')).mode & 0o777, 0o700);
  const before = made();
  assert.equal(await starts(), '1.0.0 status');
  assert.equal(made(), before, 'and the second finds it');
  at.put(at.version('1.0.0/src/programs/command.ts'), "const said: string = 'mended';\nconsole.log(said);\n");
  assert.equal(await starts(), 'mended', 'a file with other words is read anew');

  at.takes(MADE);
  const all = await Promise.all(Array.from({ length: 4 }, starts));
  assert.deepEqual(all, Array.from({ length: 4 }, () => 'mended'), 'several at once');
  at.takes(MADE);
  at.put(MADE, 'no folder');
  assert.equal(await starts(), 'mended', 'where nothing can be kept it starts as before');
  at.takes('.oma/engine-room/cache');
  at.put('.oma/engine-room/cache', 'no folder either');
  assert.equal(await starts(), 'mended');
  at.takes('.oma/engine-room/cache');

  assert.equal(await starts(), 'mended');
  assert.ok(made() > 0);
  at.offers('1.1.0');
  await at.types();
  assert.equal(made(), 0, 'that of the version before is gone');
  assert.equal(await starts(), '1.1.0 status');
  assert.equal((await at.types(['--remove'])).exit, 0);
  assert.deepEqual(['.oma'].filter(at.has), []);
});

about('one that breaks off leaves what was there', async (at) => {
  at.offers('1.0.0');
  await at.types();
  const stays = async (says: RegExp, ends = 1) => {
    const { exit, out } = await at.types();
    assert.equal(exit, ends, out);
    assert.match(out, says);
    assert.match(out, /Nothing changed$/m);
    assert.deepEqual([at.lies(), current(at), lease(at, 'status')], [WHOLE, '1.0.0', '1.0.0 status']);
  };
  at.offers('1.1.0');
  appendFileSync(at.archive(), 'x');
  await stays(/did not arrive whole/, 3);
  writeFileSync(at.path('newest/release'), '<html>');
  await stays(/is no release/);
  at.offers('1.1.0', 'broken');
  await stays(/1\.1\.0 does not run on this computer: SyntaxError/);
});

about('a second one waits for the first', async (at, t) => {
  at.offers('1.0.0');
  at.put('.local/share/other', '');
  const first = spawn('python3', ['-c', 'import fcntl, os, sys; fcntl.flock(os.open(sys.argv[1], 0), fcntl.LOCK_EX); print(1, flush=True); sys.stdin.read()', at.path('.local/share')], { stdio: ['pipe', 'pipe', 'ignore'] });
  t.after(() => first.kill());
  await new Promise((resolve) => { first.stdout.once('data', resolve); });
  const second = at.types();
  assert.equal(await Promise.race([at.waits(), second]), 'waits');
  assert.deepEqual(at.lies(), []);
  first.stdin.end();
  const { exit, out } = await second;
  assert.equal(exit, 0, out);
  assert.match(out, /^Another installation is under way, and this one waits for it\.$/m);
  assert.deepEqual(at.lies(), WHOLE);
});

about('a newer queue goes on with the state, and one that is not ready in time gives way to the one before', async (at) => {
  at.put(COMPUTER, ASKS);
  at.offers('1.0.0');
  assert.equal((await at.types(QUEUE)).exit, 0);
  assert.deepEqual(at.state(), OLD);
  at.offers('1.1.0');
  assert.match((await at.types()).out, /and the queue runs it since \d\d:\d\d\. Jobs went on meanwhile\.$/m);
  assert.deepEqual(at.state(), [...OLD, 'kept by 1.1.0']);
  assert.ok(at.has(at.service(RECEIVER)));
  at.offers('1.2.0', 'slow');
  const slow = await at.types();
  assert.equal(slow.exit, 1);
  assert.match(slow.out, /^The queue stays at 1\.1\.0: 1\.2\.0 was not ready within 2 minutes, so the one before runs again\. Nothing is lost\.$/m);
  // What 1.2.0 wrote is gone, and the one before writes on.
  assert.deepEqual([current(at), at.state()], ['1.1.0', [...OLD, 'kept by 1.1.0', 'kept by 1.1.0']]);
});

about('the installation is over when the receiver of the service has its door open, and says so when that does not come', async (at) => {
  const DOOR = '.oma/engine-room/data/here';
  const NOT_YET = `The program that runs the jobs of this computer was not ready within a minute. It may still come, and lease check says whether it has. What it said stands in ${at.path('.oma/engine-room/data/receiver.log')}`;
  const looks = () => at.has('slept') ? at.says('slept').trim().split('\n').length : 0;
  at.put(COMPUTER, ASKS);
  at.offers('1.0.0');
  at.put('receiver', 'late');
  const late = await at.types();
  assert.deepEqual([late.exit, at.has(DOOR), looks(), late.out.includes('was not ready')], [0, true, 3, false], late.out);
  // The door and the number of the one before lie there until the new one takes them away.
  at.offers('1.1.0');
  at.put('receiver', 'never');
  const never = await at.types();
  assert.deepEqual([never.exit, looks() - 3 >= 50, never.out.includes(NOT_YET), current(at)], [0, true, true, '1.1.0'], never.out);
  assert.match(never.out, /^Engine Room 1\.1\.0 is here instead of 1\.0\.0\. Jobs went on meanwhile\.$/m, 'the version is there all the same');
  const before = looks();
  assert.doesNotMatch((await at.types()).out, /not ready/, 'nothing was started, so nobody waits');
  assert.equal(looks(), before);
  at.takes('receiver');
  at.offers('1.2.0');
  assert.doesNotMatch((await at.types()).out, /not ready/);
  assert.equal(looks(), before, 'one that is there at once costs no time');
});

about('a computer.json that does not say which queue is named, and nothing is laid down on a guess', async (at) => {
  at.offers('1.0.0');
  const refuses = async (says: string) => {
    const { exit, out } = await at.types();
    assert.equal(exit, 1, out);
    assert.ok(out.includes(`${at.path(COMPUTER)} does not say which queue this computer asks: ${says}.`), out);
    assert.match(out, /Nothing changed$/m);
    assert.deepEqual([at.lies(), at.has(at.service(RECEIVER)), at.has('.local/bin/lease')], [[], false, false]);
  };
  at.put(`${COMPUTER}/a`, '');
  await refuses('it could not be read');
  at.takes(COMPUTER);
  for (const [text, says] of [
    ['{"server":', 'it holds no JSON object, or one of a newer Engine Room'],
    ['{"server":{"address":"Heron"}}', '"server" is wrong'],
    ['{"sever":{"address":"127.0.0.1:4700"}}', 'nobody knows "sever", and "server" is missing'],
  ] as const) { at.put(COMPUTER, text); await refuses(says); }
  // What is wrong beside the queue is for the receiver to say.
  at.put(COMPUTER, ASKS.replace('{', '{"cores":"two",'));
  assert.equal((await at.types()).exit, 0);
  assert.ok(at.has(at.service(RECEIVER)));
  // The service is there, so nothing is guessed, and a version that mends something still comes.
  at.put(COMPUTER, '{');
  at.offers('1.1.0');
  assert.equal((await at.types()).exit, 0);
  assert.equal(current(at), '1.1.0');
});

const [THEIRS, OWN, HALF] = ['.oma/engine-room/config/keys/Kettle', '.oma/engine-room/config/key', '.oma/engine-room/config/keys/.new-key'];
const KETTLE = '{"name":"Kettle","server":{"address":"127.0.0.1:4700","key_file":"~/.oma/engine-room/config/key"}}';
const bytes = (at: Home, name: string) => readFileSync(at.path(name)).toString('hex');
const mode = (at: Home, name: string) => statSync(at.path(name)).mode & 0o777;

about('--queue lays one new key on both sides before the queue starts, also when the same version is there', async (at) => {
  at.offers('1.0.0');
  await at.types();
  at.put(COMPUTER, KETTLE);
  // The program that starts the services notes whether the key lay there by then.
  const starts = at.has('stands-in/systemctl') ? 'stands-in/systemctl' : 'stands-in/launchctl';
  at.put(starts, at.says(starts).replace('begins() {', `begins() {\n  [ ! -f "$HOME/${THEIRS}" ] || [ ! -f "$HOME/${OWN}" ] || echo both >>"$HOME/keys-at-start"`), 0o755);
  const { exit, out } = await at.types(QUEUE);
  assert.equal(exit, 0, out);
  assert.deepEqual([bytes(at, OWN).length, bytes(at, THEIRS) === bytes(at, OWN), at.says('keys-at-start')], [64, true, 'both\n']);
  assert.deepEqual([mode(at, OWN), mode(at, THEIRS), mode(at, '.oma/engine-room/config/keys')], [0o600, 0o600, 0o700]);
  assert.deepEqual(readdirSync(at.path('.oma/engine-room/config')).sort(), ['computer.json', 'key', 'keys']);
  assert.deepEqual(readdirSync(at.path('.oma/engine-room/config/keys')), ['Kettle']);
  assert.ok(!out.includes(bytes(at, OWN)) && !/key/i.test(out), out);
  const before = bytes(at, OWN);
  await at.types(QUEUE);
  assert.deepEqual([bytes(at, OWN), bytes(at, THEIRS)], [before, before], 'a key that is there stays');
});

about('a key that was cut on its way is finished by the next run, and one that is not whole is made anew', async (at) => {
  const whole = 'k'.repeat(32);
  const hex = Buffer.from(whole).toString('hex');
  at.offers('1.0.0');
  at.put(COMPUTER, KETTLE);
  for (const laid of [[], [OWN], [THEIRS], [OWN, THEIRS]]) {
    for (const one of [HALF, ...laid]) at.put(one, whole, 0o600);
    const { exit, out } = await at.types(QUEUE);
    assert.deepEqual([exit, bytes(at, OWN), bytes(at, THEIRS), at.has(HALF)], [0, hex, hex, false], out);
    for (const one of [OWN, THEIRS]) at.takes(one);
  }
  at.put(HALF, 'k'.repeat(31), 0o600);
  await at.types(QUEUE);
  assert.deepEqual([bytes(at, OWN).length, bytes(at, OWN) === bytes(at, THEIRS), bytes(at, OWN).startsWith(hex.slice(0, 62)), at.has(HALF)], [64, true, false, false]);
});

about('a key on one side only is left alone, and the installer says which side lacks and goes on', async (at) => {
  at.offers('1.0.0');
  at.put(COMPUTER, KETTLE);
  for (const [there, lacks] of [[OWN, THEIRS], [THEIRS, OWN]] as const) {
    at.put(there, 'k'.repeat(32), 0o600);
    const { exit, out } = await at.types(QUEUE);
    assert.equal(exit, 0, out);
    assert.ok(out.includes(`lies in ${at.path(there)}, and ${at.path(lacks)} is missing.`), out);
    assert.deepEqual([at.says(there), at.has(lacks), at.has(at.service('engine-room.queue'))], ['k'.repeat(32), false, true]);
    at.takes(there);
  }
});

about('without a name, an address and a key file no key is made, and none leaves its folder', async (at) => {
  at.offers('1.0.0');
  const keys = () => [OWN, THEIRS, HALF, '.oma/engine-room/config/Kettle'].filter(at.has);
  const types = async (words: readonly string[]) => { const { exit, out } = await at.types(words); assert.deepEqual([exit, keys()], [0, []], out); return out; };
  assert.doesNotMatch(await types(QUEUE), /key/i);
  for (const text of ['{"name":"Kettle"}', KETTLE.replace('"name":"Kettle",', ''), KETTLE.replace('"address":"127.0.0.1:4700",', ''), KETTLE.replace(/,"key_file":"[^"]*"/, '')]) {
    at.put(COMPUTER, text);
    assert.doesNotMatch(await types(QUEUE), /key/i, text);
  }
  for (const name of ['../Kettle', '.new-key', '..']) {
    at.put(COMPUTER, KETTLE.replace('Kettle', name));
    assert.match(await types(QUEUE), /cannot be the name of a file\.$/m, name);
  }
  at.put(COMPUTER, KETTLE);
  assert.doesNotMatch(await types([]), /key/i, 'only --queue makes one');
});

about('the same version typed again starts a queue that does not run, and leaves one that runs alone', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  assert.equal((await at.types()).exit, 0);
  assert.deepEqual(at.state(), OLD);
  at.stopsQueue();
  const { exit, out } = await at.types();
  assert.equal(exit, 0, out);
  assert.deepEqual(at.state(), [...OLD, ...OLD]);
});

about('a queue that does not start keeps no receiver from starting, and the installer says so at its end', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  at.put(at.version('1.0.0/src/slow'), '');
  at.put(COMPUTER, ASKS);
  for (const words of [[], QUEUE]) {
    at.stopsQueue();
    at.losesReceiver();
    const { exit, out } = await at.types(words);
    assert.deepEqual([exit, at.has(at.service(RECEIVER)), at.has('.oma/engine-room/data/here')], [1, true, true], out);
    assert.match(out, /^Engine Room: the queue was not ready within 2 minutes\. What it said stands in .*queue\.log\n$/m);
    assert.match(out, /queue\.log\n$/, 'the last line');
  }
});

about('a computer.json without a queue brings no service', async (at) => {
  at.offers('1.0.0');
  for (const text of ['{"cores":2}', '{"server":{}}', '{"server":{"key_file":"~/.oma/engine-room/config/key"}}']) {
    at.put(COMPUTER, text);
    const { exit, out } = await at.types();
    assert.deepEqual([exit, at.has(at.service(RECEIVER))], [0, false], `${text}: ${out}`);
  }
});

for (const how of ['TERM', 'KILL']) about(`the queue has its version and its state again after ${how} in the two minutes`, async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  at.offers('1.1.0', 'slow');
  at.put('then', how);
  assert.equal((await at.types()).exit, how === 'TERM' ? 1 : 'SIGKILL');
  if (how === 'KILL') {
    assert.equal(current(at), '1.1.0');
    at.offers('1.0.0');
    assert.equal((await at.types()).exit, 0);
  }
  assert.deepEqual([current(at), at.state()], ['1.0.0', [...OLD, ...OLD]]);
  assert.deepEqual(at.lies(), ['1.0.0', '1.1.0', 'cannot-start.cjs', 'current', 'lease', 'marketplace', 'start']);
});

about('a newer queue that has gone on working keeps its state, although the installer was killed before it saw that', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  at.offers('1.1.0', 'slow');
  at.put('then', 'KILL');
  assert.equal((await at.types()).exit, 'SIGKILL');
  appendFileSync(at.path('.oma/engine-room/data/queue.log'), '{"answers":[]}\n');
  appendFileSync(at.path('.oma/engine-room/data/queue/line'), 'days of work\n');
  assert.match((await at.types()).out, /^Engine Room 1\.1\.0 is here already/m);
  assert.deepEqual([current(at), at.state()], ['1.1.0', [...OLD, 'kept by 1.1.0', 'days of work']]);
  assert.deepEqual(at.lies(), ['1.0.0', '1.1.0', 'cannot-start.cjs', 'current', 'lease', 'marketplace', 'start']);
});

/** A program of version 1.0.0 that runs until its input ends. macOS ends a copy of its own programs at once, and one of Node it lets run. */
async function runs(at: Home, t: TestContext, ...words: readonly string[]) {
  const node = at.path(at.version('1.0.0/node'));
  rmSync(node);
  copyFileSync(process.execPath, node);
  const one = spawn(node, ['-e', 'process.stdin.resume()', ...words], { stdio: ['pipe', 'ignore', 'ignore'] });
  t.after(() => one.kill());
  await new Promise((resolve) => { one.once('spawn', resolve); });
  return one;
}

about('the version before stays, and an older one only while a program from it runs', async (at, t) => {
  const stay = () => at.lies().filter((one) => /^\d/.test(one));
  const comes = async (version: string, kind?: 'slow') => { at.offers(version, kind); await at.types(); return stay(); };
  await comes('1.0.0');
  const one = await runs(at, t);
  await comes('1.1.0');
  await comes('1.2.0');
  assert.deepEqual(await comes('1.3.0'), ['1.0.0', '1.2.0', '1.3.0'], 'a program from the first one runs');
  one.stdin.end();
  await new Promise((resolve) => { one.once('close', resolve); });
  assert.deepEqual(await comes('1.3.0'), ['1.2.0', '1.3.0'], 'the same one typed again');
  assert.deepEqual([await comes('1.2.0'), current(at)], [['1.2.0', '1.3.0'], '1.2.0'], 'the way back');
});
about('a version whose queue was not ready is never the one before', async (at) => {
  const comes = async (version: string, kind?: 'slow') => { at.offers(version, kind); await at.types(); };
  at.offers('1.0.0');
  await at.types(QUEUE);
  await comes('1.1.0');
  // A folder has the time at which its release was made, in whole seconds, and here all are made at once. This one was replaced long before.
  utimesSync(at.path(at.version('1.0.0')), 1_766_800_000, 1_766_800_000);
  await comes('1.2.0', 'slow');
  await comes('1.1.0');
  assert.deepEqual([at.lies(), current(at)], [['1.0.0', '1.1.0', ...WHOLE.slice(1)], '1.1.0']);
});

about('--remove takes only what is its own', async (at, _t, system) => {
  at.offers('1.0.0');
  const theirs = ['.local/bin/lease', '.oma/areas/Home.json', '.oma/engine-room/config/computer.json', '.oma/engine-room/config/keys/Anvil', '.oma/engine-room/config/keys/Heron',
    '.oma/engine-room/cache/projects/a', '.oma/engine-room/cache/results/12/a', '.oma/engine-room/data/another'];
  for (const one of theirs) at.put(one, '#!/bin/sh\necho theirs\n', 0o755);
  at.put(COMPUTER, '{"cores":2}');
  const { out } = await at.types(QUEUE);
  assert.ok(out.includes(`ln -sf '${at.path(at.version('lease'))}' '${at.path('.local/bin/lease')}'`), out);
  assert.equal(lease(at), 'theirs');
  const its = ['.oma/engine-room/data/workers.log', '.oma/engine-room/cache/code/a', '.oma/engine-room/cache/heavy', '.oma/engine-room/cache/jobs/copies/a', '.oma/engine-room/data/line', '.oma/engine-room/data/line-wal', '.oma/engine-room/data/record/a'];
  for (const one of its) at.put(one, '');
  // On a Mac the installation takes a service away too, before it lays it anew.
  at.put('asked', '');
  const gone = await at.types(['--remove']);
  assert.equal(gone.exit, 0, gone.out);
  assert.match(gone.out, /^This computer keeps the queue for 2 computers, and the queue goes with it\./m);
  for (const one of ['.oma/engine-room/cache/projects', '.oma/engine-room/cache/results', '.oma/engine-room/data/another', '.oma/engine-room/config/keys']) assert.ok(gone.out.split('This stays')[1]?.includes(at.path(one)), gone.out);
  assert.deepEqual([at.lies(), [...its, '.oma/engine-room/data/queue', '.oma/engine-room/data/queue.log', at.service('engine-room.queue')].filter(at.has)], [[], []]);
  assert.deepEqual(theirs.filter((one) => !at.has(one)), []);
  assert.ok(at.asked().includes(system === 'macos' ? `bootout gui/${process.getuid?.()}/engine-room.queue` : '--user disable --quiet --now engine-room.queue.service'));
});

about('--remove leaves no empty folder, and files that came back only beside another program', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  at.put('.oma/engine-room/cache/results/12/a', '');
  assert.equal((await at.types(['--remove'])).exit, 0);
  assert.deepEqual(['.oma', '.local/bin/lease'].filter(at.has), []);
});

for (const name of ['worker', 'command']) about(`--remove changes nothing while a ${name} runs, and ends it only when told`, async (at, t, system) => {
  at.offers('1.0.0');
  await at.types();
  const one = await runs(at, t, `/src/programs/${name}.ts`);
  const before = await at.types(['--remove']);
  assert.equal(before.exit, 3, 'it passes by itself');
  assert.match(before.out, new RegExp(`a job of this computer is not over \\(programs: ${one.pid}\\).*Nothing changed$`, 'm'));
  assert.deepEqual(at.lies(), WHOLE);
  assert.equal((await at.types(['--remove', '--with-jobs'])).exit, 0);
  assert.deepEqual(at.lies(), []);
  if (system === 'linux') assert.ok(at.asked().some((words) => /^--user stop engineroom-[0-9a-f]{12}\.slice$/.test(words)));
});

test('real installer: on a Mac --remove --with-jobs takes the services of the workers away too, and what their jobs have started', { skip: NOT_REAL || (HERE !== 'macos' && 'only a Mac has launchd') || NOT_ALONE }, async (t) => {
  const at = home('macos');
  t.after(at.leaves);
  at.offers('1.0.0', 'good', ['careful', 'passage', 'run', 'shared', 'talk']);
  await at.types();
  const doors = at.path('.oma/engine-room/data/doors');
  mkdirSync(doors, { recursive: true });
  t.after(() => takesAway(doors));
  const starts = startsOnMac({ number: process.getuid?.() ?? 0, own: {}, worker: LEAVES, folder: doors, log: at.path('log'), fresh: () => 'x', endOf, clock: realClock, kind: TRIAL });
  const [run, idle] = [given(isMark, 'a1'), given(isMark, 'a2')];
  for (const one of [run, idle]) {
    const end = await starts.open(one, null);
    assert.ok(typeof end === 'object');
    assert.ok(typeof await end.line(4_000) === 'object');
    await end.write(new TextEncoder().encode(one === run ? 'leave\n' : 'go\n'));
    await end.line(4_000);
  }
  assert.ok(await isKeptOnMac(doors));
  const { exit, out } = await at.types(['--remove', '--with-jobs']);
  assert.equal(exit, 0, out);
  assert.equal(await isKeptOnMac(doors), false);
});

/** What has to stand in the file, or a job opens a window for a password, and ends when the receiver starts anew. */
about('the services of a Mac begin with the person, in a session of their own', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  const said = spawnSync('python3', ['-c', 'import json, plistlib, sys; print(json.dumps(plistlib.load(open(sys.argv[1], "rb"))))', at.path(at.service('engine-room.queue'))], { encoding: 'utf8' });
  const { ProgramArguments: words, StandardOutPath: log, ...rest } = JSON.parse(said.stdout) as Record<string, unknown>;
  assert.deepEqual(words, ['/bin/bash', '-lc', `exec '${at.path(at.version('start'))}' queue '${at.path('.oma/engine-room/data/queue')}' 127.0.0.1 4700`]);
  assert.deepEqual(rest, { Label: 'engine-room.queue', RunAtLoad: true, KeepAlive: true, SessionCreate: true, AbandonProcessGroup: true, ProcessType: 'Interactive', StandardErrorPath: log });
}, ['macos']);

about('a Mac that lacks something hears what, and nothing changes', async (at) => {
  at.offers('1.0.0');
  at.put('macos', '13.4.1\n');
  assert.match((await at.types()).out, /it needs macOS 13\.5 or newer, and this is 13\.4\.1\. Nothing changed$/m);
  at.put('macos', '26.0\n');
  at.put('no-tools', '');
  assert.match((await at.types()).out, /xcode-select --install {2}Nothing changed$/m);
  assert.deepEqual(at.lies(), []);
}, HERE === 'macos' ? [] : ['macos']);

const KEEPS = 'engine-room.queue';
const heldBy = (name: string) => `Engine Room: ${name} does not go: launchd still has this service a minute after it was asked to end it. Restart this Mac, and type the same again`;
const lastLine = (out: string) => out.trim().split('\n').at(-1);
for (const looks of ['1', '2']) about(`an update waits for a service that launchd still ends, for ${looks} of its looks`, async (at) => {
  at.put(COMPUTER, ASKS);
  at.offers('1.0.0');
  assert.equal((await at.types(QUEUE)).exit, 0);
  at.put('goes-after', looks);
  at.offers('1.1.0');
  const { exit, out } = await at.types();
  assert.deepEqual([exit, current(at), at.state()], [0, '1.1.0', [...OLD, 'kept by 1.1.0']], out);
  assert.deepEqual([KEEPS, RECEIVER].filter((name) => !at.has(`taken/${name}`)), []);
  assert.doesNotMatch(out, /Boot-out/);
  const gone = await at.types(['--remove']);
  assert.deepEqual([gone.exit, at.lies(), [KEEPS, RECEIVER].filter((name) => at.has(`taken/${name}`))], [0, [], []], gone.out);
}, ['macos']);
about('a queue that launchd never lets go is named, and nothing of it changes', async (at) => {
  at.offers('1.0.0');
  await at.types(QUEUE);
  at.put('goes-after', 'ever');
  at.offers('1.1.0');
  const { exit, out } = await at.types();
  assert.deepEqual([exit, out.trim(), current(at), at.state(), at.lies()], [1, heldBy(KEEPS), '1.0.0', OLD, ['1.0.0', '1.1.0', 'cannot-start.cjs', 'current', 'lease', 'marketplace', 'start']], out);
  const removed = await at.types(['--remove']);
  assert.deepEqual([removed.exit, lastLine(removed.out), at.has(at.service(KEEPS)), at.state()], [1, heldBy(KEEPS), true, OLD], removed.out);
  at.takes('goes-after');
  assert.equal((await at.types()).exit, 0);
  assert.deepEqual([current(at), at.state()], ['1.1.0', [...OLD, 'kept by 1.1.0']]);
}, ['macos']);
about('a receiver that launchd never lets go is named', async (at) => {
  at.put(COMPUTER, ASKS);
  at.offers('1.0.0');
  await at.types();
  at.put('goes-after', 'ever');
  at.offers('1.1.0');
  const { exit, out } = await at.types();
  assert.deepEqual([exit, out.trim()], [1, heldBy(RECEIVER)]);
}, ['macos']);
