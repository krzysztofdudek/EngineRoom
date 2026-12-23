import { AREAS, BUILT_FROM } from './lib/project.mjs';

const TABLE = '.lawcheck/rules/lib/project.mjs';
const areaOf = (path) => /^src\/([^/]+)\//.exec(path)?.[1];
const isDoor = (path) => /^src\/[^/]+\/offers\.ts$/.test(path);

export async function check({ files: [file] }) {
  const mine = areaOf(file.path);
  const program = /^src\/(apps|programs)\/([^/]+)\.ts$/.exec(file.path);
  if (!program && mine !== 'shared' && !AREAS[mine]) return [{ message: `"${mine}" is no area of the program; the areas stand in AREAS, ${TABLE}, and only the drawing board adds one` }];
  if (program && !BUILT_FROM[program[2]]) return [{ message: `"${program[2]}" is none of the programs ${Object.keys(BUILT_FROM).join(', ')}; they stand in BUILT_FROM, ${TABLE}` }];
  const [who, may] = program ? [program[2], BUILT_FROM[program[2]]] : [mine, AREAS[mine] ?? []];
  const { uses } = await file.uses();
  return (uses ?? []).filter((use) => use.kind === 'file').flatMap(({ file: path, line }) => {
    const other = areaOf(path);
    if (program && ['apps', 'programs'].includes(other)) return path === `src/apps/${who}.ts` ? [] : [{ line, message: `the program ${who} takes ${path}; it is put together in src/apps/${who}.ts and nowhere else` }];
    if (!AREAS[other] || other === mine) return [];
    if (!may.includes(other)) return [{ line, message: `${who} may not use ${other} (it may use ${['shared', ...may].join(', ')}); let who knows both hand in what is needed` }];
    const isAdapter = program?.[1] === 'programs' && path.includes('/adapters/');
    return isDoor(path) || isAdapter ? [] : [{ line, message: `reaches into the area ${other}, ${path}; its offers.ts is the way in` }];
  });
}
