// Everybody reads this repository, and a push is seen at once. This rule knows shapes. A name that is a plain word it cannot
// know, and a list of such names would publish them (docs/architecture.md, part 16).
import { INVENTED_HOMES, KNOWN_PLACES, KNOWN_REPOSITORIES, KNOWN_WAYS } from './lib/allowed.mjs';
import { TYPES } from './lib/project.mjs';

// Reserved for examples: these names, 192.0.2.*, 198.51.100.*, 203.0.113.*, 2001:db8::* and +1 XXX 555 01XX.
const NAMES = /(^|\.)(example\.(com|net|org)|example|test|invalid|localhost)$/i;
const NUMBERS = /^(127\.0\.0\.1|0\.0\.0\.0|\[?::1?\]?|192\.0\.2\.\d+|198\.51\.100\.\d+|203\.0\.113\.\d+|\[?2001:db8:[\da-f:]*\]?)$/i;
/** A unit of systemd for an account, such as `user@1000.service`, has the shape of a mailbox and is none. */
const UNIT = /^\d+\.service$/;
const PATTERNS = [
  /\b[a-z][a-z\d+.-]*:\/\/(?:[^\s'"`/@]*@)?(\[[^\]]+\]|[\w.-]+)/gi,
  /[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[a-z][\w-]*)/gi,
  /['"`]((?:[\w-]+\.)+(?:com|net|org|eu|pl|de|cloud|dev|app|io|ai))(?::\d+)?['"`/]/gi,
  /(?<![\w.-])((?:[\w-]+\.)+(?:ts\.net|home\.arpa))(?![\w-])/gi,
  /(?<![\d./])(\d{1,3}(?:\.\d{1,3}){3}(?:\/\d+)?)(?![\d.])/g,
  /(?<![\w:.])((?:[\da-f]{1,4}:){3,7}[\da-f]{0,4}|(?:[\da-f]{1,4}:){1,6}(?::[\da-f]{1,4}){1,6}|(?:[\da-f]{1,4}:){2,7}:|[\da-f]{3,4}::)(?:\/\d+)?(?![\w:])/gi,
];
/** Also a field of a value in code (`job.local`), so there only a text or a comment counts. */
const AT_HOME = /(?<![\w.-])((?:[\w-]+\.)+(?:local|lan|internal))(?![\w-])/gi;
const CODE = /\.(ts|m?js)$/;
const textsOf = (line) => (line.replace(/\$\{[^}]*\}/g, ' ').match(/'[^']*'|"[^"]*"|`[^`]*`|\/\/.*$|^\s*\/?\*.*$/g) ?? []).join(' ');
const PHONE = /(?<![\w+])\+\d[\d ()-]{7,}\d/g;
/** A name under `/Users` or `/home` is somebody's folder. `~`, `/Users/Shared`, `/Users/<name>` and the invented people's are nobody's. */
const DISK = /(?<![\w.~-])\/(?:(?:Users|home)\/([a-z][\w.-]*)|(?:Volumes|mnt)\/[\w.-]+)/gi;
const REPOSITORY = /\bgithub\.com[/:]([\w-]+(?:\/[\w-]+)?)/gi;
const KEYS = [/\b(gh[pousr]_[A-Za-z\d]{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|xox[abprs]-[\w-]{10,}|AKIA[A-Z\d]{16}|AIza[\w-]{30,}|npm_[A-Za-z\d]{30,}|tskey-[\w-]{10,}|eyJ[\w-]{15,}\.[\w-]{15,})/, /-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z\d+/]{20,}/];
const THREAD = /\b(?!([\da-f])\1{7})[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\b/i;
/** `process.env`, `process['env']`, `import.meta.env`, the module `node:process`, and `process` handed on whole. */
const ENVIRONMENT = /\bprocess\s*(\??\.\s*env\b|\[)|\bimport\.meta\.env\b|(from|import|require)\s*\(?\s*['"](node:)?process['"]|=\s*process\b(?!\s*[.?[(])|[(,]\s*process\s*[),]/;

export function check({ files: [file] }) {
  const ways = Object.keys(KNOWN_WAYS).filter((way) => KNOWN_WAYS[way].trim());
  const out = [];
  file.lines.forEach((text, index) => {
    const add = (message) => out.push({ line: index + 1, message });
    const say = (what) => add(`"${what}" could be somebody's; use what is reserved for examples, such as example.com, 192.0.2.7, +1 202 555 0143, or a person of docs/design.md`);
    const names = [...PATTERNS.flatMap((pattern) => [...text.matchAll(pattern)]), ...(CODE.test(file.path) ? textsOf(text) : text).matchAll(AT_HOME)];
    for (const [whole, place] of names) if (!NAMES.test(place) && !NUMBERS.test(place) && !UNIT.test(place) && !KNOWN_PLACES[place.toLowerCase()]?.trim()) say(whole);
    for (const [number] of text.matchAll(PHONE)) if (!/^\+1\d{3}55501\d\d$/.test(number.replace(/[ ()-]/g, ''))) say(number);
    for (const [folder, whose] of ways.reduce((left, way) => left.replaceAll(way, ' '), text).matchAll(DISK)) if (whose !== 'Shared' && !INVENTED_HOMES.includes(whose)) say(folder);
    for (const [whole, name] of text.matchAll(REPOSITORY)) if (!KNOWN_REPOSITORIES[name.toLowerCase()]?.trim()) say(whole);
    if (KEYS.some((pattern) => pattern.test(text)) && !/EXAMPLE/.test(text)) add('holds something in the shape of a real key; build it in the test from two parts, or write EXAMPLE into it');
    if (THREAD.test(text)) add('holds a long random number of the kind that names somebody\'s thread, session or account; an invented one begins with eight equal digits');
    if (file.type === TYPES.simulator && ENVIRONMENT.test(text)) add('reads the environment of this computer, where the real keys and addresses are; take the value as an argument');
  });
  return out;
}
