import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Machine, Now } from '../../../src/shared/ports/machine.ts';

export const QUIET: Now = { processors: 8, busy: 0, memory: 32e9, memory_free: 20e9, memory_held: 8e9, memory_short: false, memory_spent: false, disk_free: 200e9, load: 0.4, battery: false, hot: false, inside: null, untouched: null, gpu: false };
/** `now()` is asked each time, so a world can change it, and so is what lies in `programs`, each with its version, and what lies at a whole path. */
export const inventedMachine = (now: () => Partial<Now> | 'could not ask' = () => ({}), programs: ReadonlyMap<string, string> = new Map()): Machine => ({ async room() { const its = now(); if (its === 'could not ask') return its; const { memory, memory_free, disk_free } = { ...QUIET, ...its }; return { memory, memory_free, disk_free }; }, async program(name) { const has = programs.get(name) as Name | undefined; return { version: has === undefined ? null : name.startsWith('/') ? '0' as Name : has }; }, async now() { const its = now(); return its === 'could not ask' ? its : { ...QUIET, ...its }; } });
