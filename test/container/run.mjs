// Runs the real tests that need a namespace of their own in a container, for a computer that gives its account none: node test/real.mjs --in-container
// The container gets a copy of the repository through its input, and nothing else: no folder of this computer, no network, no socket.
// It goes with the end of this command, however that comes. Only the image stays.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const IMAGE = 'engine-room-real-tests';
const SUM = 'engine-room.sum';
/** The temporary folder lies in memory and counts as such. */
const [MEMORY, TEMPORARY, PROGRAMS] = ['8g', '4g', '4096'];
/** What test/container/start.sh does as the administrator of the container, before it becomes an ordinary account. */
const NEEDS = ['CHOWN', 'DAC_OVERRIDE', 'FOWNER', 'KILL', 'SETGID', 'SETPCAP', 'SETUID'];
/** Copies of a repository are packed in memory. */
const LARGEST = 1_000_000_000;
const root = fileURLToPath(new URL('../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
/** Some Linux gives a namespace only to programs whose profile of AppArmor allows it. This profile allows all, comes with that Linux, and is the one of the program that Docker without rights starts with. */
const ASKS = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns';
const profile = () => existsSync(ASKS) && readFileSync(ASKS, 'utf8').trim() === '1' ? 'rootlesskit' : 'unconfined';

function good(program, words, more = {}) {
  const { status, stdout, stderr, error } = spawnSync(program, words, { cwd: root, maxBuffer: LARGEST, ...more });
  if (status !== 0) throw new Error(`${program} ${words[0]}: ${error?.message ?? String(stderr).trim()}`);
  return stdout;
}
function image() {
  const sum = createHash('sha256').update(readFileSync(`${here}Dockerfile`)).update(readFileSync(`${here}start.sh`)).digest('hex').slice(0, 24);
  const has = () => { const { status, stdout } = spawnSync('docker', ['image', 'inspect', '-f', `{{.Id}} {{index .Config.Labels "${SUM}"}} {{.Size}}`, IMAGE], { encoding: 'utf8' }); return status === 0 ? stdout.trim().split(' ') : []; };
  const [before, its] = has();
  if (its !== sum) {
    console.log(`builds the image ${IMAGE}, which takes some minutes and needs the network`);
    const { status } = spawnSync('docker', ['build', '--label', `${SUM}=${sum}`, '-t', IMAGE, here], { stdio: 'inherit' });
    if (status !== 0) throw new Error('the image does not build');
    if (before && before !== has()[0]) spawnSync('docker', ['image', 'rm', before], { stdio: 'ignore' });
  }
  console.log(`the image ${IMAGE} stays here for the next run: ${Math.round(Number(has()[2]) / 1e6)} MB`);
}

/** Gives the exit code of the run in the container. */
export async function inContainer(words) {
  image();
  const files = good('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((path) => path && existsSync(`${root}${path}`));
  const packed = good('tar', ['-c', '--null', '--no-recursion', '-T', '-'], { input: files.join('\0') });
  const cores = Math.min(4, Number(process.env.LEASE_CORES) || 2);
  const name = `${IMAGE}-${process.pid}`;
  const child = spawn('docker', ['run', '--rm', '--interactive', '--init', '--name', name, '--network', 'none', '--memory', MEMORY, '--memory-swap', MEMORY, '--pids-limit', PROGRAMS, '--tmpfs', `/tmp:exec,mode=1777,size=${TEMPORARY}`,
    '--security-opt', `apparmor=${profile()}`, '--security-opt', 'seccomp=unconfined', '--security-opt', 'systempaths=unconfined', '--security-opt', 'writable-cgroups=true', '--security-opt', 'no-new-privileges',
    '--cap-drop', 'ALL', ...NEEDS.flatMap((one) => ['--cap-add', one]),
    '--env', `CORES=${cores}`, IMAGE, String(packed.length), ...words], { stdio: ['pipe', 'inherit', 'inherit'] });
  // The container that ends first has said why.
  child.stdin.on('error', () => {});
  child.stdin.write(packed);
  const ends = () => { spawnSync('docker', ['rm', '--force', '--volumes', name], { stdio: 'ignore' }); process.exit(130); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, ends);
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', (status) => resolve(status ?? 1)); });
  child.stdin.destroy();
  return code;
}
