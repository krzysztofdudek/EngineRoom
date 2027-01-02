// The examples of docs/design.md, letter by letter: what is typed, all that is shown, and the exit code.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FOUND, LONE, nameOf, onDay, PICTURE, SECOND, SEVERAL, types, wasOf, type Evening } from '../../sim/things/typing.ts';
import { isCommitNumber, isFileName, isWholePath } from '../../src/shared/domain/texts.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { begun, over, waits, WORDS } from '../driver/evening.ts';
import type { Screen } from '../../sim/ports/words/terminal.ts';
import { listed } from '../../src/telling/domain/settings.ts';
import { settingsForm } from '../../src/telling/forms/settings.ts';
import { HOLDS, STEERS } from '../driver/settings.ts';
import type { Reason } from '../../src/talk/offers.ts';

const example = (what: string, line: readonly string[], evening: Evening, shown: string, exit: number) => test(`design: ${what}`, async () => {
  const typed = await types(line, evening);
  assert.equal(typed.screen.shown, shown);
  assert.equal(typed.exit, exit);
});
const commit = (begins: string) => given(isCommitNumber, begins.padEnd(40, '0'));
const [ANVIL, HERON] = [nameOf('Anvil'), nameOf('Heron')];
const handedIn = (number: string) => `lease: job ${number} is handed in. If this command breaks off, type: lease wait ${number}\n`;
const GOES_ON = 'When it begins is not known. Go on with other work; this command ends with the result';
const FIRST = handedIn('412');
const RUNS = 'lease: job 412 runs, on commit 3f9c21d8 of main with 2 uncommitted files, as the folder was at 10:12 (tree 5e0b7c41d9a2)\n';
const GREEN = '\n> tidebook@2.3.0 test\n> node --test\n\n# tests 142\n# pass 142\n# fail 0\n';

const DOCS = { ...wasOf(PICTURE), commit: commit('b27e04f1'), changed: 0, at: onDay('10:31') };
example('part 2, a green job', WORDS, {
  says: [{ what: 'kept', number: '412' }, waits('412', { usual_seconds: 50 }), { what: 'given', number: nameOf('412'), on: ANVIL }, begun('412'), { prints: GREEN }, over('412')],
}, `${FIRST}${RUNS}${GREEN}lease: job 412 ran on Anvil\n`, 0);

const KILN = {
  mine: LONE, time: '16:20',
  found: { ...FOUND, project: nameOf('oduya/kiln-log'), settings: null, kind: { command: null, name: null } },
  picture: { ...PICTURE, packages: 'a5'.repeat(32) as never, commit: commit('c3d90e17'), changed: 1, at: onDay('16:20'), tree: commit('77a1f0c58be3') },
} as const;
const KILN_RUNS = { on: HERON, code: wasOf(KILN.picture) };
const NO_SETTINGS = 'lease: oduya/kiln-log has no settings, so it runs on a copy of your code, with the packages from your folder; only its output comes back, not the files it makes\n';
example('part 1, on a laptop alone', WORDS, { ...KILN, says: [waits('1', { lone: true }), begun('1', KILN_RUNS), { prints: '# fail 0\n' }, over('1', { on: HERON, elsewhere: false })] },
  `${NO_SETTINGS}${handedIn('1')}lease: job 1 runs, on commit c3d90e17 of main with 1 uncommitted file, as the folder was at 16:20 (tree 77a1f0c58be3)\n# fail 0\nlease: job 1 ran on this computer\n`, 0);
example('part 1, the second job there', WORDS, {
  ...KILN, says: [waits('2', { lone: true, after: nameOf('1'), reasons: [{ on: null, why: 'one-at-a-time' }] }), { rest: 90_000 }, begun('2', KILN_RUNS), over('2', { on: HERON, elsewhere: false })],
}, `${NO_SETTINGS}${handedIn('2')}lease: job 2 waits: this computer runs one job at a time now, and job 1 runs there. ${GOES_ON}\nlease: job 2 runs, on commit c3d90e17 of main with 1 uncommitted file, as the folder was at 16:20 (tree 77a1f0c58be3)\nlease: job 2 ran on this computer\n`, 0);

const FULL = [{ on: ANVIL, why: 'cores', free: 2, needs: 4, holds: [{ number: nameOf('415'), project: nameOf('brook/harbour'), cores: 6, runs_seconds: 780, usual_seconds: 1500 }], tuned: null }] as const;
const WAITS = waits('418', { system: 'linux', usual_seconds: 360, reasons: FULL });
const WAITS_FOR = `lease: job 418 waits for free cores: it needs 4, and Anvil has 2. ${GOES_ON}\n`;
const CUT = 'lease: this command was cut, the job was not: lease wait 418 gives its result, lease cancel 418 withdraws it\n';
const FILM = { on: HERON, why: 'busy-beside', free: 1, needs: 2, uses: 8, of: 10, spare: 1 } as const;
const LINUX = { on: ANVIL, why: 'system', has: 'linux' } as const;
const saysWhy = (number: string, ...reasons: Reason[]) => ({ says: [waits(number, { system: 'macos', reasons }), { rest: 61_000 }], then: [{ at: 60_500, does: (screen: Screen) => screen.cuts('SIGTERM') }] });
const whyOf = (number: string, why: string) => `${handedIn(number)}lease: job ${number} ${why} ${GOES_ON}\n${CUT.replaceAll('418', number)}`;
example('part 3, beside work outside the queue', WORDS, saysWhy('614', FILM, LINUX), whyOf('614', 'waits: other programs use 8 of the 10 cores of Heron.'), 143);
example('part 3, without enough free memory', WORDS, saysWhy('615', { on: HERON, why: 'short-memory', free_mb: 3_500, needs_mb: 5_800, kept_mb: null }, LINUX), whyOf('615', 'waits for memory: it needs 6 GB, and Heron has 3 to give.'), 143);
example('part 3, beside a program of the person', WORDS, saysWhy('616', { on: HERON, why: 'short-memory', free_mb: 3_500, needs_mb: 5_800, kept_mb: 27_648 }, LINUX), whyOf('616', "waits for memory: it needs 6 GB, and Heron has 3 to give. Some is kept for the person's own work there."), 143);
const forCard = (needs_mb: number, spare_mb: number, has_mb: number, guess: boolean): Reason => ({ on: HERON, why: 'short-memory', free_mb: 10_500, needs_mb, kept_mb: null, card: { spare_mb, has_mb: needs_mb + spare_mb > has_mb ? has_mb : null, guess } });
const cardWhy = (number: string, reason: Reason, says: string) => example(`part 3, job ${number} for the graphics card without the memory for it`, ['gpu', ...WORDS.slice(1)], { ...saysWhy(number, reason), says: [waits(number, { reasons: [reason] }), { rest: 61_000 }] },
  `${handedIn(number)}lease: job ${number} ${says}\nlease: this command was cut, the job was not: lease wait ${number} gives its result, lease cancel ${number} withdraws it\n`, 143);
cardWhy('617', forCard(12_288, 8_192, 49_152, true), `waits for memory: it needs 12 GB and 8 more that stay free, and Heron has 10 to give. ${GOES_ON}`);
cardWhy('618', forCard(53_248, 8_192, 49_152, false), 'can never begin on Heron: for the graphics card it needs 52 GB and 8 more that stay free, and Heron has 48 GB in all. Take a smaller model, and change the words of the command with it, because the queue knows by them what a job needs. Withdraw this one: lease cancel 618');
example('part 3, not now for the graphics card', ['gpu', '--now', ...WORDS.slice(1)], { says: [over('619', { how: 'not-now', on: null, exit: null, reasons: [forCard(53_248, 10_240, 65_536, false)] })] },
  'lease: no computer takes this job now, and --now does not wait: Heron has 10 GB of free memory, and this job for the graphics card needs 52 and 10 more that stay free. Job 619 is withdrawn\n', 75);
const braked: Reason = { on: HERON, why: 'short-memory', free_mb: 4_710, needs_mb: null, kept_mb: null, brake: { since: onDay('14:03'), minutes: 30 } };
example('part 14, held back by the brake for memory', WORDS, saysWhy('620', braked, LINUX), whyOf('620', 'waits for memory: Heron has 4 GB left, and no new job begins there until more is free, for half an hour at most.'), 143);
example('part 14, not now for the brake for memory', ['cpu', '--now', ...WORDS.slice(1)], { says: [over('621', { how: 'not-now', on: null, exit: null, reasons: [braked] })] },
  'lease: no computer takes this job now, and --now does not wait: Heron has 4 GB of free memory, and the brake for memory has let no new job start there since 14:03. Job 621 is withdrawn\n', 75);
example('part 3, on fewer cores than usual', WORDS, { says: [begun('614', { fewer: { cores: 1, usual_cores: 3, minutes: 90, usual_minutes: 30 } }), over('614')] },
  `${RUNS.replace('412', '614')}lease: job 614 runs on Anvil on 1 of its 3 cores, because the others are in use\nlease: job 614 ran on Anvil\n`, 0);
example('part 3, a job that waits, and its command is cut', WORDS, { says: [WAITS], then: [{ at: 420_000, does: (screen) => screen.cuts('SIGTERM') }] },
  `${handedIn('418')}${WAITS_FOR}${CUT}`, 143);
example('part 3, asked once', ['wait', '418', '--max', '1m'], { says: [WAITS] },
  'lease: job 418 waits for free cores: it needs 4, and Anvil has 2. Wait on with: lease wait 418\n', 75);
example('part 3, waited for, with files', ['wait', '418'], {
  says: [begun('418', { code: DOCS }), { prints: '24 passed (5m 48s)\n' }, over('418', { files: { count: 2, folder: given(isWholePath, '/Users/alice/.oma/engine-room/cache/results/418') } })],
}, 'lease: job 418 runs, on commit b27e04f1 of main with nothing uncommitted, as the folder was at 10:31 (tree 5e0b7c41d9a2)\n24 passed (5m 48s)\nlease: the files it brought back are in /Users/alice/.oma/engine-room/cache/results/418\nlease: job 418 ran on Anvil\n', 0);
example('part 3, too many files', WORDS, { says: [begun('412'), over('412', { files: { left: 'too-large' } })] },
  `${RUNS}lease: the results of job 412 are over 500 MB and will not come back. Name fewer files under "bring" in lease.json\nlease: job 412 ran on Anvil\n`, 0);
example('part 3, not now', ['cpu', '--now', ...WORDS.slice(1)], { says: [over('419', { how: 'not-now', on: null, exit: null })] }, 'lease: no computer takes this job now, and --now does not wait: job 419 is withdrawn\n', 75);

const SAME = { what: 'same', of: nameOf('412'), title: nameOf('Tides page'), on: ANVIL, at: onDay('10:12'), exit: 0 } as const;
example('part 4, from memory', WORDS, { says: [{ ...SAME, how: 'from-memory', number: nameOf('421') }, { prints: GREEN }, over('421', { result_of: nameOf('412') })] },
  `lease: a result from the queue's memory, not a new run: the same command on exactly this code ended green at 10:12 on Anvil, as job 412 of "Tides page". For a new run: lease --again\n${GREEN}lease: job 421 took the result of job 412\n`, 0);
example('part 4, a red one is not given again', WORDS, { says: [{ ...SAME, how: 'was-red', number: nameOf('431'), of: nameOf('429'), at: onDay('11:16'), exit: 1 }, over('431')] },
  'lease: the same command on the same code ended red at 11:16 on Anvil (job 429 of "Tides page", exit 1); a red result is not taken from memory\nlease: job 431 ran on Anvil\n', 0);
example('part 4, two at the same time', WORDS, { says: [{ ...SAME, how: 'shares', number: nameOf('479'), of: nameOf('478'), on: HERON, at: null, exit: null }, over('479', { result_of: nameOf('478') })] },
  'lease: the same command on the same code already runs as job 478 of "Tides page" from Heron; both get its result (lease --again asks for a run of its own)\nlease: job 479 took the result of job 478\n', 0);
example('part 4, the code has changed since', WORDS, { says: [{ what: 'older-runs', number: nameOf('426'), of: nameOf('424') }, over('426')] },
  'lease: job 424, the same command on older code, still runs; lease cancel 424 ends it\nlease: job 426 ran on Anvil\n', 0);
example('part 4, cancelled', ['cancel', '424'], {}, 'job 424 is being ended; its place is free once its programs are gone\n', 0);
example('part 4, the command of a job that was cancelled', WORDS, { says: [over('424', { how: 'withdrawn', exit: null })] }, 'lease: ended by lease cancel\n', 76);
example('part 4, an older one gives up its place', WORDS, { says: [over('424', { how: 'replaced', exit: null, by: nameOf('426') })] },
  "lease: the same command was handed in again from this folder and takes this one's place as job 426\n", 76);

example('part 5, a test failed elsewhere', WORDS, { says: [{ prints: '# fail 1\n' }, over('429', { exit: 1 })] },
  '# fail 1\nlease: this red result comes from Anvil, another computer: other system, other speed, other programs. Before you mend anything, repeat what failed in your own folder: lease --here ...\nlease: job 429 failed (exit 1) on Anvil\n', 1);
example('part 5, a job that was held still', WORDS, { says: [{ prints: '# fail 1\n' }, over('429', { exit: 1, still_seconds: 52.3 })] },
  '# fail 1\nlease: this job stood still for 52 s, because something on Anvil stopped it for a while. A test that timed out may be red for that reason alone\nlease: this red result comes from Anvil, another computer: other system, other speed, other programs. Before you mend anything, repeat what failed in your own folder: lease --here ...\nlease: job 429 failed (exit 1) on Anvil\n', 1);
example('part 5, it ran too long', WORDS, { says: [{ prints: 'table 2 of 38\n' }, over('433', { how: 'too-long', exit: null, minutes: 30 })] },
  'table 2 of 38\nlease: the job ran longer than 30 minutes and was ended. If it is healthy and only needs more, hand it in with lease --minutes <more>\nlease: job 433 was ended on Anvil\n', 124);
example('part 5, it hangs', WORDS, {
  says: [{ prints: 'waiting for the server on port 8080\n' }, { prints: 'npm test -- test/live.test.js\nnode --test test/live.test.js\n', from: 'programs' }, over('440', { how: 'hung', exit: null, quiet_minutes: 5 })],
}, `waiting for the server on port 8080
still running: npm test -- test/live.test.js
still running: node --test test/live.test.js
lease: the command hung: for 5 minutes it did no work (under 2 % of one core) and printed nothing, so it was ended. What it still ran stands above. If this command only waits for something, its project's settings can allow longer ("quietMinutes")
lease: job 440 was ended on Anvil
`, 124);
example('part 5, a disk is almost full', WORDS, { says: [over('617', { how: 'full-disk', exit: null })] },
  'lease: the job was ended, because the disk of Anvil is almost full and has no room for more of its output. Make room there, or let the command print less\nlease: job 617 was ended on Anvil\n', 124);
example('part 5, hardly any memory and disk are left', WORDS, { says: [over('618', { how: 'full-disk', exit: 143, last_resort: { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 53_700 } })] },
  'lease: the job was ended as a last resort, because Anvil had only 2 GB of memory and 11 GB of its disk left. It held 52 GB of memory. Type it again when more is free there, or make it smaller\nlease: job 618 was ended on Anvil\n', 124);
example('part 5, a program is missing there', ['cpu', '--system', 'any', '--', 'npm', 'run', 'docs'], {
  found: { ...FOUND, kind: { command: null, name: null } },
  says: [
    waits('443'), begun('443', { code: DOCS }), { prints: 'tools/docs.sh: 3: pandoc: not found\n', from: 'err' },
    { what: 'back', number: nameOf('443'), on: ANVIL, why: 'lacks', program: nameOf('pandoc'), least: null, has: null, there_is: HERON },
    begun('443', { on: HERON, run: SECOND, again: true }), { prints: '\n12 pages\n', run: SECOND }, over('443', { on: HERON, elsewhere: false }),
  ],
}, `lease: the settings of brook/tidebook name no such command, so it runs on a copy of your code, prepared as the project's other commands are; only its output comes back, not the files it makes
${handedIn('443')}lease: job 443 runs, on commit b27e04f1 of main with nothing uncommitted, as the folder was at 10:31 (tree 5e0b7c41d9a2)
tools/docs.sh: 3: pandoc: not found
lease: job 443 stopped because pandoc is missing on Anvil, and Heron has it. It runs again by itself. To go there at once: "programs": ["pandoc"] in lease.json
lease: job 443 runs again from the beginning; what stands above is from the run that was lost

12 pages
lease: job 443 ran on Heron
`, 0);
example('part 5, no computer has it', WORDS, { says: [over('444', { exit: 127, missing: nameOf('eslnt') })] },
  'lease: eslnt was not found on any computer that this job may use: a typing mistake, a package that is not installed in the project, or a program to install\nlease: job 444 failed (exit 127) on Anvil\n', 127);
example('part 5, a laptop alone does not have it', WORDS, { mine: LONE, says: [over('4', { exit: 127, missing: nameOf('eslnt'), on: HERON, elsewhere: false })] },
  'lease: eslnt was not found: a typing mistake, a package that is not installed in the project, or a program to install\nlease: job 4 failed (exit 127) on this computer\n', 127);

example('part 7, no system was said', WORDS, { found: { refused: 'no-system' } },
  "lease: say what this command needs: lease cpu --system any|linux|macos -- ... (any: it runs the same everywhere; linux or macos: it needs that system). Its project's settings do not name it. Nothing ran\n", 2);
example('part 7, wrong settings', WORDS, {
  found: { refused: 'settings-wrong', file: given(isWholePath, '/Users/alice/tidebook/lease.json'), wrong: [
    { why: 'no-such-field', field: nameOf('tools'), job: 2, command: nameOf('npm run e2e *') }, { why: 'wrong-value', field: nameOf('minutes'), job: 3, command: nameOf('npm run build:mac'), wants: 'minutes' },
  ] },
}, `lease: /Users/alice/tidebook/lease.json is wrong:
  job 2 (npm run e2e *): there is no field "tools"; lease project format lists them
  job 3 (npm run build:mac): "minutes" is a whole number of minutes, at most 600
Mend it there and type the command again. Nothing ran
`, 2);

example('part 9, nobody can run it now', WORDS, {
  says: [waits('486', { system: 'macos', reasons: [{ on: HERON, why: 'out', since: onDay('09:12') }, { on: ANVIL, why: 'system', has: 'linux' }] })], then: [{ at: 10, does: (screen) => screen.cuts('SIGINT') }],
}, `${handedIn('486')}lease: job 486 waits for Heron, which is out of the queue since 09:12. It begins by itself when Heron is back. No longer needed: lease cancel 486
${CUT.replaceAll('418', '486')}`, 130);
example('part 10, a computer vanishes', WORDS, {
  says: [begun('412', { on: HERON }), { prints: '# tests 1' }, { what: 'back', number: nameOf('412'), on: HERON, why: 'silent' }, { rest: 3_000 }, begun('412', { run: SECOND, again: true }), { prints: '# tests 139\n', run: SECOND }, over('412')],
}, `${RUNS}# tests 1
lease: job 412 stopped because Heron went silent (asleep, off or without network). It runs again by itself
lease: job 412 runs again from the beginning; what stands above is from the run that was lost
# tests 139
lease: job 412 ran on Anvil
`, 0);

const QUEUE = { what: 'queue', number: nameOf('462'), answers: false, why: 'cannot-here', system: 'linux', runs_on: null, trouble: null } as const;
const [KEEPS, AGAIN] = ['lease: the queue does not answer (no answer). Heron runs macOS, and the job needs Linux. Job 462 keeps its place, and this command keeps asking\n', 'lease: the queue answers again\n'];
example('part 11, a job that waits while the queue is silent', ['wait', '462'], { says: [QUEUE, { rest: 1_000_000 }, { ...QUEUE, answers: true, why: null }, { rest: 3_000_000 }, { prints: '24 passed (5m 50s)\n' }, over('462')] },
  `${KEEPS}${AGAIN}24 passed (5m 50s)\nlease: job 462 ran on Anvil\n`, 0);
example('part 11, an hour of silence', ['wait', '462'], { says: [QUEUE, { rest: 3_599_999 }, QUEUE] }, `${KEEPS}lease: the queue has not answered for an hour. Job 462 keeps its place. Go on with: lease wait 462\n`, 75);
example('part 11, computers that share a processor', WORDS, { says: [{ ...QUEUE, why: 'group', runs_on: HERON }], then: [{ at: 9, does: (screen) => screen.cuts('SIGHUP') }] },
  `lease: the queue does not answer (no answer for 30 s), and Heron runs the jobs of this processor meanwhile. This command keeps asking\n${CUT.replaceAll('418', '462')}`, 129);
example('part 11, a new job', WORDS, {
  says: [{ ...QUEUE, number: null, why: 'here', system: null }, { what: 'given', number: nameOf('Heron-1'), on: HERON }, begun('Heron-1', { on: HERON, code: { ...wasOf(PICTURE), commit: commit('8a64f0d2'), changed: 0, at: onDay('13:05'), tree: commit('1f7be2093ac5') } }), over('Heron-1', { on: HERON, elsewhere: false })],
}, "lease: job Heron-1 is handed in. If this command breaks off, type: lease wait Heron-1\nlease: the queue does not answer (no answer for 30 s): job Heron-1 runs here, in this computer's own line, on commit 8a64f0d2 of main with nothing uncommitted, as the folder was at 13:05 (tree 1f7be2093ac5)\nlease: job Heron-1 ran on Heron\n", 0);

example('part 17, what acts outside', ['cpu', '--', 'git', 'push'], { found: { refused: 'acts-outside', words: nameOf('git push') } },
  'lease: "git push" acts on the outside, and that never goes through the queue: run it without lease. Nothing ran\n', 2);
example('part 17, a container of the person', WORDS, { found: { refused: 'command-in-a-container' } },
  'lease: this command cannot go to another computer: the container it works in stands only on this computer. Hand it in with --here: it then waits for this computer alone, so what repeats belongs into a command of the project, which runs anywhere. Nothing ran\n', 2);
example('part 17, nowhere to run', WORDS, { says: [over('450', { how: 'did-not-run', on: null, exit: null, why: 'nowhere', reasons: [{ on: HERON, why: 'lacks', program: nameOf('swift'), least: nameOf('7'), has: nameOf('6.2') }] })] },
  'lease: job 450 can never run: it needs swift 7 or newer, and no computer has it. Withdrawn\n', 76);
for (const [stays, says] of [
  ['card-keeps-it', ", because a card on the queue's computer keeps it"],
  ['nothing-to-compare', ", because a card on the queue's computer keeps a repository that does not lie there, so nobody can compare the two"],
  ['card-unread', `, because what a card on the queue's computer has under "stays" cannot be read, so nobody can tell whether it keeps this code`],
  ['nobody-can-judge', `, because it holds files from no repository, and a card on the queue's computer has no "words" by which to tell whose they are`],
  ['stays-home', ''], [null, ''],
] as const) example(`part 12, the queue refuses the code, ${stays}`, WORDS, { says: [over('451', { how: 'did-not-run', on: null, exit: null, why: 'stays-home', stays, reasons: [{ on: HERON, why: 'system', has: 'macos' }] })] },
  `lease: the queue gives the code of job 451 to no other computer${says}. So only the computer where it was typed may run it, and Heron runs macOS, and the job needs Linux. The command did not run. To run it in your own folder all the same: lease --here cpu -- <command>\n`, 76);
const REFUSED_451 = `${handedIn('451')}lease: the queue gives the code of job 451 to no other computer, because a card on the queue's computer keeps it. So only the computer where it was typed may run it, and the job waits for that one
`;
for (const [no_worker, says] of [
  [undefined, 'the computer has lost it twice, and no other computer can run it. Withdrawn'],
  ['silent', 'the program that waited in your folder for its place did not answer. The command did not run. Hand it in again'],
  ['gone', 'the program that waited in your folder for its place is gone. It was ended from outside, or the computer was started anew. The command did not run. Hand it in again'],
] as const) example(`part 17, lost twice, ${no_worker ? `and it is known why: ${no_worker}` : 'and nobody knows why'}`, WORDS, { says: [over('451', { how: 'did-not-run', on: null, exit: null, why: 'lost-twice', ...no_worker && { no_worker } })] },
  `lease: job 451 can never run: ${says}\n`, 76);
example('part 12, a job whose code was refused says so while it waits, and once', WORDS, {
  says: [waits('451', { stays: 'card-keeps-it' }), { rest: 1_000 }, waits('451', { stays: 'card-keeps-it', place: 2 }), begun('451', { on: HERON }), over('451', { on: HERON, elsewhere: false })],
}, `${REFUSED_451}${RUNS.replaceAll('412', '451')}lease: job 451 ran on Heron\n`, 0);
example('part 12, the code is refused while the job waits already', WORDS, {
  says: [waits('451'), { rest: 1_000 }, waits('451', { stays: 'card-keeps-it' }), over('451', { on: HERON, elsewhere: false })],
}, `${REFUSED_451}lease: job 451 ran on Heron\n`, 0);
for (const stays of ['looks-like-password', null] as const) example(`part 12, the queue finds a password, ${stays}`, WORDS, { says: [over('451', { how: 'did-not-run', on: null, exit: null, why: 'looks-like-password', stays })] },
  `lease: the queue gives the code of job 451 to no other computer, because a file in it looks like a password. So only the computer where it was typed may run it. The command did not run. If it is none, the project's lead names the file under "notSecret" in its settings\n`, 76);
example('part 17, not believed', WORDS, { says: [over('451', { how: 'did-not-run', exit: null, why: 'not-believed' })] },
  'lease: what came back from the run on Anvil cannot be believed, so job 451 ends without a result\n', 76);
example('part 17, it worked in the folder of the person', WORDS, { says: [over('452', { how: 'did-not-run', exit: null, why: 'own-folder' })] },
  'lease: the run was ended from outside, without a result. It worked in your own folder, so it does not start again by itself: look what it changed, then hand it in again\n', 76);
example('part 2, a file that came along', WORDS, { says: [begun('412', { code: { ...wasOf(PICTURE), along: [{ name: given(isFileName, '0/probe.sh'), number: commit('0c1d22e8') }] } }), over('412')] },
  `${RUNS.replace('d9a2)', 'd9a2, and probe.sh 0c1d22e8)')}lease: job 412 ran on Anvil\n`, 0);
example('part 9, a computer goes out of the queue for good', ['leave'], { mine: { ...SEVERAL, name: ANVIL } }, 'Anvil is in no queue any more, and has a line of its own\n', 0);
example('part 9, one that will never answer again', ['leave', 'Anvil'], { mine: { ...SEVERAL, name: nameOf('Kettle') } }, 'Anvil is no longer in the queue, and its key opens nothing any more\n', 0);

example('part 15, what can be set', ['settings'], { time: '14:10', settings: [{ form: new TextEncoder().encode(JSON.stringify(settingsForm(listed(STEERS, HOLDS), onDay('14:10')))) }] }, `Rented computers
  Rent computers: on (rent.on)
  Rented computers at once: 3, 3 used (rent.most)
  Money for rented computers in a day: $6.00, $4.65 used (rent.day)
  Money for rented computers in a month: $40.00, $21.40 used (rent.month)
  Keep an empty rented computer: off (rent.stays)
Anvil
  Takes new jobs: on (in_queue)
  Share of cores while you work there: 70 % (gives.shared), cannot be changed here
  Nobody is there after: 10 min (person)
Own work
  May use rented computers: on (rented), cannot be changed here
Change one with: lease set <id> <value>, and --of "<name>" for one of a computer
`, 0);
