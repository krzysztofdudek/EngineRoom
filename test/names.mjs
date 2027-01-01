// The program knows no computer, project or area by its name. Whoever runs the tests has such names in the settings of their own computer, and none of them may stand in the code.
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const parsed = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return {}; } };
const filesIn = (folder) => { try { return readdirSync(folder); } catch { return []; } };
const keysOf = (some) => typeof some === 'object' && some !== null && !Array.isArray(some) ? Object.keys(some) : [];

/** Of computers, projects and areas. Keys are never read. */
function namesHere(home) {
  const config = join(home, '.oma/engine-room/config');
  const [own, said, tuning] = ['computer.json', 'computers.json', 'tuning.json'].map((name) => parsed(join(config, name)));
  const computers = [...keysOf(said.computers), ...keysOf(tuning.computers), own.name, own.group?.name, own.group?.alone];
  const projects = [...filesIn(join(config, 'projects')).map((name) => basename(name, '.json')), ...keysOf(tuning.setAside), ...keysOf(said.all?.limits?.setAside)];
  const areas = [...filesIn(join(home, '.oma/areas')).filter((name) => name.endsWith('.json')).map((name) => parsed(join(home, '.oma/areas', name)).name), ...Object.values(said.computers ?? {}).flatMap((its) => Array.isArray(its?.only_for) ? its.only_for : [])];
  return [...new Set([...computers, ...projects, ...areas])].filter((name) => typeof name === 'string' && name.length > 1);
}
/** Where one of them stands as a text of the program. Which one it is stays on this computer, so only the place is said. */
export function namedIn(root, home = homedir()) {
  const quoted = namesHere(home).flatMap((name) => [`'${name}'`, `"${name}"`]);
  return globSync('src/**/*.ts', { cwd: root }).sort().flatMap((file) => readFileSync(join(root, file), 'utf8').split('\n').flatMap((line, at) => quoted.some((name) => line.includes(name)) ? [`${file}:${at + 1}`] : []));
}
