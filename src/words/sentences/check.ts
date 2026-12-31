// What `lease check` found, one line for each thing that is wrong, with what to do about it.
import type { Unusable, Wrong } from '../domain/check.ts';
import type { Says } from '../domain/says.ts';
import { wrongSetting } from './begin.ts';
import { listed, many } from './pieces.ts';

type Of<S extends Says['say']> = Extract<Says, { say: S }>;

const AGAIN = 'Type the first command of the installation again';
const KEY = 'the key file that "server" in ~/.oma/engine-room/config/computer.json names';
const LOG = (which: string) => `What it said stands in ~/.oma/engine-room/data/${which}.log`;
const WHY: Readonly<Record<Unusable, string>> = {
  'open-to-others': 'it is open to others, so close it with chmod 600', 'not-32-bytes': 'it is no file of 32 bytes', 'same-as-another': 'another computer has the same key, so make each a new one', unread: 'it cannot be read',
};

function line({ code, of }: Wrong, { checked: { form, faults, number } }: Of<'check'>): string {
  switch (code) {
    case 'not-installed': return `Engine Room is not installed for this account. ${AGAIN}`;
    case 'program-incomplete': return `what is installed is not all there. ${AGAIN}, with --from an older release if the newest does not mend it`;
    case 'settings-wrong': return faults.filter(({ field }) => field === of).map((fault) => wrongSetting({ say: 'wrong-setting', fault }).replace(/^lease: /, '')).join('; ');
    case 'receiver-service-absent': case 'queue-service-absent': {
      const is = code === 'queue-service-absent';
      return `the service that ${is ? 'keeps the queue' : 'runs the jobs of this computer'} is not there. ${AGAIN}${is ? ' with --queue <address> <port>' : ''}`;
    }
    case 'receiver-service-stopped': return `the service that runs the jobs of this computer does not run. ${LOG('receiver')}; ${AGAIN.toLowerCase()} once that is mended`;
    case 'queue-service-stopped': return `the service that keeps the queue does not run. ${LOG('queue')}; ${AGAIN.toLowerCase()} once that is mended`;
    case 'receiver-silent': return `the program that runs the jobs of this computer does not answer. ${LOG('receiver')}; lease status starts it where no service does`;
    case 'receiver-cannot-begin': return `the program that runs the jobs of this computer cannot begin. ${LOG('receiver')}`;
    case 'receiver-other-version': return `the program that runs the jobs here is of ${form.receiver_version}, and ${form.version} is installed. ${number === null ? 'Restart this computer' : `End it with: kill ${number}  Its jobs go on, and the next one is of ${form.version}`}`;
    case 'key-absent': return `there is no key for the queue: ${KEY} is not there. Copy it from the queue, 32 bytes that are open to you alone`;
    case 'key-open-to-others': return `${KEY} is open to others. Close it with chmod 600`;
    case 'key-wrong': return `${KEY} is no key: it has to hold 32 bytes and be an ordinary file. Copy it again from the queue`;
    case 'key-unread': return `${KEY} cannot be read. Look at its folder and its rights`;
    case 'key-refused': return 'the queue does not take the key of this computer. Copy the key that the queue has for it';
    case 'other-name': return 'the queue knows this key under another name. Set "name" in computer.json to the name of its key there';
    case 'too-far-apart': return `this computer and the queue have versions that do not understand each other. ${AGAIN} on the older one`;
    case 'queue-silent': return 'the queue does not answer. Look whether its computer is on and reachable';
    case 'keys-open-to-others': return 'the folder ~/.oma/engine-room/config/keys is open to others, so no computer is let in. Close it with chmod 700';
    case 'computer-key-unusable': { const its = form.computers?.find(({ name }) => name === of)?.why; return `the queue cannot use the key file of ${of}: ${its ? WHY[its] : 'look at it'}`; }
    case 'could-not-ask': return 'the system did not answer something that was asked. Type this again';
  }
}

export function check(said: Of<'check'>): string {
  const { version, whole, wrong, computers } = said.checked.form;
  const kept = computers?.length ? `. This computer keeps the queue, with keys for ${many(computers.length, 'computer')}: ${listed(computers.map(({ name }) => name))}` : '';
  const lines = whole ? [`the installation here is whole, version ${version}${kept}`] : wrong.map((one) => line(one, said));
  if (said.checked.unaddressed) lines.push('this computer asks no queue: "server" in ~/.oma/engine-room/config/computer.json has no address');
  const { gone } = said.checked;
  if (gone.length > 0) lines.push(`tuning.json: ${listed(gone.map((one) => `"${one}"`))} ${gone.length === 1 ? 'has no meaning any more. It can be taken out' : 'have no meaning any more. They can be taken out'}`);
  if (said.checked.idle.length > 0) lines.push(`tuning.json: ${listed(said.checked.idle.map((one) => `"${one}"`))} ${said.checked.idle.length === 1 ? 'has' : 'have'} no effect where "room" is "by-use"`);
  return lines.map((one) => `lease: ${one}`).join('\n');
}
