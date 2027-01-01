// Starts a program in a session of its own and goes at once, so that it is nobody's child.
//   <program> <its words> ... <names of its variables, with = between them>
// The words end with the names and not with the door of the worker, so that nobody takes this program for the worker.
// A Mac adds variables of its own to a program, so only the named ones go on.
import { startApart } from '../../../careful/programs.ts';

const [[program = '', ...words], names = ''] = [process.argv.slice(2, -1), process.argv.at(-1)];
const variables = Object.fromEntries(names.split('=').flatMap((name) => { const value = process.env[name]; return value === undefined ? [] : [[name, value]]; }));
if (!await startApart(program, words, variables, '.')) process.exitCode = 1;
