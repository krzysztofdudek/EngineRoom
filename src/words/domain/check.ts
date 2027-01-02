// What `lease check` makes of what was found: each thing that is wrong, by a code of a closed list.
import type { Name } from '../../shared/domain/texts.ts';
import type { Fault, Trouble } from '../../talk/offers.ts';
import type { FaultForm } from '../../telling/offers.ts';

export const WRONG = [
  'not-installed', 'program-incomplete', 'settings-wrong', 'receiver-service-absent', 'receiver-service-stopped', 'queue-service-absent', 'queue-service-stopped',
  'receiver-silent', 'receiver-cannot-begin', 'receiver-other-version', 'key-absent', 'key-open-to-others', 'key-wrong', 'key-unread', 'key-refused', 'other-name', 'too-far-apart',
  'queue-silent', 'keys-open-to-others', 'computer-key-unusable', 'could-not-ask', 'fault-inside',
] as const;
export type WrongCode = (typeof WRONG)[number];
/** `of`: the field of `computer.json`, the computer whose key it is, or the number of the job that meets the fault. */
export type Wrong = { readonly code: WrongCode; readonly of: Name | null };
/** Why the queue cannot use the key file of a computer. */
export type Unusable = 'open-to-others' | 'not-32-bytes' | 'same-as-another' | 'unread';
export type ComputerKey = { readonly name: Name; readonly usable: boolean; readonly why: Unusable | null };

export type Service = 'runs' | 'stopped' | 'absent' | 'could not ask';
/** `nobody`: no receiver is there, and none was started to find out. */
export type Receiver = 'nobody' | 'silent' | 'cannot-begin' | { readonly version: Name | null; readonly trouble: Trouble | null; readonly queue: 'answers' | 'silent' | null };
export type Found = {
  readonly version: Name | null; readonly laid: 'whole' | 'absent' | 'incomplete' | 'could not ask';
  readonly faults: readonly Fault[];
  /** What the line here, and the queue that this computer may pause, met of Engine Room itself. */
  readonly inside: readonly FaultForm[];
  /** Nothing: this computer asks no queue. */
  readonly asks: { readonly key: 'right' | 'absent' | 'open-to-others' | 'no-key' | 'could not ask' } | null;
  /** Nothing where no such service belongs. */
  readonly services: { readonly receiver: Service | null; readonly queue: Service | null };
  readonly receiver: Receiver;
  /** Nothing where this computer keeps no queue. */
  readonly keeps: { readonly answers: boolean; readonly computers: readonly ComputerKey[] | 'open-to-others' | 'could not ask' } | null;
};

const KEY = { absent: 'key-absent', 'open-to-others': 'key-open-to-others', 'no-key': 'key-wrong', 'could not ask': 'key-unread' } as const;

export function judged({ version, laid, faults, asks, services, receiver, keeps, inside }: Found): readonly Wrong[] {
  const all: Wrong[] = [];
  const add = (code: WrongCode, of: Name | null = null) => { if (!all.some((one) => one.code === code && one.of === of)) all.push({ code, of }); };
  if (laid === 'absent') add('not-installed');
  if (laid === 'incomplete') add('program-incomplete');
  if (laid === 'could not ask') add('could-not-ask');
  for (const { field } of faults) add('settings-wrong', field);
  for (const which of ['receiver', 'queue'] as const) {
    const is = services[which];
    if (is === 'absent' || is === 'stopped') add(`${which}-service-${is}`);
    if (is === 'could not ask') add('could-not-ask');
  }
  if (asks && asks.key !== 'right') add(KEY[asks.key]);
  if (receiver === 'silent' || (receiver === 'nobody' && asks)) add('receiver-silent');
  else if (receiver === 'cannot-begin') add('receiver-cannot-begin');
  else if (typeof receiver === 'object') {
    if (version !== null && receiver.version !== null && receiver.version !== version) add('receiver-other-version');
    if (receiver.trouble) add(receiver.trouble);
    else if (receiver.queue === 'silent') add('queue-silent');
  }
  if (keeps) {
    if (!keeps.answers) add('queue-silent');
    if (keeps.computers === 'open-to-others') add('keys-open-to-others');
    else if (keeps.computers === 'could not ask') add('could-not-ask');
    else for (const { name, usable } of keeps.computers) if (!usable) add('computer-key-unusable', name);
  }
  for (const { job } of inside) add('fault-inside', job === null ? null : `${job}` as Name);
  return all;
}
