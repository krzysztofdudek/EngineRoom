import { access, constants, readdir, readFile, statfs } from 'node:fs/promises';
import { cpus } from 'node:os';
import { start } from '../../../careful/programs.ts';
import { heldIn, workedIn } from '../../domain/group.ts';
import { seatedIn, seatOf, untouchedBy } from '../../domain/presence.ts';
import type { Clock } from '../../ports/clock.ts';
import type { Machine } from '../../ports/machine.ts';
import { programsFor } from './programs.ts';

/** What the system calls a tick lasts so many milliseconds on every Linux that programs see. */
const TICK = 10;
/** With less than this part of its memory free a computer is short of it. */
const SHORT = 0.1;
/** The group of everything here. Beside other systems under one kernel `/proc` tells of all of them together, and this of its own alone. */
const GROUP = '/sys/fs/cgroup';
const POWER = '/sys/class/power_supply';

/** What this computer does not have is `null`. A plug that was pulled at this moment says so with ENODEV. */
async function unlessMissing<T>(look: () => Promise<T>): Promise<T | null> {
  try { return await look(); } catch (error) { if (['ENOENT', 'ENODEV'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error; }
}
const said = (path: string): Promise<string | null> => unlessMissing(() => readFile(path, 'utf8'));
function memoryIn(text: string) {
  const kilobytes = (name: string) => Number(new RegExp(`^${name}: +(\\d+)`, 'm').exec(text)?.[1]);
  return { all: kilobytes('MemTotal') * 1024, free: kilobytes('MemAvailable') * 1024 };
}
async function freeAt(folder: string): Promise<number | null> { const disk = await unlessMissing(() => statfs(folder)); return disk && disk.bavail * disk.bsize; }
async function onBattery(): Promise<boolean> {
  const all = await unlessMissing(() => readdir(POWER)) ?? [];
  const those = await Promise.all(all.map(async (one) => ({ type: (await said(`${POWER}/${one}/type`))?.trim(), online: (await said(`${POWER}/${one}/online`))?.trim() })));
  const plugs = those.filter(({ type }) => type === 'Mains' || type === 'USB');
  return those.some(({ type }) => type === 'Battery') && plugs.length > 0 && plugs.every(({ online }) => online === '0');
}

/** With these a program can calculate: the cards of NVIDIA, and the one door to all of AMD. One that only draws, as in most small computers and virtual ones, is none for jobs. */
const CARD = /^(nvidia\d+|kfd)$/;
/** What the system says when this account may not use a card, or the card went away at this moment. Anything else says nothing about it. */
const NOT_ITS: readonly unknown[] = ['EACCES', 'EPERM', 'ENOENT'];
/** Whether this account may use one of them, as each job here does. */
export async function hasCard(devices = '/dev'): Promise<boolean | 'could not ask'> {
  const mayUse = async (one: string) => { try { await access(`${devices}/${one}`, constants.R_OK | constants.W_OK); return true; } catch (error) { return NOT_ITS.includes((error as NodeJS.ErrnoException).code) ? false : 'could not ask'; } };
  try {
    const all = await Promise.all((await readdir(devices)).filter((one) => CARD.test(one)).map(mayUse));
    return all.includes(true) || (all.includes('could not ask') ? 'could not ask' : false);
  } catch { /* A system out of breath lists nothing now and then, and that is no word about its card. */ return 'could not ask'; }
}

/** So long the system may take to say whether a session is idle. */
const ANSWERS = 2_000;
/**
 * So long nobody has been there. Where no session has a screen, nobody can be. Its own programs say when a session is idle, and they are
 * started only where there is one. Without the folder of its sessions a system says nothing about people.
 */
export async function untouchedOn(now: () => number, sessions = '/run/systemd/sessions', asks = '/usr/bin/loginctl'): Promise<number | null | 'could not ask'> {
  try {
    const names = (await readdir(sessions)).filter((one) => !one.endsWith('.ref'));
    const files = await Promise.all(names.map(async (name) => ({ name, text: await said(`${sessions}/${name}`) ?? '' })));
    const seated = await Promise.all(seatedIn(files).map((one) => start(asks, ['show-session', one, '-p', 'IdleHint', '-p', 'IdleSinceHint', '-p', 'LockedHint'], ANSWERS)));
    return untouchedBy(seated.map(({ out }) => seatOf(out, now())));
  } catch { /* Whoever cannot look has seen nobody and nothing. */ return 'could not ask'; }
}

/** `folder`: where the jobs lie. `own`: the variables with which a job looks for its programs. `sessions`: where the system keeps a file for each of them. */
export const machineOn = (folder: string, own: { readonly PATH: string; readonly HOME: string }, { now }: Pick<Clock, 'now'>, sessions?: string): Machine => ({
  program: programsFor(own),
  async room() {
    try {
      const { all, free } = memoryIn(await readFile('/proc/meminfo', 'utf8'));
      return Number.isFinite(all) && Number.isFinite(free) ? { memory: all, memory_free: free, disk_free: await freeAt(folder) } : 'could not ask';
    } catch { /* A system out of breath may open no file, and that is no word about its memory. */ return 'could not ask'; }
  },
  async now() {
    const [stat, memory, worked, limit, current, holds, queued] = await Promise.all(['/proc/stat', '/proc/meminfo', `${GROUP}/cpu.stat`, `${GROUP}/cpu.max`, `${GROUP}/memory.current`, `${GROUP}/memory.stat`, '/proc/loadavg'].map(said));
    const { all, free } = memoryIn(memory ?? '');
    const [user, nice, system, , , irq, softirq] = (/^cpu +([\d ]+)$/m.exec(stat ?? '')?.[1] ?? '').split(' ').map(Number);
    const own = workedIn(worked ?? '');
    const busy = Number.isFinite(own) ? own : [user, nice, system, irq, softirq].reduce<number>((sum, ticks) => sum + (ticks ?? NaN), 0) * TICK;
    if (![all, free, busy].every(Number.isFinite)) return 'could not ask';
    // All that work here, as `busy` counts them, and not those that this program alone may use.
    const [most, each] = (limit ?? '').split(' ').map(Number);
    const processors = Math.max(1, most && each ? Math.min(cpus().length, Math.ceil(most / each)) : cpus().length);
    // One that may use only some of the processors would count programs that run on the others.
    const load = processors < cpus().length ? NaN : Number(queued?.split(' ')[0] ?? NaN);
    const [disk_free, untouched] = [await freeAt(folder), await untouchedOn(now, sessions)];
    return { processors, busy, memory: all, memory_free: free, memory_held: current && holds ? heldIn(current, holds) : all - free, memory_short: free < all * SHORT, memory_spent: false, disk_free, load: Number.isFinite(load) ? load : null, battery: await onBattery(), hot: false, inside: null, untouched: untouched === 'could not ask' ? null : untouched, gpu: await hasCard() };
  },
});
