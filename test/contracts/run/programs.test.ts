import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { constants, readFileSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { programsOf } from '../../../sim/ports/run/programs.ts';
import { programsOn } from '../../../src/run/adapters/programs/linux.ts';
import { programsOnMac } from '../../../src/run/adapters/programs/macos.ts';
import { unitOf } from '../../../src/run/domain/group.ts';
import type { Running, Started } from '../../../src/run/ports/programs.ts';
import { BEGINS_LATE, DOES, HIDES, HIDING, invented, LETS_GO, ODDLY_NAMED, onThis, SHEDS, STAYS, UNASKED, type Computer, type Kind, type Stands } from '../../driver/programs.ts';
import { NO_NAMESPACE, NOT_REAL } from '../../driver/real.ts';
import { APART, childrenOf, everybody, IS_MAC, NOT_ALONE, printed } from '../../driver/system.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { realClock } from '../../../src/shared/adapters/clock/node.ts';
import { isMark } from '../../../src/shared/domain/texts.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

/** Starts one of the programs and keeps what it prints. */
async function starts({ programs, tmp, variables }: Computer, kind: Kind, prepares = false): Promise<Started & { said(): string; has(text: string): boolean }> {
  const said = { out: '', err: '' };
  const [text] = DOES[kind];
  const one = await programs.start(prepares ? { text } : { words: ['sh', '-c', text] }, tmp, variables, (from, some) => { said[from] += new TextDecoder().decode(some); });
  return { ...one, said: () => `${said.out}|${said.err}`, has: (some) => said.out.includes(some) };
}
async function left({ programs }: Computer): Promise<readonly Running[]> {
  const all = await programs.running();
  assert.ok(all !== 'could not ask');
  return all;
}
const commands = async (computer: Computer) => (await left(computer)).map(({ command }) => command).sort();

function contract(side: string, open: (t: TestContext, stands: Stands) => Promise<Computer>, skip: string | false) {
  const about = (what: string, does: (computer: Computer) => Promise<void>, stands: Stands = { alone: false }) => test(`${side} run/programs: ${what}`, { skip: skip || (side === 'real' && ((stands.alone && NOT_ALONE) || (stands.small && NO_NAMESPACE))) }, async (t) => does(await open(t, stands)));

  about('says what a program prints, and of its end what a shell would', async (computer) => {
    for (const prepares of [false, true]) {
      const one = await starts(computer, 'prints', prepares);
      assert.equal(await one.exit, 3);
      await one.silent;
      assert.equal(one.said(), 'one\n|two\n');
    }
    for (const [kind, exit] of [['forced', 137], ['asked', 143]] as const) assert.equal(await (await starts(computer, kind)).exit, exit);
    assert.equal(await (await computer.programs.start({ words: ['/nowhere/program', 'a'] }, computer.tmp, computer.variables, () => {})).exit, 127);
    assert.deepEqual(await left(computer), []);
  });

  for (const alone of [true, false]) about(`${alone ? 'alone in its group' : 'in a group with others'} it finds all that a job has left, and nobody else`, async (computer) => {
    assert.equal(computer.ends, alone ? 'the group' : 'only its own');
    assert.deepEqual(await left(computer), []);
    const holds = await starts(computer, 'leaves');
    const goes = await starts(computer, 'lets go');
    for (const one of [holds, goes]) assert.equal(await one.exit, 0);
    await goes.silent;
    // They were started by a shell that has gone, so for a moment they can still have its words.
    await computer.until(async () => (await commands(computer)).join() === [STAYS.holds, STAYS['in a session of its own'], STAYS['has lost its parent']].join());
    let silent = false;
    void holds.silent.then(() => { silent = true; });
    for (const one of await left(computer)) if (one.command !== STAYS.holds) await computer.programs.end(one, 'ask');
    await computer.until(async () => (await commands(computer)).join() === STAYS.holds);
    assert.equal(silent, false, 'one of them still holds the output');
    for (const one of await left(computer)) await computer.programs.end(one, 'ask');
    await holds.silent;
    await computer.until(async () => !(await left(computer)).length);
    assert.equal(await computer.neighbour(), true);
  }, { alone });

  about('a program that does not hear the question is ended by force', async (computer) => {
    const one = await starts(computer, 'deaf');
    await computer.until(() => one.has('here'));
    await computer.until(async () => (await commands(computer)).join() === (side === 'real' ? STAYS.deaf : `sh -c ${DOES.deaf[0]}`));
    const [deaf] = await left(computer) as [Running];
    await computer.programs.end(deaf, 'ask');
    assert.deepEqual(await left(computer), [deaf]);
    await computer.programs.end({ ...deaf, start: deaf.start - 1 }, 'force');
    assert.deepEqual(await left(computer), [deaf], 'the number belonged to another one before');
    await computer.programs.end(deaf, 'force');
    assert.equal(await one.exit, 137);
    await computer.until(async () => !(await left(computer)).length);
    await computer.programs.end(deaf, 'force');
    assert.equal(await computer.neighbour(), true);
  });

  about('says of any run whether the system shows a program of it', async (computer) => {
    const { programs, tmp, run } = computer;
    assert.equal(await programs.shows(run, tmp), 'no');
    const one = await starts(computer, 'stays');
    await computer.until(() => one.has('here'));
    assert.deepEqual([await programs.shows(run, tmp), await programs.shows(given(isMark, 'w7d3n5q2'), '/tmp/j-another')], ['yes', 'no']);
    for (const program of await left(computer)) await programs.end(program, 'force');
    await one.exit;
    await computer.until(async () => await programs.shows(run, tmp) === 'no');
  });

  about('the system holds nothing for a job that has given it nothing', async (computer) => {
    assert.equal(await (await starts(computer, 'prints')).exit, 3);
    assert.equal(await computer.programs.release(), 'nothing');
    assert.equal(await computer.neighbour(), true);
  });

  about('keeps what was printed, and gives any part of it', async ({ programs }) => {
    assert.equal(await programs.write(bytes('one\n')), 'kept');
    assert.equal(await programs.write(bytes('two\n')), 'kept');
    assert.deepEqual(await programs.read(2, 4), bytes('e\ntw'));
    assert.deepEqual(await programs.read(4, 4), bytes('two\n'));
  });

  about('a write that finds no room leaves nothing of it behind', async ({ programs }) => {
    assert.equal(await programs.write(bytes('one\n')), 'kept');
    assert.equal(await programs.write(bytes('two\n')), 'kept');
    assert.equal(await programs.write(new Uint8Array(100_000).fill(120)), 'no-room');
    assert.deepEqual(await programs.read(4, 4), bytes('two\n'));
    assert.deepEqual((await programs.read(0, 9)).subarray(0, 8), bytes('one\ntwo\n'));
  }, { alone: false, small: true });
}

contract('simulated', (_, stands) => invented(stands, programsOf), false);
const here = IS_MAC ? programsOnMac : programsOn;
contract('real', (t, stands) => onThis(t, stands, IS_MAC ? programsOnMac : programsOn), NOT_REAL);

const real = (what: string, does: (computer: Computer, t: TestContext) => Promise<void>) => test(`real run/programs: ${what}`, { skip: NOT_REAL }, async (t) => does(await onThis(t, { alone: false }, here), t));

real('a program gets its words, its folder and its variables as they are, and no input', async ({ programs, tmp, variables }) => {
  let out = '';
  const words = ['A=1', 'it\'s "so"', 'two  spaces ', '$HOME', '*', '', '-n', 'a\nb'];
  const show = 'printf "[%s]" "$@"; echo; pwd; cat; env | grep -v "^\\(PWD\\|OLDPWD\\|SHLVL\\|_\\)=" | sort';
  const one = await programs.start({ words: ['sh', '-c', show, 'sh', ...words] }, tmp, { ...variables, WORDS: 'a = "b"\'c', EMPTY: '' }, (_, some) => { out += new TextDecoder().decode(some); });
  assert.equal(await one.exit, 0);
  await one.silent;
  assert.equal(out, `${words.map((word) => `[${word}]`).join('')}\n${tmp}\nEMPTY=\nPATH=/usr/bin:/bin\nTMPDIR=${tmp}\nWORDS=a = "b"'c\n`);
  const missing = await programs.start({ words: ['true'] }, `${tmp}/nowhere`, variables, () => {});
  assert.notEqual(await missing.exit, 0);
});

real('names a program by its words as they are, in any language', async (computer) => {
  const { programs, tmp, variables, until } = computer;
  await programs.start({ words: ['sh', '-c', `${STAYS.plain}; true`, 'caf\u{e9}', '\u{4e80}'] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).toSorted().join() === [`sh -c ${STAYS.plain}; true caf\u{e9} \u{4e80}`, STAYS.plain].join());
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
});

real('knows a program that it has seen before, also when its parents have gone and it has thrown away its variables', async (computer) => {
  const { programs, variables, until } = computer;
  const one = await programs.start({ words: ['sh', '-c', `env -i ${APART} ${STAYS['without variables']} >/dev/null 2>&1 & exec ${STAYS.parent}`] }, '/', variables, () => {});
  await until(async () => (await commands(computer)).join() === [STAYS['without variables'], STAYS.parent].join());
  for (const { command, ...program } of await left(computer)) if (command === STAYS.parent) await programs.end(program, 'force');
  await one.exit;
  await until(async () => (await commands(computer)).join() === STAYS['without variables']);
  for (const program of await left(computer)) await programs.end(program, 'ask');
  await until(async () => !(await left(computer)).length);
  assert.equal(await computer.neighbour(), true);
});

real('finds and ends a program whose name looks like the fields behind it', async (computer) => {
  const { programs, tmp, variables, until } = computer;
  await programs.start({ words: ['sh', '-c', ODDLY_NAMED] }, tmp, variables, () => {});
  await until(async () => (await left(computer)).length === 3);
  assert.equal((await commands(computer)).filter((command) => command.includes('a) S 1 (b')).length, 1);
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
});

real('finds and ends a program of the job that hides itself', async (computer) => {
  const { programs, tmp, variables, until } = computer;
  const one = await programs.start({ words: ['sh', '-c', HIDES] }, tmp, variables, () => {});
  assert.equal(await one.exit, 0);
  const wanted = HIDING(tmp);
  await until(async () => (await commands(computer)).join() === wanted.join());
  for (const program of await left(computer)) await programs.end(program, 'ask');
  await until(async () => !(await left(computer)).length);
  assert.equal(await computer.neighbour(), true);
});

real('knows nothing of a job beside it, not even of one with the same name', async (computer, t) => {
  const beside = await onThis(t, { alone: !NOT_ALONE, run: computer.run }, here);
  for (const one of [computer, beside]) await one.programs.start({ words: ['sh', '-c', HIDES] }, one.tmp, one.variables, () => {});
  const wanted = (tmp: string) => HIDING(tmp).join();
  // For a moment a program still has the words of whoever has started it.
  for (const one of [computer, beside]) await one.until(async () => (await commands(one)).join() === wanted(one.tmp));
  for (const one of [computer, beside]) assert.equal((await commands(one)).join(), wanted(one.tmp));
  for (const program of await left(computer)) await computer.programs.end(program, 'ask');
  await computer.until(async () => !(await left(computer)).length);
  assert.equal((await commands(beside)).join(), wanted(beside.tmp));
  for (const program of await left(beside)) await beside.programs.end(program, 'ask');
  await beside.until(async () => !(await left(beside)).length);
});

const OWN = IS_MAC ? 0 : Number(readFileSync('/proc/self/oom_score_adj', 'utf8'));
if (!IS_MAC) test('real run/programs: a program of a job goes before its worker when memory runs out, and what it starts with it', { skip: NOT_REAL || (OWN >= 800 && 'a job of Engine Room goes that early itself, and no program may take it back') }, async (t) => {
  const { programs, tmp, variables } = await onThis(t, { alone: false }, here);
  let said = '';
  const one = await programs.start({ words: ['sh', '-c', 'cat /proc/self/oom_score_adj; cat /proc/$PPID/oom_score_adj'] }, tmp, variables, (_, some) => { said += new TextDecoder().decode(some); });
  await one.silent;
  assert.deepEqual(said.trim().split('\n').map(Number), [800, OWN]);
});

real('has looked at what runs before anybody asks, and knows what has thrown away every sign of the job', async (computer) => {
  const { programs, tmp, variables, until } = computer;
  const one = await programs.start({ words: ['sh', '-c', SHEDS] }, tmp, variables, () => {});
  await one.exit;
  assert.deepEqual(await commands(computer), [STAYS['without variables']]);
  for (const program of await left(computer)) await programs.end(program, 'ask');
  await until(async () => !(await left(computer)).length);
});

real('a program that has ended is not left, also when nobody has asked how', async (computer) => {
  const { programs, tmp, variables, until } = computer;
  await programs.start({ words: ['sh', '-c', UNASKED] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).join() === STAYS.parent);
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
});

real('says like a shell that a command with too long a word did not begin', async ({ programs, tmp, variables }) => {
  let said = '';
  const one = await programs.start({ words: ['echo', 'x'.repeat(2_100_000)] }, tmp, variables, (_, some) => { said += new TextDecoder().decode(some); });
  assert.equal(await one.exit, 126);
  await one.silent;
  assert.match(said, /E2BIG/);
});

real('a program that prints more than anybody reads waits, and loses nothing', async ({ programs, tmp, variables, until }) => {
  let size = 0;
  const one = await programs.start({ words: ['sh', '-c', 'head -c 3000000 /dev/zero; echo done >&2'] }, tmp, variables, (_, some) => { size += some.length; });
  one.reads(false);
  one.reads(true);
  await one.silent;
  await until(() => size === 3_000_005);
});

for (const alone of [true, false]) test(`real run/programs: ${alone ? 'alone in its group' : 'in a group with others'} it finds and ends a program that was let go at once and only writes into the temporary folder, with its helper`, { skip: NOT_REAL || (alone && NOT_ALONE) }, async (t) => {
  const computer = await onThis(t, { alone }, here);
  const { programs, tmp, variables, until, run } = computer;
  // It has never seen the worker of that job, as the next one that clears up.
  const next = await onThis(t, { alone: false }, here);
  t.after(async () => { for (const { number, command } of await everybody()) if (command.includes(`${LETS_GO.names}${tmp}/`)) process.kill(number, 'SIGKILL'); });
  const one = await programs.start({ words: ['sh', '-c', LETS_GO.text] }, tmp, variables, () => {});
  assert.equal(await one.exit, 0);
  const isIts = (command: string) => command.includes(`${LETS_GO.names}${tmp}/profile`) || command === LETS_GO.helper;
  await until(async () => { const all = await commands(computer); return all.length === 2 && all.every(isIts); });
  assert.deepEqual([await next.programs.shows(run, tmp), await next.programs.shows(next.run, next.tmp)], ['yes', 'no']);
  assert.deepEqual(await commands(next), [], 'it is no program of the job beside it');
  for (const program of await left(computer)) await programs.end(program, 'ask');
  await until(async () => !(await left(computer)).length);
  assert.equal(await next.programs.shows(run, tmp), 'no');
  assert.deepEqual([await computer.neighbour(), await next.neighbour()], [true, true]);
});

real('waits at the last look for the first file of a program that has only just begun', async (computer, t) => {
  const { programs, tmp, variables, until } = computer;
  const its = async () => (await everybody()).filter(({ command }) => command.includes(BEGINS_LATE.kid) && command.includes(tmp));
  t.after(async () => { for (const { number } of await its()) process.kill(number, 'SIGKILL'); });
  const one = await programs.start({ words: ['sh', '-c', BEGINS_LATE.text] }, tmp, variables, () => {});
  assert.equal(await one.exit, 0);
  await until(async () => (await its()).some(({ command }) => command.startsWith('/bin/sh')));
  const asked = left(computer);
  await writeFile(join(tmp, 'go'), 'go\n');
  assert.ok((await asked).some(({ command }) => command.includes(BEGINS_LATE.kid)));
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
});

for (const alone of [true, false]) test(`real run/programs: ${alone ? 'alone in its group' : 'in a group with others'} it leaves whoever looks into the folder of the job alone`, { skip: NOT_REAL || (alone && NOT_ALONE) }, async (t) => {
  const computer = await onThis(t, { alone }, here);
  const { programs, tmp, variables, until } = computer;
  const theirs = spawn(process.execPath, ['-e', 'console.log("here"); process.stdin.resume()'], { cwd: tmp, env: variables, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => theirs.kill('SIGKILL'));
  await new Promise((resolve) => { theirs.stdout.once('data', resolve); });
  // Four from elsewhere whose starter has gone: who follows what is printed, who reads it by its input, an editor with its swap file, and who saves a file there without naming the folder.
  await writeFile(join(tmp, 'log'), 'one\n');
  const looks = `cd /; /usr/bin/tail -f "$1/log" >/dev/null 2>&1 & echo $!; ${APART} sleep 1011 <"$1/log" >/dev/null 2>&1 & echo $!; ${APART} sleep 1012 >"$1/.log.swp" 2>/dev/null & echo $!; ${APART} sleep 1013 >"$1/saved" 2>/dev/null & echo $!`;
  const lookers = (await printed('/bin/sh', '-c', looks, 'sh', tmp)).trim().split('\n').map(Number);
  assert.equal(lookers.length, 4);
  t.after(() => { for (const number of lookers) try { process.kill(number, 'SIGKILL'); } catch { /* it has ended by itself */ } });
  await programs.start({ words: ['sh', '-c', `exec ${STAYS.parent}`] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).includes(STAYS.parent));
  assert.deepEqual(await commands(computer), [STAYS.parent]);
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
  assert.deepEqual([theirs.exitCode, theirs.signalCode], [null, null]);
  for (const number of lookers) assert.ok(process.kill(number, 0));
  theirs.stdin.end();
  await new Promise((resolve) => { theirs.once('close', resolve); });
});

test('real run/programs: whoever stands in the group of a worker is a program of its run, also without its mark', { skip: NOT_REAL || (IS_MAC && 'a Mac has no such group') }, async (t) => {
  const { programs, until } = await onThis(t, { alone: false }, here);
  const run = given(isMark, randomBytes(6).toString('hex'));
  const theirs = spawn('systemd-run', ['--user', '--scope', '--quiet', '--collect', `--unit=${unitOf(run, 'a')}`, process.execPath, '-e', 'console.log("here"); process.stdin.resume()'], { stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => theirs.kill('SIGKILL'));
  await new Promise((resolve) => { theirs.stdout.once('data', resolve); });
  assert.deepEqual([await programs.shows(run, ''), await programs.shows(given(isMark, run.slice(0, -1)), '')], ['yes', 'no']);
  theirs.stdin.end();
  await new Promise((resolve) => { theirs.once('close', resolve); });
  await until(async () => await programs.shows(run, '') === 'no');
});

test('real run/programs: of a run that has begun, and whose temporary folder nobody knows, it cannot say whether a program is left', { skip: NOT_REAL }, async (t) => {
  const { programs, tmp, run } = await onThis(t, { alone: false }, here);
  assert.deepEqual([await programs.shows(run, tmp), await programs.shows(run, ''), await programs.shows(given(isMark, 'w7d3n5q2'), '')], ['no', 'could not ask', 'no']);
});

const onMac = (what: string, does: (computer: Computer, t: TestContext) => Promise<void>) => test(`real run/programs: ${what}`, { skip: NOT_REAL || (!IS_MAC && 'only a Mac has it') }, async (t) => does(await onThis(t, { alone: false }, here), t));

onMac('ends nothing that it has not found itself', async ({ programs, tmp, variables, until }, t) => {
  const theirs = spawn(process.execPath, ['-e', 'console.log("here"); process.stdin.resume()'], { stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => theirs.kill('SIGKILL'));
  await new Promise((resolve) => { theirs.stdout.once('data', resolve); });
  await programs.start({ words: ['sh', '-c', `exec ${STAYS.parent}`] }, tmp, variables, () => {});
  let start = 0;
  await until(async () => { const all = await programs.running(); start = all === 'could not ask' ? 0 : all[0]?.start ?? 0; return start > 0; });
  for (const wrong of [start, start - 1, 1, 0]) await programs.end({ number: theirs.pid as number, start: wrong }, 'force');
  assert.deepEqual([theirs.exitCode, theirs.signalCode], [null, null]);
});

onMac('never ends the program that may be waiting for the password of a keychain', async (computer) => {
  const { programs, tmp, variables, until, spared } = computer;
  // Node under the name of that program. It goes when its input ends, as the real one does.
  await copyFile(process.execPath, spared, constants.COPYFILE_FICLONE);
  const wanted = [`${spared} -e process.stdin.resume()`, STAYS.parent];
  const one = await programs.start({ words: ['sh', '-c', `${STAYS.parent} | exec '${spared}' -e 'process.stdin.resume()'`] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).filter((command) => wanted.includes(command)).join() === wanted.join());
  const keeps = (await left(computer)).find(({ command }) => command === wanted[0]) as Running;
  await programs.end(keeps, 'force');
  assert.ok((await left(computer)).some(({ start }) => start === keeps.start));
  for (const program of await left(computer)) if (program.command === STAYS.parent) await programs.end(program, 'ask');
  await one.exit;
  await until(async () => !(await left(computer)).length);
});

onMac('goes on when a job has ended the program that it asks', async (computer) => {
  const { programs, tmp, variables, until, worker } = computer;
  await programs.start({ words: ['sh', '-c', `exec ${STAYS.parent}`] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).join() === STAYS.parent);
  const asks = await childrenOf(worker, /python/i);
  assert.equal(asks.length, 1);
  process.kill(asks[0] as number, 'SIGKILL');
  await until(async () => { const all = await programs.running(); return all !== 'could not ask' && all.map(({ command }) => command).join() === STAYS.parent; });
  for (const program of await left(computer)) await programs.end(program, 'ask');
  await until(async () => !(await left(computer)).length);
});

onMac('a job steps back behind the programs of the person, with all that it starts, but not its worker, nor a job that measures time', async (computer) => {
  const { programs, tmp, variables, until, worker } = computer;
  const all = [STAYS['in a session of its own'], STAYS.parent];
  // The first asks for the class of what a person waits for, and leaves the job.
  const asks = 'import ctypes, os; os.fork() and os._exit(0); os.setsid(); ctypes.CDLL(None).pthread_set_qos_class_self_np(25, 0); os.execvp("sleep", ["sleep", "1004"])';
  await programs.start({ words: ['sh', '-c', `/usr/bin/python3 -I -S -c '${asks}' >/dev/null 2>&1; exec ${STAYS.parent}`] }, tmp, variables, () => {});
  await until(async () => (await commands(computer)).join() === all.join());
  const at = async (number: number) => Number(await printed('/bin/ps', '-o', 'pri=', '-p', String(number)));
  for (const { number, command } of await left(computer)) assert.ok(await at(number) <= 20, command);
  assert.ok(await at(worker) > 20 || await at(process.pid) <= 20, 'the worker stays as quick as whoever has started it');
  await programs.start({ words: ['sh', '-c', `exec ${STAYS.plain}`] }, tmp, variables, () => {}, true);
  await until(async () => (await commands(computer)).includes(STAYS.plain));
  const measures = (await left(computer)).find(({ command }) => command === STAYS.plain) as Running;
  assert.ok(await at(measures.number) > 20 || await at(process.pid) <= 20, 'a job that measures time does not step back');
  for (const program of await left(computer)) await programs.end(program, 'force');
  await until(async () => !(await left(computer)).length);
});

onMac('gives back a disk that the job has left, wherever it is, and no other', async (computer) => {
  const { programs, tmp, variables } = computer;
  const theirs = await mkdtemp(join(tmpdir(), 'person-'));
  const makes = 'hdiutil create -quiet -size 1m -fs HFS+ -volname jobs';
  const opens = async (folder: string) => { await printed('/bin/sh', '-c', `cd "$1" && ${makes} a.dmg && hdiutil attach -nobrowse -mountpoint "$1/m" a.dmg`, 'sh', folder); };
  try {
    await opens(theirs);
    const words = ['sh', '-c', `${makes} "$TMPDIR/a.dmg" && hdiutil attach -nobrowse -mountpoint "$TMPDIR/m" "$TMPDIR/a.dmg" && echo x > "$TMPDIR/m/x" && cd "$TMPDIR/m" && (${STAYS.plain} >/dev/null 2>&1 &)`];
    const one = await programs.start({ words }, tmp, variables, () => {});
    assert.equal(await one.exit, 0);
    const places = async () => (await printed('/sbin/mount')).split('\n').filter((line) => line.includes(tmp) || line.includes(theirs)).length;
    assert.equal(await places(), 2);
    for (const program of await left(computer)) await programs.end(program, 'ask');
    assert.equal(await programs.release(), 'something');
    await computer.until(async () => await programs.release() === 'nothing');
    assert.equal(await places(), 1);
    assert.equal((await printed('/usr/bin/hdiutil', 'info')).includes(`${tmp}/a.dmg`), false);
  } finally {
    await printed('/usr/bin/hdiutil', 'detach', '-force', join(theirs, 'm'));
    await rm(theirs, { recursive: true });
  }
});

/** A script stands in for `launchctl` here and writes down what it is told, so no service is laid on this Mac. */
onMac('takes the services of the job from the system by their file, those of others never, and none that was there before', async ({ tmp }, t) => {
  const home = await mkdtemp(join(tmpdir(), 'jobs-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(home, 'runs', 'm4k2x8s1'), { recursive: true });
  const script = join(home, 'launchctl');
  await writeFile(script, '#!/bin/sh\ncd "${0%/*}"\ncase "$1 $2" in\n  "print user/"*/*) printf "x = {\\n\\tpath = %s\\n}\\n" "$(cat "file-${2##*/}")";;\n  "print user/"*) printf "x = {\\n\\tservices = {\\n"; for one in $(cat services); do printf "\\t\\t 0 - \\t%s\\n" "$one"; done; printf "\\t}\\n}\\n";;\n  "print "*) exit 113;;\n  "bootout "*) echo "$2" >> told; grep -vx "${2##*/}" services > left; mv left services;;\nesac\n', { mode: 0o755 });
  const lies = async (services: Readonly<Record<string, string>>) => { for (const [name, file] of Object.entries(services)) await writeFile(join(home, `file-${name}`), file); await writeFile(join(home, 'services'), `${Object.keys(services).join('\n')}\n`); };
  const before = { 'com.example.old': `${tmp}/old.plist`, 'com.example.theirs': '/Library/LaunchAgents/theirs.plist' };
  await lies(before);
  const programs = programsOnMac(home, realClock, script);
  // Here the worker is the test itself, so nobody else ends the program that it asks.
  t.after(async () => { for (const one of await childrenOf(process.pid, /macos\.py/)) process.kill(one); });
  await programs.begin(given(isMark, 'm4k2x8s1'), { copy: null, tmp });
  await lies({ ...before, 'com.apple.job': `${tmp}/job.plist`, 'com.example.new': '/Library/LaunchAgents/new.plist', 'com.example.sent': '(submitted by somebody.417)' });
  assert.equal(await programs.release(), 'something');
  assert.equal(await programs.release(), 'nothing');
  assert.equal(await readFile(join(home, 'told'), 'utf8'), `user/${process.getuid?.()}/com.apple.job\n`);
});
