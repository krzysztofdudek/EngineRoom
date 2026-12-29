// What a person has to mend before this computer takes jobs, or before all of its settings count.
import type { CannotBegin, Fault } from '../../talk/offers.ts';
import type { NoLine, Says } from '../domain/says.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

export const SETTINGS = '~/.oma/engine-room/config/computer.json';
/** What stands behind each field of the file. */
const HAS_TO_BE: Readonly<Record<string, string>> = {
  name: 'a name', server: 'like { "address": "kettle.example.com:4600", "key_file": "~/.oma/engine-room/config/key" }', cores: 'a whole number', group: 'like { "name": "Desk", "cores": 8, "alone": "Heron" }',
  last: 'true or false', of_others: 'a whole number', secret_files: 'a list of files, each with its whole path',
  own_programs: 'a list of programs, each like { "program": "image-model", "memory_gb": 27 } or { "program": "python3", "with": ["main.py"], "memory_gb": 27 }, and none with more memory than this computer has',
  who: 'a program that prints who types a job, as a list of its words, and the first is its whole path, like ["/home/alice/bin/who-types"]',
};
const STATE = {
  'newer-state': 'a newer Engine Room has written its file, and this one cannot read it', 'unread-state': 'its file cannot be read',
  'no-services': 'the systemd of this account, which starts the program that keeps it, does not answer',
} as const;
const MENDS: Readonly<Record<NoLine, string>> = {
  'no-answer': 'lease status shows whether it answers again', 'not-kept': 'lease status shows whether it goes again', 'newer-state': 'type the first command of the installation again to mend it',
  'unread-state': 'delete ~/.oma/engine-room/data/line to mend it', 'no-services': 'it goes again once "systemctl --user status" answers',
};
const isState = (why: string): why is keyof typeof STATE => Object.hasOwn(STATE, why);

function wrong({ field, why }: { readonly field: string | null; readonly why: Fault['why'] }): string {
  switch (why) {
    case 'wrong-file': return `${SETTINGS} holds no JSON object`;
    case 'other-form': return `${SETTINGS} has a "form" that this Engine Room does not know. Perhaps a newer one has written it`;
    case 'unread-file': return `${SETTINGS} could not be read`;
    case 'wrong-value': return `"${field}" in ${SETTINGS} has to be ${HAS_TO_BE[field ?? ''] ?? 'something else'}`;
    case 'not-private': return `"${field}" in ${SETTINGS} names an address that anybody can reach, and a queue has a private one`;
    case 'no-such-field': return `"${field}" in ${SETTINGS} is no field that Engine Room knows`;
  }
}
/** What stands there and does not count, while the rest does. */
export const faultIn = (fault: Fault): string => `${wrong(fault)}${fault.why === 'no-such-field' ? '' : fault.field === 'own_programs' ? '. An entry that is not like that does not count' : '. What it says now does not count'}`;
/** Only the start of another receiver brings it, and none starts while a job is here. */
export const WAITS_TO_CHANGE = `${SETTINGS} has changed. Its new "name", "server" or "secret_files" counts as soon as no job waits or runs here`;
export const wrongSetting = ({ fault }: Of<'wrong-setting'>): string => `lease: ${faultIn(fault)}`;

/** Why the receiver takes nothing at all. */
export function cannotBegin({ field, why }: CannotBegin): string {
  if (isState(why)) return `this computer cannot keep its line: ${STATE[why]} (${MENDS[why]})`;
  return `${wrong({ field, why })}${why === 'no-such-field' ? ', and "server" is missing' : ''}. Until somebody mends that, nobody knows which queue this computer asks, and it begins no job`;
}
export const noLine = ({ why }: Of<'no-line'>): string =>
  `lease: !!! THE LINE IS BROKEN: ${isState(why) ? STATE[why] : why === 'no-answer' ? 'the program that keeps it does not answer' : 'its file cannot be written'}: running WITHOUT A QUEUE, in your folder, perhaps beside another heavy run (${MENDS[why]}) !!!`;
