import { PURE_PACKAGES, TEST_PACKAGES } from './lib/allowed.mjs';
import { NOTHING_REAL, TERMINAL, TYPES } from './lib/project.mjs';
import { isOwn, outsideNamesOf, sourcesOf } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  const isTest = file.type === TYPES.test;
  if (file.path === TERMINAL || (isTest && !file.path.startsWith(NOTHING_REAL))) return [];
  const [packages, instead] = isTest ? [TEST_PACKAGES, 'a test of the real thing belongs in test/contracts or test/whole'] : [PURE_PACKAGES, "put it behind a port, and import it in the port's adapter"];
  const imports = (await sourcesOf(file)).filter(({ name }) => name === null || (!isOwn(name) && !packages.includes(name)));
  return [
    ...imports.map(({ line, name }) => ({ line, message: name === null ? 'imports a module by a computed name; name it, so the law can see where it leads' : `imports ${name}; ${instead}` })),
    ...(await outsideNamesOf(file)).filter(({ name }) => !isTest || name !== 'console').map(({ line, name }) => ({ line, message: `reaches ${name}; ${isTest ? instead : 'take what you need from a port or an argument'}` })),
  ];
}
