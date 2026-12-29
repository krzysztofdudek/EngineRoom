// What the guard takes a program for, by its words alone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { kindOf, namableAs, type Kind } from '../../../src/guard/domain/kind.ts';
import { isMeant } from '../../../src/shared/domain/named.ts';

const NODE = '/opt/node/bin/node';
const TABLE: Readonly<Record<Kind, readonly (readonly string[])[]>> = {
  run: [
    [NODE, '--test'], ['node', '--test', 'a.test.ts', 'b.test.ts'], ['node', '--test', 'test/*.test.ts'], ['node', '--test', '--test-concurrency', '2', 'test/'], ['node', '--import', './warm.ts', '--test', 'a.test.ts', 'b.test.ts'],
    ['npm test'], ['npm', 'test'], ['npm run build:page'], ['npm', '--prefix', 'page', 'run', 'test:unit'], ['yarn', 'build'], ['pnpm', '-r', 'test'], ['bun', 'test'], ['make', '-j', '8', 'build'], ['make', 'check', 'CC=clang'], ['just', 'test'],
    [NODE, '/tidebook/node_modules/.bin/vitest', 'run'], [NODE, '/tidebook/node_modules/@playwright/test/cli.js', 'test'], ['node', 'node_modules/typescript/bin/tsc', '-p', '.'], ['node', '/tidebook/node_modules/webpack/bin/webpack.js'],
    ['python3', '-m', 'pytest', '-k', 'tides'], ['/venv/bin/python', '/venv/bin/pytest', 'tests/test_a.py', 'tests/'], ['pytest', '--cov=tides', 'tests/test_a.py'], ['cargo', '+nightly', 'test'], ['go', 'test', './...'], ['swift', 'build'], ['./gradlew', 'clean', ':app:assemble'],
    ['/bin/sh', 'scripts/test.sh', 'a.test.mjs', 'b.test.mjs'], ['bash', './build.sh'], ['node', 'scripts/check.mjs'],
  ],
  'one-file': [
    ['node', '--test', 'test/a.test.ts'], ['node', '--test', '--test-name-pattern', 'high', '--test-reporter=spec', 'test/a.ts'], ['npm test test/a.test.ts'], ['node', 'test/run.mjs', 'test/behaviour/a.test.ts'],
    [NODE, '/tidebook/node_modules/.bin/vitest', 'run', 'src/a.spec.tsx'], ['pytest', 'tests/test_a.py::test_high'], ['/bin/sh', 'scripts/test.sh', 'a.test.mjs'],
  ],
  watches: [['npm run dev'], ['npm', 'start'], ['node', '--test', '--watch'], ['tsc', '-w'], ['npm run test -- --watch'], ['nodemon', 'server.js'], [NODE, '/tidebook/node_modules/.bin/vitest', 'watch'], ['jest', '--watchAll']],
  passes: [
    ['/bin/zsh', '-c', 'npm test'], ['bash', '-lc', 'git commit'], ['bash', 'scripts/all.sh'], ['env', 'CI=1', 'npm', 'test'], ['timeout', '600', 'npm', 'test'], ['npm run verify'], ['npm exec vitest run'], ['make'], ['make', 'all'], ['uv', 'run', 'pytest'], ['bash'],
  ],
  agent: [['claude', '--resume'], ['/home/alice/.local/share/claude/versions/2.1.0'], [NODE, '/lib/node_modules/@openai/codex/bin/codex.js'], [NODE, '/lib/node_modules/@anthropic-ai/claude-code/cli.js'], ['bun', '/usr/local/bin/codex'], [NODE, '/lib/node_modules/@github/copilot/index.js']],
  ours: [['/engine/node', '/engine/src/programs/command.ts', 'cpu', '--', 'npm', 'test'], ['/bin/sh', '/home/alice/.local/bin/lease', 'cpu'], ['/engine/node', '/engine/src/programs/worker.ts']],
  daemon: [
    ['java', '-cp', '/opt/gradle/lib/launcher.jar', 'org.gradle.launcher.daemon.bootstrap.GradleDaemon', '8.10'], ['java', '-cp', 'kotlin.jar', 'org.jetbrains.kotlin.daemon.KotlinCompileDaemon'],
    ['bazel(tidebook)', '-jar', '/out/install/A-server.jar'], ['java', '-jar', '/opt/sbt/bin/sbt-launch.jar'], ['node', '/tidebook/node_modules/nx/src/daemon/server/start.js'], ['turbo', '--skip-infer', 'daemon'],
    ['watchman', '--foreground'], ['dotnet', '/sdk/MSBuild.dll', '/nodemode:1', '/nodeReuse:true'], ['dotnet', '/sdk/Roslyn/VBCSCompiler.dll'],
  ],
  git: [['git', 'commit'], ['/usr/lib/git-core/git-push'], ['/bin/bash', '/home/alice/.local/bin/git', 'push']],
  other: [
    ['node', 'test/planted.mjs'], ['node', '-e', 'npm test'], ['node'], ['/lib/codex-linux-sandbox', 'bash'], [NODE, '/home/alice/claude-code/server.js'], ['/home/alice/@openai/codex/tool'], ['codexgen'], ['npm', 'ci'], ['vite'], ['cargo', 'run', '--bin', 'test'], ['python3', '-c', 'import pytest'], ['constructor'], [''], [], ['ssh', 'heron', 'npm', 'test'], ['docker', 'build', '.'],
    ['/tidebook/node_modules/.bin/tsserver'], ['node', '/tidebook/node_modules/typescript/lib/tsserver.js'],
  ],
};
for (const [kind, all] of Object.entries(TABLE)) test(`the guard takes these for: ${kind}`, () => { for (const words of all) assert.equal(kindOf(words), kind, words.join(' ')); });
test('the settings name a program, and not a text that it was given', () => {
  const isNamed = (command: string, words: string) => namableAs(words.split(' ')).some((one) => isMeant(command, one));
  for (const words of ['npm test', '/usr/bin/npm test', 'bash npm test']) assert.equal(isNamed('npm test', words), true, words);
  assert.equal(isNamed('test/run.mjs *', '/opt/node test/run.mjs --all'), true);
  for (const words of ['echo npm test', 'ssh npm test', 'timeout npm test', 'bash -c npm test']) assert.equal(isNamed('npm test', words), false, words);
});
test('hundreds of options are read to the end', () => {
  const many = Array.from({ length: 400 }, (_, nth) => `--option-${'a-'.repeat(40)}${nth}=test_:test`);
  for (const program of [['node', '--test'], ['npm'], ['pytest'], ['gradle'], ['bash']]) kindOf([...program, ...many, ':a'.repeat(5_000)]);
});
