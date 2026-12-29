// Remembers of each file of tests that it was green, and with what: every module that it leads to and everything that those have read of
// this project. While all of that stands there byte for byte as it did, the file would be green again and is left out.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL, HISTORY } from './reads.mjs';

/** So many states of a file are remembered, or whoever goes back and forth between two branches would run all of it each time. */
const STATES = 6;
/** What runs and judges the tests. */
const JUDGES = ['test/warm', 'test/run.mjs', 'test/real.mjs', 'test/measure.mjs', 'package.json'];
/** What no test sees. */
const NOT = new Set(['.git', 'node_modules', '.DS_Store']);
const sum = (what) => createHash('sha256').update(what).digest('hex').slice(0, 24);

/** `kind`: which of the runs. What is green in one says nothing about another. */
export function greens(root, kind) {
  const place = join(root, 'node_modules/.green', kind);
  const sums = new Map();
  const readOnce = (path) => {
    const at = join(root, path);
    try {
      if (!statSync(at).isDirectory()) return sum(readFileSync(at));
      return sum(readdirSync(at).filter((name) => !NOT.has(name)).sort().map((name) => `${name} ${sumOf(path === ALL ? name : `${path}/${name}`)}`).join('\n'));
    } catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; return 'nothing'; }
  };
  const sumOf = (path) => { if (!sums.has(path)) sums.set(path, readOnce(path)); return sums.get(path); };
  const state = (reached) => sum([process.version, process.platform, process.arch, process.getuid?.(), ...JUDGES.map(sumOf), ...reached.map((path) => `${path} ${sumOf(path)}`)].join('\n'));
  const at = (file) => join(place, `${file.replaceAll('/', '+')}.json`);
  const kept = (file) => { try { return JSON.parse(readFileSync(at(file), 'utf8')); } catch { return []; } };
  return {
    /** What its tests said when it was green as it stands now, or nothing. */
    told: (file) => kept(file).find((one) => !one.reached.includes(HISTORY) && one.state === state(one.reached))?.told,
    keep(file, reached, told) {
      const one = { state: state(reached), reached, told };
      mkdirSync(place, { recursive: true });
      const part = `${at(file)}.${process.pid}`;
      writeFileSync(part, JSON.stringify([one, ...kept(file).filter(({ state: other }) => other !== one.state)].slice(0, STATES)));
      renameSync(part, at(file));
    },
  };
}
/** All that a file of tests leads to, out of what the processes have noted. */
export function reachedBy(ended) {
  const [imports, reads] = [new Map(), new Map()];
  for (const one of ended) for (const [into, all] of [[imports, one.imports], [reads, one.reads]]) for (const [by, its] of Object.entries(all ?? {})) for (const path of its) (into.get(by) ?? into.set(by, new Set()).get(by)).add(path);
  return (file) => {
    const modules = new Set([file]);
    for (const one of modules) for (const next of imports.get(one) ?? []) modules.add(next);
    return [...new Set([...modules, ...[...modules, ALL].flatMap((one) => [...reads.get(one) ?? []])])].sort();
  };
}
/** Whether a change of this path would bring somebody back who has reached all this. */
export const isReached = (reached, path) => reached.includes(ALL) || path.split('/').some((_, nth, all) => reached.includes(all.slice(0, nth + 1).join('/')));
