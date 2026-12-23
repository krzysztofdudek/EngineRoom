// An errand runs with all rights and is started by an account that agents use. So it takes nothing from anybody: one
// that follows a link laid by a job empties a folder of somebody else. The script that brings a newer queue has to
// write, in a folder where nobody else can lay a link; it fetches from one place and runs nothing of what it fetched. The keeper
// of the network rule runs with the same rights all day long, and a job may knock at it, so it hears that somebody came and no more.
import { BRINGS, ERRAND_PROGRAMS, KEEPS } from './lib/project.mjs';

const WORDS = /^(if|then|else|elif|fi|for|while|until|do|done|case|esac|set|exit|return|true|false|local|readonly|\[|:|\{|\}|\)|;;|!|&&|\|\|)$/;
const REFUSED = [
  [/\$\{?[@*#1-9]/, 'takes an argument'],
  [/(^|[\s;(])read(\s|$)|\/dev\/stdin|<(?!\/dev\/null)/, 'reads an input or a file'],
  [/~|\$\{?HOME|\/(home|Users|tmp|var\/tmp|private\/tmp|usr\/local)\b/, 'names a folder that somebody else can write'],
  [/(^|[\s;&|(])(eval|source|exec|sh|bash)(\s|$)/, 'runs a file'],
];
const REFUSED_WHERE_IT_ENDS = [
  [/>(?!\s*\/dev\/null|&[12])/, 'writes a file'],
  [/(^|[\s;&|(])(rm|rmdir|unlink|mv|cp|ln|chown|chmod|tee|dd|truncate|install|mkdir|touch|find)(\s|$)/, 'deletes or changes a file'],
];

const KEEPER_REFUSED = [
  [/sys\.(argv|stdin)|argparse|\binput\(|os\.(environ|getenv)/, 'takes a word from whoever started it'],
  [/\.(recv(_into|from|msg)?|makefile)\(/, 'reads what somebody says to it'],
  [/~\/|expanduser|\/(home|Users|tmp|var\/tmp|private\/tmp|usr\/local)\/|engine-room\/programs/, 'names a folder that somebody else can write'],
  [/shell\s*=\s*True|os\.(system|popen|exec\w*|remove|unlink|rmdir)\(|shutil\.|\b(eval|exec)\(/, 'runs a text or deletes a file'],
];
const keeps = (file) => [
  ...(/^#!\/usr\/bin\/python3 -I$/.test(file.lines[0]) ? [] : [{ line: 1, message: 'does not begin with #!/usr/bin/python3 -I, so a folder or a variable of somebody else could give it a module' }]),
  ...file.lines.flatMap((line, index) => KEEPER_REFUSED.filter(([pattern]) => pattern.test(line.replace(/(^|\s)#.*$/, ''))).map(([, what]) => ({ line: index + 1, message: `${what} with all rights; it only looks at the rule, lays it again and says whether it stands` }))),
];

export function check({ files: [file] }) {
  if (KEEPS.test(file.path)) return keeps(file);
  const brings = file.path.startsWith(BRINGS.path);
  const mac = file.path.endsWith('macos');
  const [may, list, refused] = brings ? [BRINGS.programs, 'BRINGS', REFUSED] : [ERRAND_PROGRAMS[mac ? 'macos' : 'linux'], 'ERRAND_PROGRAMS', [...REFUSED, ...REFUSED_WHERE_IT_ENDS]];
  const instead = brings ? 'it fetches one release, compares it and lays it down' : "it only ends programs, and what has to be deleted is deleted afterwards in the jobs' account";
  const own = new Set([...file.text.matchAll(/(?:^|[\s;])(?:readonly |local |for )?([A-Za-z_]\w*)(?==| in )/gm)].map(([, name]) => name));
  return file.lines.flatMap((line, index) => {
    const code = line.replace(/^#!.*|(^|\s)#.*$/, '').trim();
    if (!code) return [];
    const at = { line: index + 1 };
    const out = refused.filter(([pattern]) => pattern.test(code)).map(([, what]) => ({ ...at, message: `${what} with all rights; ${instead}` }));
    if (!mac && /\bp?kill\s+-|\bpgrep\s/.test(code) && !/systemctl\s/.test(code)) { out.push({ ...at, message: "goes by the number of an account, and a container of the person's own Docker can run under the same one; end the group that the system keeps, with systemctl kill" }); return out; }
    if (/crontab\s/.test(code) && !/crontab\s(?=.*-r\b)[^/]*$/.test(code.replace(/\d?>\s*\/dev\/null/g, ''))) out.push({ ...at, message: 'does more with crontab than to take one away; only crontab -r -u belongs here' });
    if (/^\S*tar\s/.test(code) && !(/--no-same-owner/.test(code) && /--no-same-permissions/.test(code))) out.push({ ...at, message: 'unpacks with the owners and the rights that the release names, so a release could lay a program that runs with all rights; add --no-same-owner --no-same-permissions' });
    for (const [address] of code.matchAll(/\b[a-z]+:\/\/[^\s"']*/g)) if (!brings || address !== BRINGS.from) out.push({ ...at, message: `fetches from ${address}; only ${BRINGS.path}* fetches, and only from ${BRINGS.from}` });
    for (const [, name] of code.matchAll(/\$\{?([A-Za-z_]\w*)/g)) if (!own.has(name)) out.push({ ...at, message: `takes ${name} from whoever started it; write the value into the errand` });
    if (/=\S*\$\{?\w+:?[-=]/.test(code)) out.push({ ...at, message: 'lets whoever started it choose a value; write it into the errand' });
    if (/^\w+=(['"])[^'"$`]*\1$/.test(code)) return out;
    for (const part of code.split(/;|&&|\|\||\||\$\(|`/)) {
      let words = part.trim().replace(/^[A-Za-z_]\w*\(\)\s*\{?\s*/, '').split(/\s+/).filter(Boolean);
      while (words.length && (WORDS.test(words[0]) || /^[A-Z_a-z]\w*=\S*$/.test(words[0]))) words = words[0] === 'for' || words[0] === 'exit' || words[0] === 'set' || words[0] === 'return' || words[0] === 'case' || words[0] === '[' || words[0] === 'readonly' || words[0] === 'local' ? [] : words.slice(1);
      const [program] = words;
      if (program && !may.includes(program) && !/^[a-z_]\w*\)?$/.test(program)) out.push({ ...at, message: `starts ${program}; ${list} in .lawcheck/rules/lib/project.mjs names all that it may start, by the whole path` });
      else if (program && /^[a-z_]\w*$/.test(program) && !new RegExp(`^${program}\\(\\)`, 'm').test(file.text)) out.push({ ...at, message: `starts ${program} without its whole path, so whoever sets the path chooses the program` });
    }
    return out;
  });
}
