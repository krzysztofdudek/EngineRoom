import { readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { sayInto } from '../../../careful/files.ts';
import { SESSIONS } from '../../../shared/domain/sessions.ts';
import type { Seen } from '../../domain/judge.ts';
import type { Heavy } from '../../ports/heavy.ts';

/** The kernel counts the time for whoever asks in hundredths of a second, on every computer. */
const TICK = 10;
/** A program that has ended, and whose parent has not asked how. */
const HAS_ENDED = /^[ZX]$/;
/** The kernel writes it behind the path of a file that an update has replaced meanwhile. */
const REPLACED = / \(deleted\)$/;

/** It can end at any moment, and some a program shows to nobody. */
function told<T>(ask: () => T): T | 'gone' | 'could not ask' {
  try { return ask(); } catch (error) { return ['EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'could not ask' : 'gone'; }
}
const read = (number: number, what: string) => told(() => readFileSync(`/proc/${number}/${what}`, 'latin1'));
/** Texts are bytes for the system, and any byte is a sign in Latin-1. */
const texts = (all: string) => Buffer.from(all, 'latin1').toString().split('\0').slice(0, -1);

type Shown = Pick<Seen, 'start' | 'words' | 'folder' | 'job' | 'sessions'>;
/** `before`: what was read of it at the last look. While its start and its words are the same, only its time is new. */
function seen(number: number, before?: Shown): Seen | null {
  const stat = read(number, 'stat');
  if (stat === 'gone' || stat === 'could not ask') return null;
  // The name of a program may hold spaces and brackets, so the fields count from the last one.
  const [state = '', ...fields] = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  if (HAS_ENDED.test(state)) return null;
  const at = (field: number) => Number(fields[field]);
  const now = { number, start: at(18), parent: at(0), apart: at(2) === number, own: (at(10) + at(11)) * TICK, gone: (at(12) + at(13)) * TICK };
  const words = read(number, 'cmdline');
  if (before?.start === now.start && words !== 'gone' && words !== 'could not ask' && before.words.join('\0') === texts(words).join('\0')) return { ...before, ...now };
  const [variables, folder] = [read(number, 'environ'), told(() => readlinkSync(`/proc/${number}/cwd`))];
  const isShown = ![words, variables, folder].some((one) => one === 'gone' || one === 'could not ask');
  const its = isShown ? texts(variables) : [];
  return {
    ...now, words: isShown ? texts(words) : [], folder: isShown ? folder : '',
    job: !isShown || its.some((one) => one.startsWith('LEASE_RUN=') && one !== 'LEASE_RUN='),
    sessions: SESSIONS.flatMap((name) => its.filter((one) => one.startsWith(`${name}=`)).map((one) => one.slice(name.length + 1))),
  };
}

export function heavyOnLinux(): Heavy {
  let before = new Map<number, Seen>();
  return {
    async look() {
      const account = process.getuid?.();
      const all = told(() => readdirSync('/proc'));
      if (typeof all === 'string') return 'could not ask';
      const now = all.map(Number).filter((number) => Number.isInteger(number) && told(() => statSync(`/proc/${number}`).uid) === account).map((number) => seen(number, before.get(number))).filter((one) => one !== null);
      before = new Map(now.map((one) => [one.number, one]));
      return now;
    },
    async files(those) {
      return those.map(({ number }) => { const file = told(() => readlinkSync(`/proc/${number}/exe`)); return file === 'gone' || file === 'could not ask' ? null : file.replace(REPLACED, ''); });
    },
    async holds(those) {
      return those.map(({ number }) => {
        const status = read(number, 'status');
        const kilobytes = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, 'm').exec(status)?.[1] ?? 0);
        return status === 'gone' || status === 'could not ask' ? null : (kilobytes('RssAnon') + kilobytes('RssShmem')) * 1024;
      });
    },
    async end(one, how) {
      const now = seen(one.number);
      if (!now || now.start !== one.start || JSON.stringify(now.words) !== JSON.stringify(one.words)) return;
      told(() => process.kill(one.number, how === 'ask' ? 'SIGTERM' : 'SIGKILL'));
    },
    says: (one, text) => sayInto(`/proc/${one.number}/fd/2`, text),
  };
}
