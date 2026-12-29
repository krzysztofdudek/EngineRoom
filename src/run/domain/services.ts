// The services of launchd in which the workers of a Mac run. Each has a coalition of its own: whatever such a service has ever started
// stands in it, and nobody else does. launchd still names it when the worker has gone and somebody is left.
import { isMark, type Mark } from '../../shared/domain/texts.ts';

/** `kind` says that it is a worker, and `part` whose: two receivers never see each other's. No other start has had this `name`. */
export type Label = { readonly kind: string; readonly part: string; readonly run: Mark; readonly name: string };
export const labelOf = ({ kind, part, run, name }: Label): string => [kind, part, run, name].join('.');
export function runOf(label: string, { kind, part }: Pick<Label, 'kind' | 'part'>): Mark | undefined {
  const before = `${kind}.${part}.`;
  const [run = '', name, ...more] = label.startsWith(before) ? label.slice(before.length).split('.') : [];
  return name && !more.length && isMark(run) ? run : undefined;
}

/** What `launchctl print` says of one service. */
export type Service = { readonly coalition: number | null; /** Its worker ran, and has gone. */ readonly isOver: boolean };
export function serviceIn(said: string): Service {
  const coalition = Number(/^\tresource coalition = \{\n\t+ID = (\d+)$/m.exec(said)?.[1]);
  return { coalition: coalition > 0 ? coalition : null, isOver: /^\tstate = not running$/m.test(said) && /^\truns = [1-9]/m.test(said) };
}

const ESCAPED: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
/** No file of this kind can hold the others, however they are written. */
const canStandThere = (text: string) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(text);
const text = (some: string) => `<string>${some.replace(/[&<>]/g, (one) => ESCAPED[one] ?? one)}</string>`;
/**
 * The file from which launchd starts a worker, once. In a session of its own a job finds no open keychain and opens no window that asks
 * for a password. What the worker has started stays when it goes, or nobody could say afterwards what was left.
 */
export function fileFor({ label, words, variables, log }: { readonly label: string; readonly words: readonly string[]; readonly variables: Readonly<Record<string, string>>; readonly log: string }): string {
  const given = Object.entries(variables).filter(([, value]) => canStandThere(value)).map(([name, value]) => `<key>${name}</key>${text(value)}`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key>${text(label)}
<key>ProgramArguments</key><array>${words.map(text).join('')}</array>
<key>EnvironmentVariables</key><dict>${given}</dict>
<key>RunAtLoad</key><true/>
<key>SessionCreate</key><true/>
<key>AbandonProcessGroup</key><true/>
<key>ProcessType</key><string>Interactive</string>
<key>StandardErrorPath</key>${text(log)}
</dict></plist>
`;
}
