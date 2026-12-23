// A call is a file with the most bytes that one message of it may have. Without that number whoever sends decides how much is read.
import { CALLS } from './lib/project.mjs';

export function check({ files: [file] }) {
  const name = /([^/]+)\.ts$/.exec(file.path)?.[1];
  if (!Object.hasOwn(CALLS, name)) return [{ message: `"${name}" is a sixth call; between the job's account and the person's pass ${Object.keys(CALLS).join(', ')} and nothing else` }];
  const said = /^export const LARGEST = ([\d_]+);/m.exec(file.text)?.[1].replaceAll('_', '');
  return Number(said) === CALLS[name].largest ? [] : [{ message: `does not say how large a message may be; write: export const LARGEST = ${CALLS[name].largest};` }];
}
