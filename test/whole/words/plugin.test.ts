// The plugin: its one script with the Bash of this computer, in an empty home, and the files that lead the three programs to it. The
// programs themselves are not started here.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { type TestContext } from 'node:test';
import { enveloped } from '../../../src/words/domain/envelope.ts';
import { say } from '../../../src/words/offers.ts';
import { endsWith, ran } from '../../driver/ends-with-test.ts';
import { NOT_REAL } from '../../driver/real.ts';

const [HOSTS, MOMENTS] = [['claude', 'codex', 'copilot'], ['start', 'child', 'failed']] as const;
const SESSION = ['start', 'child'] as const;
type Host = typeof HOSTS[number];
const COMMAND = `exec '${process.execPath}' '${resolve('src/programs/command.ts')}' "$@"`;
const WORDS = say({ say: 'session', lone: true, silent: false });
const HANGS = 'exec tail -f /dev/null';

/** What a program hands to the hook of a failed command. */
const GIVEN = '{"session_id":"s1","tool_name":"Bash","error":"Exit code 143"}';

/** A home with a program `lease` that is this text of a shell, or with none. `asks`: its settings name a queue. */
function computer(t: TestContext, { lease, joined = false, asks = false }: { readonly lease?: string; readonly joined?: boolean; readonly asks?: boolean }) {
  const home = mkdtempSync(join(tmpdir(), 'plugin-'));
  t.after(() => rmSync(home, { recursive: true }));
  if (lease !== undefined) {
    mkdirSync(join(home, '.local/bin'), { recursive: true });
    writeFileSync(join(home, '.local/bin/lease'), `#!/bin/sh\n${lease}\n`, { mode: 0o755 });
  }
  if (joined) {
    mkdirSync(join(home, '.oma/engine-room/config'), { recursive: true });
    writeFileSync(join(home, '.oma/engine-room/config/computer.json'), asks ? '{\n  "server": { "address": "kettle.example.com:4600" }\n}\n' : '{}');
  }
  const before = readdirSync(home, { recursive: true }).sort();
  return async (host: Host = 'claude', moment: typeof MOMENTS[number] = 'start', exit = 0): Promise<string> => {
    // Whatever the script starts holds the fourth channel too, and this does not come back before all of it has ended.
    const { status, stdout, stderr } = await ran(t, 'bash', [resolve('plugin/hooks/engine-room.sh'), host, moment], {
      env: { PATH: '/usr/bin:/bin', HOME: home }, input: moment === 'failed' ? GIVEN : '', fourth: true,
    });
    assert.deepEqual([status, stderr], [exit, ''], 'no session is stopped, and nothing is left running');
    assert.deepEqual(readdirSync(home, { recursive: true }).sort(), before, 'nothing is written');
    return stdout;
  };
}

test('real plugin: each program gets the words of the command in its own envelope', { skip: NOT_REAL }, async (t) => {
  const says = computer(t, { lease: COMMAND, joined: true });
  for (const host of HOSTS) for (const moment of SESSION) assert.equal(await says(host, moment), `${enveloped({ name: host, moment }, WORDS)}\n`);
  const other = enveloped({ name: 'claude', moment: 'start' }, 'what a later lease says');
  assert.equal(await computer(t, { lease: `echo '${other}'`, joined: true })(), `${other}\n`, 'what lease says in time comes first');
});

test('real plugin: a lease that is late, as on a busy computer, takes nothing from a session but what the queue would say', { skip: NOT_REAL }, async (t) => {
  await Promise.all([false, true].flatMap((asks) => {
    const says = computer(t, { lease: HANGS, joined: true, asks });
    const words = say({ say: 'session', lone: !asks, silent: false });
    return HOSTS.flatMap((host) => SESSION.map(async (moment) => assert.equal(await says(host, moment), `${enveloped({ name: host, moment }, words)}\n`, `${host} ${moment}`)));
  }));
});

test('real plugin: a computer without Engine Room, and an answer that is none, say nothing', { skip: NOT_REAL }, async (t) => {
  assert.equal(await computer(t, {})(), '');
  const other = enveloped({ name: 'copilot', moment: 'start' }, 'hello');
  const answers = ['echo "lease: there is no word hook" >&2; exit 2', 'echo "{}"', `printf 'a "b"\\n\\n{"c\\n'`, `echo '${other}'`, 'head -c 100000 /dev/zero | tr "\\0" x', 'exec yes'];
  for (const lease of answers) assert.equal(await computer(t, { lease, joined: true })(), '', lease);
  const long = enveloped({ name: 'claude', moment: 'start' }, 'x'.repeat(100_000));
  assert.equal(await computer(t, { lease: `cat <<'END'\n${long}\nEND`, joined: true })(), '', 'the right envelope, and far too much in it');
});

test('real plugin: a failed command is handed to lease with what the program has said of it, and each program gets the answer as it reads it', { skip: NOT_REAL }, async (t) => {
  const text = 'lease: this command was ended (npm test).  lease cpu -- npm test\nlease: look at git status';
  const answers = (host: 'claude' | 'copilot', given = GIVEN) => `[ "$1 $2 $3 $(cat)" = 'hook failed ${host} ${given}' ] && cat <<'END'\n${enveloped({ name: host, moment: 'failed' }, text)}\nEND`;
  const claude = await computer(t, { lease: answers('claude') })('claude', 'failed');
  assert.deepEqual(JSON.parse(claude), { hookSpecificOutput: { hookEventName: 'PostToolUseFailure', additionalContext: text } });
  assert.equal(await computer(t, { lease: answers('copilot') })('copilot', 'failed', 2), `${text}\n`, 'with 2 Copilot shows its agent what the hook has printed');
});
test('real plugin: after a failed command nothing is said by a lease that knows nothing of it, is an older one, hangs, or is not there', { skip: NOT_REAL }, async (t) => {
  for (const lease of ['echo "{}"', 'echo "lease: wrong" >&2; exit 2', 'exec yes', 'exec tail -f /dev/null', undefined]) {
    const says = computer(t, { ...lease !== undefined && { lease }, joined: true });
    for (const host of ['claude', 'copilot'] as const) assert.equal(await says(host, 'failed'), '', `${host}: ${lease}`);
  }
  const real = computer(t, { lease: COMMAND, joined: true });
  for (const host of HOSTS) assert.equal(await real(host, 'failed'), '', 'no receiver is there, and none is started');
});

test('real plugin: a program that never ends what it hands over holds nobody up, and one that hands over much is read', { skip: NOT_REAL }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'plugin-'));
  t.after(() => rmSync(home, { recursive: true }));
  mkdirSync(join(home, '.local/bin'), { recursive: true });
  const runs = async (lease: string, given: string, ends: boolean) => {
    writeFileSync(join(home, '.local/bin/lease'), `#!/bin/sh\n${lease}\n`, { mode: 0o755 });
    const hook = endsWith(t, spawn('bash', [resolve('plugin/hooks/engine-room.sh'), 'claude', 'failed'], { env: { PATH: '/usr/bin:/bin', HOME: home }, stdio: ['pipe', 'pipe', 'inherit'] }));
    const broken: string[] = [];
    hook.stdin.on('error', (error: NodeJS.ErrnoException) => broken.push(error.code ?? ''));
    hook.stdout.resume();
    if (ends) hook.stdin.end(given); else hook.stdin.write(given);
    const [exit] = await once(hook, 'close');
    return { exit, broken };
  };
  for (const lease of ['cat >/dev/null; echo "{}"', 'echo "{}"', 'exit 1']) assert.equal((await runs(lease, GIVEN, false)).exit, 0, `it had to be ended: ${lease}`);
  const much = 'x'.repeat(1_000_000);
  for (const lease of ['cat >/dev/null; echo "{}"', 'echo "{}"', 'exec tail -f /dev/null']) assert.deepEqual((await runs(lease, much, true)).broken, [], lease);
});

test('real plugin: a command that is not there is told only where Engine Room was laid, and one that hangs is ended', { skip: NOT_REAL }, async (t) => {
  const says = computer(t, { joined: true });
  for (const host of HOSTS) {
    const line = await says(host, 'child');
    const its = JSON.parse(line) as { additionalContext?: string; hookSpecificOutput?: { additionalContext: string } };
    const text = its.additionalContext ?? its.hookSpecificOutput?.additionalContext ?? '';
    assert.match(text, /one after the other.* lease does not answer\.$/);
    assert.equal(line, `${enveloped({ name: host, moment: 'child' }, text)}\n`);
  }
  assert.equal(await computer(t, { lease: HANGS })(), '', 'a program of that name that is not of Engine Room');
});

test('real plugin: each program finds its hooks, and the plugin has one name and one version', { skip: NOT_REAL }, () => {
  const file = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
  type Hook = { readonly command?: string; readonly args?: readonly string[]; readonly hooks?: readonly Hook[] };
  const FILES = { claude: ['.claude-plugin/plugin.json', 'hooks/hooks.json'], codex: ['.codex-plugin/plugin.json', 'hooks/codex.json'], copilot: ['.plugin/plugin.json', 'hooks/copilot.json'] } as const;
  const manifests = HOSTS.map((host) => {
    const [manifest, path] = FILES[host];
    const { hooks } = file<{ hooks: Readonly<Record<string, readonly Hook[]>> }>(`plugin/${path}`);
    assert.deepEqual(Object.keys(hooks), { claude: ['SessionStart', 'SubagentStart', 'PostToolUseFailure'], codex: ['SessionStart', 'SubagentStart'], copilot: ['sessionStart', 'subagentStart', 'postToolUseFailure'] }[host]);
    for (const [n, [hook]] of Object.values(hooks).entries()) assert.match(hook?.args?.join(' ') ?? hook?.hooks?.[0]?.command ?? '', new RegExp(`PLUGIN_ROOT\\}/hooks/engine-room\\.sh"? ${host} ${MOMENTS[n]}$`));
    const { hooks: named, ...same } = file<{ hooks?: string; name: string }>(`plugin/${manifest}`);
    assert.equal(named?.replace('./', ''), host === 'claude' ? undefined : path, 'Claude Code takes hooks/hooks.json by itself, and a second time when it is named');
    return same;
  });
  for (const one of manifests) assert.deepEqual(one, manifests[0]);
  const market = file<{ plugins: readonly { name: string; source: string }[] }>('.claude-plugin/marketplace.json');
  assert.deepEqual(market.plugins.map(({ name, source }) => [name, source]), [[manifests[0]?.name, './plugin']]);
});
