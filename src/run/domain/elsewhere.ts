// Programs that hand the work to a container, and wait. What such a container uses is counted for nobody who only sees the program.
const HANDS_ON = ['docker', 'docker-compose', 'com.docker.cli', 'podman', 'podman-compose', 'devcontainer'];
/** The system shows a script behind the program that reads it. */
const READS = /^(?:node|python[\d.]*|sudo|env)$/;
const nameOf = (word: string) => word.slice(word.lastIndexOf('/') + 1).replace(/\.(?:js|py)$/, '');

/** Whether this program, by its words, hands work on to a container. */
export function handsOn([program = '', ...rest]: readonly string[]): boolean {
  const name = nameOf(program);
  const script = READS.test(name) ? rest.find((word) => !word.startsWith('-')) : undefined;
  return HANDS_ON.includes(name) || (script !== undefined && HANDS_ON.includes(nameOf(script)));
}
