import { TODAY } from './lib/today.mjs';

const LIST = '.lawcheck/rules/lib/today.mjs';

export function check({ files: [file] }) {
  const most = TODAY[file.path];
  if (!most) return [{ message: `is new in today/; new code goes to src/, and the list of old files, ${LIST}, only gets shorter` }];
  const lines = file.text.replace(/\n$/, '').split('\n').length;
  return lines > most ? [{ message: `has ${lines} lines, and ${LIST} allows ${most}; what is added belongs into src/, which old code may use` }] : [];
}
