// Each of these ways leads round a fence that looks whole. A list that loses one, or a test that no longer opens it, is
// green on the day the way is open again.
import { WAYS } from './lib/project.mjs';

export const check = ({ files: [file] }) => WAYS.files.includes(file.path)
  ? WAYS.names.filter((name) => !file.text.includes(`'${name}'`)).map((name) => ({ message: `does not name the way '${name}'; it stays in ${WAYS.files.join(' and in ')}, where it is opened on purpose` }))
  : [];
