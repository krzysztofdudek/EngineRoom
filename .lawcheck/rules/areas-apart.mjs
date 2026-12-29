import { AREAS, BUILT_FROM, STARTS } from './lib/project.mjs';
import { child, isOwn, sourcesOf, textIn, walk } from './lib/tree.mjs';

const TABLE = '.lawcheck/rules/lib/project.mjs';
const areaOf = (path) => /^src\/([^/]+)\//.exec(path)?.[1];
const isDoor = (path) => /^src\/[^/]+\/offers\.ts$/.test(path);
const PROGRAMS = 'src/programs/';

/** A program is named to be started, by its plain name. `import.meta` in any other place could name one that nobody can read here. */
async function namesOf(file, who) {
  const { root } = await file.tree();
  const text = textIn(file);
  const all = [...walk(root)].map(({ node }) => node);
  const read = new Set();
  const starts = STARTS[who] ?? [];
  const out = [];
  for (const node of all) {
    if (node.type !== 'new_expression' || text(child(node, 'constructor')) !== 'URL') continue;
    const [name, from] = child(node, 'arguments')?.children.filter(({ named }) => named) ?? [];
    if (name?.type !== 'string' || text(from) !== 'import.meta.url') continue;
    read.add(child(from, 'object'));
    const path = new URL(text(name).slice(1, -1), `file:///${PROGRAMS}`).pathname.slice(1);
    if (path.startsWith(PROGRAMS) && !starts.some((one) => path === `${PROGRAMS}${one}.ts`)) out.push({ line: node.line, message: `names ${path}; the program ${who} starts ${starts.length ? `the ${starts.join(' and the ')} and no other` : 'none'} (STARTS, ${TABLE})` });
  }
  const hidden = all.filter((node) => node.type === 'meta_property' && text(node) === 'import.meta' && !read.has(node));
  return [...out, ...hidden.map(({ line }) => ({ line, message: "hides which file it names; write new URL('<name>.ts', import.meta.url) with the name in its place" }))];
}

export async function check({ files: [file] }) {
  const mine = areaOf(file.path);
  const program = /^src\/(apps|programs)\/([^/]+)\.ts$/.exec(file.path);
  if (!program && mine !== 'shared' && !AREAS[mine]) return [{ message: `"${mine}" is no area of the program; the areas stand in AREAS, ${TABLE}, and only the drawing board adds one` }];
  if (program && !BUILT_FROM[program[2]]) return [{ message: `"${program[2]}" is none of the programs ${Object.keys(BUILT_FROM).join(', ')}; they stand in BUILT_FROM, ${TABLE}` }];
  const [who, may] = program ? [program[2], BUILT_FROM[program[2]]] : [mine, AREAS[mine] ?? []];
  const { uses } = await file.uses();
  const isProgram = program?.[1] === 'programs';
  const imports = new Set(isProgram ? (await sourcesOf(file)).filter(({ name }) => isOwn(name ?? '')).map(({ line }) => line) : []);
  const taken = (uses ?? []).filter((use) => use.kind === 'file' && !(isProgram && use.file.startsWith(PROGRAMS) && !imports.has(use.line)));
  return [...isProgram ? await namesOf(file, who) : [], ...taken.flatMap(({ file: path, line }) => {
    const other = areaOf(path);
    if (program && ['apps', 'programs'].includes(other)) return path === `src/apps/${who}.ts` ? [] : [{ line, message: `the program ${who} takes ${path}; it is put together in src/apps/${who}.ts and nowhere else` }];
    if (!AREAS[other] || other === mine) return [];
    if (!may.includes(other)) return [{ line, message: `${who} may not use ${other} (it may use ${['shared', ...may].join(', ')}); let who knows both hand in what is needed` }];
    const isAdapter = isProgram && path.includes('/adapters/');
    return isDoor(path) || isAdapter ? [] : [{ line, message: `reaches into the area ${other}, ${path}; its offers.ts is the way in` }];
  })];
}
