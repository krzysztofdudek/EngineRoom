// A home of its own for the installer, with invented releases. The installer, the shell and the files are real. In the place of systemd,
// and of launchd on a Mac, stands a script that starts the queue of the version that the link names, and in the place of `sleep` one that
// takes no time. On Linux the installer can also be told that it is on a Mac: then it takes the ways of a Mac, with what Linux has.
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { release } from './release.ts';
import { TRIAL } from './system.ts';

/** `slow`: its queue never says that it is ready. `broken`: it does not run at all. */
export type Kind = 'good' | 'slow' | 'broken';
export type Ended = { readonly exit: number | string; readonly out: string };

export type System = 'linux' | 'macos';
export const HERE: System = process.platform === 'darwin' ? 'macos' : 'linux';

/** The queue of the version that the link names begins, writes into its state, and says that it is ready. */
const QUEUE_BEGINS = `
root="$HOME/.oma/engine-room/program" state="$HOME/.oma/engine-room/data"
echo "$*" >>"$HOME/asked"
begins() {
  version=$(readlink "$root/current")
  mkdir -p "$state/queue"
  echo "kept by $version" >>"$state/queue/line"
  [ -e "$root/$version/src/slow" ] || echo '{"answers":[]}' >>"$state/queue.log"
}
`;
/**
 * The receiver begins under a new number, and hangs its door. With `late` in `$HOME/receiver` the door hangs only at the third look,
 * and with `never` not at all.
 */
const RECEIVER_BEGINS = `
receives() {
  number=$(($(cat "$HOME/number" 2>/dev/null || echo 100) + 1))
  echo "$number" >"$HOME/number"
  mkdir -p "$state"
  rm -f "$state/here"
  printf '{"number":%s}\\n' "$number" >"$state/here.json"
  case "$(cat "$HOME/receiver" 2>/dev/null)" in late) echo 2 >"$HOME/hangs-after" ;; never) ;; *) : >"$state/here" ;; esac
}
`;
const SYSTEMCTL = `#!/bin/sh${QUEUE_BEGINS}${RECEIVER_BEGINS}
case "$*" in
  '--user restart engine-room.queue.service') rm -f "$HOME/stopped"; begins ;;
  '--user is-active --quiet engine-room.queue.service') [ ! -e "$HOME/stopped" ] ;;
  '--user restart engine-room.receiver.service') receives ;;
  '--user is-active --quiet engine-room.receiver.service') [ -e "$HOME/number" ] ;;
  '--user show -p MainPID --value engine-room.receiver.service') cat "$HOME/number" ;;
esac
`;
/**
 * launchd takes no service twice, and knows none that has gone. With a number in `$HOME/goes-after` it says of each service that it is still
 * at it, and the service has gone after so many looks; with `ever` it never goes.
 */
const LAUNCHCTL = `#!/bin/sh${QUEUE_BEGINS}${RECEIVER_BEGINS}
name=$(basename "\${3:-\$2}" .plist)
case "$1 $2" in
  'print gui/'*/*)
    looks=$(cat "$HOME/going/$name" 2>/dev/null)
    case "$looks" in '' | ever) ;; 0) rm "$HOME/going/$name" "$HOME/taken/$name" ;; *) echo $((looks - 1)) >"$HOME/going/$name" ;; esac
    [ -e "$HOME/taken/$name" ] || exit 113
    printf '\\tpid = %s\\n' "$([ "$name" = engine-room.receiver ] && cat "$HOME/number" || echo 1)" ;;
  bootstrap*) [ ! -e "$HOME/taken/$name" ] || exit 5; mkdir -p "$HOME/taken"; : >"$HOME/taken/$name"; case "$name" in engine-room.queue) begins ;; engine-room.receiver) receives ;; esac ;;
  bootout*) [ -e "$HOME/taken/$name" ] || exit 3
    if [ -e "$HOME/goes-after" ]; then mkdir -p "$HOME/going"; cp "$HOME/goes-after" "$HOME/going/$name"; echo 'Boot-out failed: 36: Operation now in progress' >&2; exit 36; fi
    rm "$HOME/taken/$name" ;;
esac
`;
/** What a Mac has and Linux does not. Without the tools of Apple the last one says so. */
const OF_A_MAC = {
  uname: `[ "$1" = -m ] && echo ${process.arch === 'arm64' ? 'arm64' : 'x86_64'} || echo Darwin`,
  sw_vers: 'cat "$HOME/macos"',
  'xcode-select': '[ ! -e "$HOME/no-tools" ]',
};
/** The installer looks once a second whether the queue is ready, and the receiver. What stands in \`$HOME/then\` happens at the first look. */
const SLEEP = `#!/bin/sh
echo "$1" >>"$HOME/slept"
if [ -f "$HOME/hangs-after" ]; then
  looks=$(cat "$HOME/hangs-after")
  if [ "$looks" -gt 0 ]; then echo $((looks - 1)) >"$HOME/hangs-after"; else rm "$HOME/hangs-after"; : >"$HOME/.oma/engine-room/data/here"; fi
fi
[ -f "$HOME/then" ] || exit 0
how=$(cat "$HOME/then")
rm "$HOME/then"
kill "-$how" "$PPID"
`;

/**
 * What it says to `lease rent` stands in `$HOME/rents`, as its exit and its words. Until a test writes another answer none is left. The invented
 * queue keeps plain text, which the installer cannot read as a state, so it asks.
 */
const RENTS = `import { appendFileSync, readFileSync } from 'node:fs';
if (process.argv[2] === 'rent') {
  appendFileSync(process.env.HOME + '/asked', 'lease ' + process.argv.slice(2).join(' ') + '\\n');
  const [, exit, words] = /^(\\d+) ([^]*)$/.exec(readFileSync(process.env.HOME + '/rents', 'utf8'));
  console.log(words);
  process.exit(Number(exit));
}
`;

export function home(system: System = HERE) {
  const it = mkdtempSync(`${realpathSync('/tmp')}/person-`);
  const path = (name: string) => join(it, name);
  const put = (name: string, text: string, mode = 0o644) => { mkdirSync(join(path(name), '..'), { recursive: true }); writeFileSync(path(name), text); chmodSync(path(name), mode); };
  if (system === 'macos') {
    put('macos', '13.5\n');
    put('stands-in/launchctl', LAUNCHCTL, 0o755);
    if (HERE === 'linux') for (const [name, does] of Object.entries(OF_A_MAC)) put(`stands-in/${name}`, `#!/bin/sh\n${does}\n`, 0o755);
  } else {
    put('stands-in/systemctl', SYSTEMCTL, 0o755);
    put('stands-in/loginctl', '#!/bin/sh\n', 0o755);
  }
  put('stands-in/sleep', SLEEP, 0o755);
  put('rents', '0 none is left');
  put('node', `#!/bin/sh\nexec '${process.execPath}' "$@"\n`, 0o755);
  const root = '.oma/engine-room/program';
  const text = readFileSync('install/install', 'utf8').replace(/^FROM=.*$/m, `FROM='file://${path('newest')}'`).replace(/^WORKER=.*$/m, `WORKER='${TRIAL}'`);
  put('install', text);

  /** The words behind the installer, as somebody types them. Without `heard` nobody reads what it says, as behind `| head -1` once that has its line. */
  function types(words: readonly string[] = [], heard = true, script = 'install'): Promise<Ended> {
    const child = spawn('sh', [path(script), ...words], { env: { PATH: `${path('stands-in')}:${process.env.PATH}`, HOME: it, SHELL: '/bin/bash' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    if (!heard) child.stdout.destroy();
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (part: string) => { out += part; });
    return new Promise((resolve) => { child.once('close', (code, signal) => resolve({ exit: code ?? signal ?? 'nothing', out })); });
  }
  return {
    path, put, types,
    /** The service of the queue ends, and nobody starts it. */
    stopsQueue: () => { if (system === 'macos') rmSync(path('taken/engine-room.queue')); else put('stopped', ''); },
    /** The receiver ends, and its service is taken away. */
    losesReceiver: () => { for (const one of ['number', '.oma/engine-room/data/here', 'taken/engine-room.receiver', system === 'macos' ? 'Library/LaunchAgents/engine-room.receiver.plist' : '.config/systemd/user/engine-room.receiver.service']) rmSync(path(one), { force: true }); },
    /** From now on this is the newest release. */
    offers(version: string, kind: Kind = 'good', parts: readonly string[] = ['shared/domain', 'talk/domain'], plugin = 'as it was') {
      rmSync(path('from'), { recursive: true, force: true });
      put('from/src/programs/command.ts', kind === 'broken' ? 'this is no program' : `${RENTS}console.log('${version}', ...process.argv.slice(2));\n`);
      if (kind === 'slow') put('from/src/slow', '');
      // The installer asks the version that it brings what `computer.json` says.
      for (const part of parts) cpSync(`src/${part}`, path(`from/src/${part}`), { recursive: true });
      for (const name of ['package.json', 'LICENSE', '.claude-plugin/marketplace.json', 'plugin/.codex-plugin/plugin.json']) put(`from/${name}`, '{}');
      put('from/plugin/hooks/engine-room.sh', plugin);
      put('from/install/install', text);
      rmSync(path('newest'), { recursive: true, force: true });
      for (const arch of ['arm64', 'x64']) release(version, path('newest'), path('from'), path('node'), path('from/LICENSE'), arch, system);
    },
    /** Puts the newest release aside, where it stays while newer ones come. */
    keeps: (name: string) => cpSync(path('newest'), path(name), { recursive: true }),
    /** An installer of this home stands before the lock. Nobody announces that, so it is looked for. */
    async waits() {
      const waits = system === 'macos' ? 'flock(9, LOCK_EX | 0)' : 'flock\0' + '9\0';
      const stands = () => HERE === 'macos' ? spawnSync('ps', ['-xwwo', 'command='], { encoding: 'utf8' }).stdout.includes(waits) : readdirSync('/proc').some((id) => {
        try { return readFileSync(`/proc/${id}/cmdline`, 'utf8').includes(waits) && readFileSync(`/proc/${id}/environ`, 'utf8').split('\0').includes(`HOME=${it}`); } catch { return false; }
      });
      while (!stands()) await new Promise((resolve) => { setTimeout(resolve, 5).unref(); });
      return 'waits' as const;
    },
    /** The file from which the system starts one of the two services. */
    service: (name: string) => system === 'macos' ? `Library/LaunchAgents/${name}.plist` : `.config/systemd/user/${name}.service`,
    archive: () => path(`newest/engine-room-${system}-${process.arch}.tar.gz`),
    /** What lies there of Engine Room: its versions, what the link names, and the rest. */
    lies: () => existsSync(path(root)) ? readdirSync(path(root)).sort() : [],
    says: (name: string) => readFileSync(path(name), 'utf8'),
    has: (name: string) => existsSync(path(name)),
    takes: (name: string) => rmSync(path(name), { recursive: true }),
    links: (to: string, name: string) => symlinkSync(to, path(name)),
    version: (name: string) => `${root}/${name}`,
    state: () => readFileSync(path('.oma/engine-room/data/queue/line'), 'utf8').trim().split('\n'),
    asked: () => readFileSync(path('asked'), 'utf8').trim().split('\n'),
    leaves: () => rmSync(it, { recursive: true }),
  };
}
