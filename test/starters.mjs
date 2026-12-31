// Writes src/code/domain/starters.ts: Git's numbers of the files that a new project gets from a program which begins it, and the texts of licences.
// Run it again when such a program has a new version: `node test/starters.mjs [<name>=<address> …]`. It takes some minutes and needs the network, unzip and a
// Linux or a Mac. Each program runs in a new folder with a home of its own, and gets an npm that installs nothing.
// What does not come from npm is looked for only where it is said, and else its lines stay as they are:
//   gradle=<where Gradle has `versions/all` and `distributions`>, gradle-files=<the raw files of its repository, before the tag>
//   maven=<the folder `org/apache/maven/wrapper` of a Maven repository>
//   only=<one of the functions below, such as `yggdrasil`>: the lines of all others stay as they are
//   licences=<GitHub's list of licences, before the key>, licence-texts=<the folder `text` of SPDX's list>
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { lettersOf } from '../src/code/domain/licences.ts';

const TABLE = new URL('../src/code/domain/starters.ts', import.meta.url);
/** What is smaller is compared with nothing. */
const LEAST = 200;
const places = Object.fromEntries(process.argv.slice(2).map((one) => { const at = one.indexOf('='); return [one.slice(0, at), one.slice(at + 1).replace(/\/$/, '')]; }));
const [DIGITS, IN_LINE] = [16, 9];
const runs = promisify(execFile);
const room = await mkdtemp(join(tmpdir(), 'starters-'));
const numbers = new Map();
const failed = [];

const folder = async (name) => { const at = await mkdtemp(join(room, `${name.replace(/\W+/g, '-')}-`)); return at; };
const home = await folder('home');
const idle = await folder('idle');
for (const name of ['npm', 'npx', 'pnpm', 'yarn', 'bun', 'git']) { await writeFile(join(idle, name), '#!/bin/sh\nexit 0\n'); await chmod(join(idle, name), 0o755); }
const real = { PATH: process.env.PATH, HOME: home, npm_config_cache: join(home, 'npm') };
const begins = { ...real, PATH: `${idle}:${process.env.PATH}`, CI: '1', npm_config_user_agent: 'npm/11.0.0', NEXT_TELEMETRY_DISABLED: '1' };

const blob = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
function keep(who, bytes) { if (bytes.length > LEAST) { if (!numbers.has(who)) numbers.set(who, new Set()); numbers.get(who).add(blob(bytes)); } }
async function keepAll(who, at) {
  for (const one of await readdir(at, { recursive: true, withFileTypes: true })) if (one.isFile() && !one.parentPath.includes('node_modules')) keep(who, await readFile(join(one.parentPath, one.name)));
}
async function together(all, does) {
  const left = [...all];
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => { for (let one = left.shift(); one !== undefined; one = left.shift()) await does(one).catch((error) => failed.push(String(error.message ?? error).slice(0, 300))); }));
}
async function got(address, again = 3) {
  const answer = await fetch(address).catch((error) => { if (again) return null; throw new Error(`${address}: ${error.message}`); });
  if (!answer) return got(address, again - 1);
  if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
}
async function all(name) { return JSON.parse((await runs('npm', ['view', name, 'versions', '--json'], { env: real, cwd: home, maxBuffer: 1e8 })).stdout); }
/** The last patch of each version from this one on. */
async function versions(name, from) {
  const last = new Map();
  for (const one of await all(name)) { const [major, minor, patch] = one.split('.'); if (/^\d+$/.test(patch ?? '') && Number(major) >= from) last.set(`${major}.${minor}`, one); }
  return [...last.values()];
}
async function installed(name, version) {
  const at = await folder(`${name}-${version}`);
  await writeFile(join(at, 'package.json'), '{}');
  await runs('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', `${name}@${version}`], { env: real, cwd: at, maxBuffer: 1e8 });
  return join(at, 'node_modules', name);
}
const binOf = async (at, name) => { const { bin } = JSON.parse(await readFile(join(at, 'package.json'), 'utf8')); return join(at, typeof bin === 'string' ? bin : bin[name] ?? Object.values(bin)[0]); };
/** Runs it in a new folder, and keeps what it wrote there. */
async function begun(who, program, args, before = {}) {
  const at = await folder(who);
  for (const [name, text] of Object.entries(before)) { await mkdir(dirname(join(at, name)), { recursive: true }); await writeFile(join(at, name), text); }
  await runs(process.execPath, [program, ...args], { env: begins, cwd: at, timeout: 120_000, maxBuffer: 1e8 });
  const all = (await readdir(at)).filter((name) => !(name in before));
  if (!all.length) throw new Error(`${who} wrote nothing with ${args.join(' ')}`);
  await keepAll(who, at);
  await rm(at, { recursive: true, force: true });
}
/** Every way to take one of each. */
const ways = (...all) => all.reduce((done, some) => done.flatMap((one) => some.map((next) => [...one, ...next])), [[]]);

async function next() {
  for (const version of await versions('create-next-app', 13)) {
    const program = await binOf(await installed('create-next-app', version), 'create-next-app');
    const [major] = version.split('.').map(Number);
    const all = ways([['--ts'], ['--js']], [['--tailwind'], ['--no-tailwind']], [['--app'], ['--no-app']], [['--src-dir'], ['--no-src-dir']], major >= 16 ? [['--eslint'], ['--biome']] : [['--eslint']], major >= 15 ? [[], ['--empty']] : [[]]);
    await together(all, (args) => begun('create-next-app', program, ['app', ...args, '--import-alias', '@/*', '--use-npm', '--skip-install', '--disable-git', '--yes']));
  }
}
async function vite() {
  for (const version of await versions('create-vite', 4)) {
    const at = await installed('create-vite', version);
    const program = await binOf(at, 'create-vite');
    const templates = (await readdir(at)).filter((name) => name.startsWith('template-')).map((name) => name.slice('template-'.length));
    await together([...templates, 'react-swc', 'react-swc-ts'], (one) => begun('create-vite', program, ['app', '--template', one, '--no-interactive']));
  }
}
async function svelte() {
  for (const version of (await versions('sv', 0)).filter((one) => !/^0\.[0-5]\./.test(one))) {
    const program = await binOf(await installed('sv', version), 'sv');
    await together(ways([['minimal'], ['demo'], ['library']], [['--types', 'ts'], ['--types', 'jsdoc'], ['--no-types']]), ([template, ...types]) => begun('sv', program, ['create', 'app', '--template', template, ...types, '--no-add-ons', '--no-install']));
  }
  for (const version of (await versions('create-svelte', 5)).filter((one) => !one.startsWith('7'))) await keepAll('create-svelte', join(await installed('create-svelte', version), 'dist', 'templates'));
}
async function eslint() {
  for (const version of await versions('@eslint/create-config', 1)) {
    const { ConfigGenerator } = await import(pathToFileURL(join(await installed('@eslint/create-config', version), 'lib/config-generator.js')).href);
    const cwd = await folder('eslint');
    await writeFile(join(cwd, 'package.json'), '{}');
    for (const [purpose, moduleType, framework, language, env] of ways([['syntax'], ['problems']], [['esm'], ['commonjs'], ['script']], [['none'], ['react'], ['vue']], [['javascript'], ['typescript']], [[['browser']], [['node']], [['browser', 'node']]])) {
      const useTs = language === 'typescript';
      const its = new ConfigGenerator({ cwd, answers: { purpose, moduleType, framework, language: version.startsWith('1.') && version < '1.5' ? language : ['javascript', ...useTs ? ['typescript'] : []], useTs, env } });
      try { await its.calc(); keep('@eslint/create-config', Buffer.from(its.result.configContent)); } catch (error) { failed.push(`eslint ${version}: ${error.message}`); }
    }
  }
}
async function tailwind() {
  await together((await versions('tailwindcss', 2)).filter((one) => !one.startsWith('4')), async (version) => {
    const program = await binOf(await installed('tailwindcss', version), 'tailwindcss');
    for (const args of [['-p'], ['--full'], ...version.startsWith('3') && !/^3\.[012]\./.test(version) ? [['--ts', '--full'], ['--esm', '--full'], ['--ts', '-p'], ['--esm', '-p']] : []]) await begun('tailwindcss', program, ['init', ...args], { 'package.json': '{}' });
  });
}
async function playwright() {
  const some = (await all('create-playwright')).filter((one) => /^1\.17\.\d+$/.test(one)).reverse().filter((_, at) => at % 6 === 0);
  for (const version of some) {
    const program = await binOf(await installed('create-playwright', version), 'create-playwright');
    await together(ways([['--lang=ts'], ['--lang=js']], [['--gha'], []]), (args) => begun('create-playwright', program, ['--quiet', '--no-browsers', ...args], { 'package.json': '{"name":"app"}' }));
  }
}
/** Every version writes something else, so the last patch is not enough. The older ones write for one agent at a time, and those that ask questions first do not when they bring a project up to date. */
async function yggdrasil() {
  const AGENTS = ['cursor', 'claude-code', 'copilot', 'cline', 'roocode', 'codex', 'windsurf', 'aider', 'gemini', 'amp', 'opencode', 'codebuddy', 'generic'];
  await together(await all('@chrisdudek/yg'), async (version) => {
    const program = await binOf(await installed('@chrisdudek/yg', version), 'yg');
    const { stdout: help } = await runs(process.execPath, [program, 'init', '--help'], { env: begins, cwd: home });
    if (help.includes('--no-reviewer')) return begun('yggdrasil', program, ['init', '--no-reviewer']);
    if (!help.includes('--platform')) return begun('yggdrasil', program, ['init']);
    for (const agent of AGENTS.filter((one) => help.includes(one))) {
      const its = ['--platform', agent];
      await begun('yggdrasil', program, ['init', ...its]).catch(() => begun('yggdrasil', program, ['init', '--upgrade', ...its], { '.yggdrasil/yg-config.yaml': 'version: "4.0.0"\n' }));
    }
  });
}
/** The wrapper that Gradle has in its own repository is written by a version of that time. Only the version in the address is another one there. */
async function gradle() {
  if (!places.gradle || !places['gradle-files']) return;
  const releases = JSON.parse((await got(`${places.gradle}/versions/all`)).toString()).filter(({ version, snapshot, nightly, broken }) => /^\d+\.\d+(\.\d+)?$/.test(version) && !snapshot && !nightly && !broken && Number(version.split('.')[0]) >= 5).map(({ version }) => version);
  const forms = new Map();
  await together(releases, async (version) => {
    const tag = `${places['gradle-files']}/v${/^\d+\.\d+$/.test(version) ? `${version}.0` : version}`;
    for (const name of ['gradlew', 'gradlew.bat', 'gradle/wrapper/gradle-wrapper.jar']) keep('gradle', await got(`${tag}/${name}`));
    const form = (await got(`${tag}/gradle/wrapper/gradle-wrapper.properties`)).toString().replace(/^distributionSha256Sum=.*\n/m, '').replace(/gradle-[^/]+\.zip/, 'gradle-VERSION.zip');
    if (form.includes('/distributions/gradle-VERSION.zip')) forms.set(form, new Set([...forms.get(form) ?? [], version.split('.')[0]]));
  });
  for (const [form, majors] of forms) for (const version of releases.filter((one) => majors.has(one.split('.')[0]))) for (const kind of ['bin', 'all']) keep('gradle', Buffer.from(form.replace('VERSION', `${version}-${kind}`)));
}
async function maven() {
  const place = places.maven;
  if (!place) return;
  const all = [...(await got(`${place}/maven-wrapper-distribution/maven-metadata.xml`)).toString().matchAll(/<version>([\d.]+)<\/version>/g)].map(([, one]) => one);
  await together(ways(all.map((one) => [one]), [['bin'], ['only-script'], ['script'], ['source']]), async ([version, kind]) => {
    const at = await folder('maven');
    const zip = await got(`${place}/maven-wrapper-distribution/${version}/maven-wrapper-distribution-${version}-${kind}.zip`).catch(() => null);
    if (!zip) return;
    await writeFile(`${at}.zip`, zip);
    await runs('unzip', ['-q', `${at}.zip`, '-d', at]);
    await keepAll('maven-wrapper', at);
  });
  for (const version of all) keep('maven-wrapper', await got(`${place}/maven-wrapper/${version}/maven-wrapper-${version}.jar`));
}
/** Whoever takes one of these copies all of it. In the short ones people write their name, so those are known by their letters. */
async function licences() {
  if (!places.licences || !places['licence-texts']) return null;
  for (const [key, spdx] of [['apache-2.0', 'Apache-2.0'], ['gpl-2.0', 'GPL-2.0-only'], ['gpl-3.0', 'GPL-3.0-only'], ['lgpl-2.1', 'LGPL-2.1-only'], ['lgpl-3.0', 'LGPL-3.0-only'], ['agpl-3.0', 'AGPL-3.0-only'], ['mpl-2.0', 'MPL-2.0'], ['unlicense', 'Unlicense'], ['cc0-1.0', 'CC0-1.0']]) {
    keep('licences', Buffer.from(JSON.parse((await got(`${places.licences}/${key}`)).toString()).body));
    keep('licences', await got(`${places['licence-texts']}/${spdx}.txt`));
  }
  const texts = [];
  for (const [key, from] of [['mit', 'permissionishereby'], ['mit-0', 'permissionishereby'], ['isc', 'permissiontouse'], ['0bsd', 'permissiontouse'], ['bsd-2-clause', 'redistributionanduse'], ['bsd-3-clause', 'redistributionanduse'], ['ofl-1.1', 'thisfontsoftwareis']]) {
    const letters = lettersOf(JSON.parse((await got(`${places.licences}/${key}`)).toString()).body);
    if (!letters.includes(from)) throw new Error(`${key} does not say "${from}"`);
    texts.push(letters.slice(letters.indexOf(from)));
  }
  return texts;
}

try {
  const before = await readFile(TABLE, 'utf8').catch(() => '');
  const old = new Map([...before.matchAll(/^  \/\/ (.+)\n((?:  '[\d ]+',\n)+)/gm)].map(([, who, all]) => [who, all.match(/\d+/g).map((one) => BigInt(one).toString(16).padStart(DIGITS, '0'))]));
  const texts = await licences() ?? [...before.matchAll(/^  '([a-z]{200,})',$/gm)].map(([, one]) => one);
  await together([next, vite, svelte, eslint, tailwind, playwright, yggdrasil, gradle, maven].filter(({ name }) => !places.only || name === places.only), (one) => one());
  for (const [who, all] of old) if (!numbers.has(who)) numbers.set(who, new Set(all));
  const inLines = (all) => Array.from({ length: Math.ceil(all.length / IN_LINE) }, (_, at) => `  '${all.slice(at * IN_LINE, (at + 1) * IN_LINE).map((one) => BigInt(`0x${one}`)).join(' ')}',`).join('\n');
  const lines = [...numbers].toSorted(([a], [b]) => a < b ? -1 : 1).map(([who, all]) => `  // ${who}\n${inLines([...all].map((one) => one.slice(0, DIGITS)).toSorted())}`);
  await writeFile(TABLE, `// Written by test/starters.mjs. Nobody changes it by hand.

/** So many signs of Git's number of a file are kept here. No two files have these alike by chance. Written in digits only, no word can arise in them. */
const DIGITS = ${DIGITS};
/** The files that a new project gets from the program which begins it. */
const STARTERS: ReadonlySet<string> = new Set([
${lines.join('\n')}
].flatMap((all) => all.split(' ')).map((one) => BigInt(one).toString(16).padStart(DIGITS, '0')));
export const isStarter = (number: string): boolean => STARTERS.has(number.slice(0, DIGITS));
/** The letters of the licences in which people write their name, without what stands before them, as lettersOf gives them. */
export const LICENCES: readonly string[] = [
${texts.map((one) => `  '${one}',`).join('\n')}
];
`);
  for (const [who, all] of numbers) console.log(`${who}: ${all.size}`);
  for (const [one, count] of Map.groupBy(failed, (one) => one)) console.log(`failed ${count.length} times: ${one}`);
} finally { await rm(room, { recursive: true, force: true }); }
