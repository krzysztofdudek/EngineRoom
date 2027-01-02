// Every sentence by its code, with the names and numbers that it needs. src/words/sentences/ makes the lines.
import type { Found, MayGo, Note, Picture, Refused, Stays, Step, System } from '../../code/offers.ts';
import type { LastResort } from '../../line/offers.ts';
import type { Kept, Noted } from '../../guard/offers.ts';
import type { KeptFrom, OfShare } from '../../shared/domain/noted.ts';
import type { FileName, Name, WholePath } from '../../shared/domain/texts.ts';
import type { Kind } from '../../shared/domain/ways.ts';
import type { CannotBegin, Fault, KeptFor, Over, OwnJob, Reason, Refusal, State, Trouble, Was } from '../../talk/offers.ts';
import type { FaultForm, NotSet, RentForm, SettingForm, SettingId, SettingsForm, Status, TriedForm, WhyFixed, WhyIdle } from '../../telling/offers.ts';
import type { Report } from './report.ts';
import type { ComputerKey, Wrong } from './check.ts';
import type { OfQueue } from './computers.ts';
import type { Later, WrongWords } from './typed.ts';

type Of<W extends State['what']> = Extract<State, { what: W }>;
/** What this computer is, as far as a sentence speaks of it. `lone`: no other computer is in its queue. */
export type Mine = { readonly name: Name | null; readonly lone: boolean; readonly system: 'linux' | 'macos'; /** The file with its key, as somebody would type it. */ readonly key: string | null };

/** Why nobody keeps the line of this computer. */
export type NoLine = 'no-answer' | 'not-kept' | Extract<CannotBegin['why'], 'newer-state' | 'unread-state' | 'no-services'>;

/** What a check found, as far as a sentence speaks of it. */
export type Looked = {
  readonly form: { readonly version: Name | null; readonly receiver_version: Name | null; readonly whole: boolean; readonly wrong: readonly Wrong[]; readonly computers: readonly ComputerKey[] | null; readonly faults?: readonly FaultForm[] };
  readonly faults: readonly Fault[]; readonly number: number | null; readonly unaddressed: boolean; readonly queue: OfQueue | null; readonly now: number;
};

export type LeaveWhy = 'no-queue' | 'keeps-none' | 'file' | 'not-kept' | 'has-jobs' | 'still-there' | 'not-heard-yet' | 'keeps-queue';
/** `now` is the moment of the sentence, so that it can leave out the day. */
export type Says =
  /** What a job is, before it is handed in. */
  /** `behind_folder`: nobody knows under which name to look, because `origin` is a folder. Without `prepared` it runs in the folder of the person. */
  | { readonly say: 'no-settings'; readonly project: Name; readonly prepared: Prepared | null; readonly behind_folder: boolean }
  | { readonly say: 'no-such-command'; readonly project: Name; readonly prepared: Prepared }
  | { readonly say: 'stays'; readonly stays: Stays | null; readonly project: Name; readonly repository: string | null; readonly mine: Mine }
  | { readonly say: 'refused'; readonly why: Refused; readonly mine: Mine; readonly project: Name | null }
  /** `--clean` for a job that has no copy. */
  | { readonly say: 'clean-in-folder' }
  | { readonly say: 'says-not-what' }
  /** Something in `computer.json` that does not count. */
  | { readonly say: 'wrong-setting'; readonly fault: Fault }
  /** Another project is looked through or packed on this computer, and that one comes first. */
  | { readonly say: 'looks-later' }
  /** For so long nothing was handed in, and this is what the computer does. */
  | { readonly say: 'not-handed-in'; readonly step: Step; readonly minutes: number }
  /** The same with `--now`, which gives up then. */
  | { readonly say: 'not-now-here'; readonly step: Step; readonly minutes: number }
  /** What the picture is not. */
  | { readonly say: 'note'; readonly note: Note }
  /** Waiting. */
  | { readonly say: 'handed-in'; readonly number: Name }
  | { readonly say: 'stands'; readonly state: Of<'waits'> | Of<'given'> | Of<'begun'> | Of<'back'>; readonly now: number }
  /** `reason`: the one of all of them that ends first. */
  | { readonly say: 'waits-for'; readonly state: Of<'waits'>; readonly reason: Reason | null; readonly now: number }
  /** No computer with its system is on, and one of the other system is free for it. */
  | { readonly say: 'other-system'; readonly number: Name; readonly system: System; readonly on: Name; readonly has: 'linux' | 'macos'; /** The project whose settings name the system. `null`: it was typed. */ readonly settings: Name | null }
  /** The queue has refused its code. */
  | { readonly say: 'code-stays'; readonly number: Name; readonly stays: NonNullable<Of<'waits'>['stays']> }
  | { readonly say: 'own-line'; readonly number: Name }
  | { readonly say: 'queue-silent'; readonly number: Name | null; readonly system: System | null; readonly runs_on: Name | null; readonly here: Name | null }
  /** What somebody has to mend before the queue lets this computer in. */
  | { readonly say: 'queue-trouble'; readonly trouble: Trouble; readonly here: Name | null; readonly key: string | null }
  | { readonly say: 'queue-answers' }
  /** The job runs elsewhere, and nothing can come from there. */
  | { readonly say: 'output-late'; readonly number: Name }
  | { readonly say: 'an-hour'; readonly number: Name | null }
  | { readonly say: 'cut'; readonly number: Name }
  | { readonly say: 'cut-early' | 'cut-between' | 'cut-tied' }
  /** The run. */
  /** `own`: in the line of this computer, because the queue does not answer. */
  | { readonly say: 'runs'; readonly number: Name; readonly code: Was | null; readonly now: number; readonly own: boolean; /** Where, for a job with a way for each system. */ readonly there?: { readonly on: Name; readonly system: Kind }; /** So many of them run, each for itself. */ readonly shares?: number }
  /** What one share has printed follows. */
  | { readonly say: 'share' } & OfShare
  | { readonly say: 'runs-in-folder'; readonly number: Name; readonly card: { readonly area: Name | null; readonly project: Name } | null }
  | { readonly say: 'fewer-cores'; readonly number: Name; readonly fewer: NonNullable<Of<'begun'>['fewer']>; readonly on: Name | null }
  /** It began on folders that an earlier job has left in its copy. */
  | { readonly say: 'began-on-kept'; readonly number: Name; readonly on: Name | null; readonly kept: KeptFrom }
  /** It was asked to begin clean, and nobody where it runs knows that word. */
  | { readonly say: 'not-clean'; readonly number: Name; readonly on: Name | null }
  | { readonly say: 'usual-size'; readonly number: Name; readonly smaller: NonNullable<Of<'begun'>['smaller']> }
  /** The files are others than when the command was typed. */
  | { readonly say: 'files-changed' }
  | { readonly say: 'runs-again'; readonly number: Name }
  | { readonly say: 'without-its-pair'; readonly number: Name; readonly of: Name; readonly on: Name | null; /** Where the other one ran. */ readonly was_on: Name | null }
  | { readonly say: 'back'; readonly state: Of<'back'>; readonly prepare: string | null }
  /** Another job has done the same, or still does. */
  | { readonly say: 'same'; readonly state: Of<'same'>; readonly now: number }
  | { readonly say: 'older-runs'; readonly of: Name }
  /** Its end. */
  | { readonly say: 'not-found'; readonly program: string; readonly lone: boolean }
  | { readonly say: 'files'; readonly folder: WholePath }
  | { readonly say: 'files-left'; readonly number: Name; readonly why: 'too-large' | 'no-room'; readonly on: Name | null; /** Only those of some shares. */ readonly some?: true }
  /** The end of the output, or some of the files, is not here, and nothing else says so. */
  | { readonly say: 'lacks'; readonly what: 'output' | 'files'; readonly on: Name | null }
  /** Somebody had the system of `on` hold it still, or that of this computer when it is nothing. */
  | { readonly say: 'had-company' }
  | { readonly say: 'stood-still'; readonly seconds: number; readonly on: Name | null }
  | { readonly say: 'red-elsewhere'; readonly on: Name }
  | { readonly say: 'too-long'; readonly minutes: number | null }
  | { readonly say: 'hung'; readonly minutes: number | null }
  /** The command was ended, and not what it had begun in a container that was there already. */
  | { readonly say: 'goes-on-inside' }
  | { readonly say: 'no-door' }
  /** That computer had hardly any memory and disk left, and this job held the most. */
  | { readonly say: 'last-resort'; readonly on: Name | null; readonly its: LastResort }
  /** The disk that keeps its output is almost full: that of `on`, of this computer when it is nothing, or of the queue. */
  | { readonly say: 'full-disk'; readonly of: 'queue' | { readonly on: Name | null } }
  /** `red`: the command came to its own end and failed. `in_order`: nothing was noted on its computer meanwhile, so the cause is in the job. */
  | { readonly say: 'over'; readonly over: Over; readonly red: boolean; readonly in_order: boolean }
  | { readonly say: 'withdrawn' }
  | { readonly say: 'replaced'; readonly by: Name | null }
  | { readonly say: 'not-now'; readonly number: Name; /** What keeps the job out, where whoever typed it can change that. */ readonly reasons: readonly Reason[]; readonly now: number }
  | { readonly say: 'did-not-run'; readonly over: Over; readonly now: number }
  /** Nobody keeps the line, not even this computer, so the command runs in the folder at once. */
  | { readonly say: 'no-line'; readonly why: NoLine }
  | { readonly say: 'not-started'; readonly program: string }
  /** What somebody asked for. */
  | { readonly say: 'cancelled'; readonly number: Name }
  | { readonly say: 'is-first'; readonly number: Name }
  /** `of` is nothing on a computer without a name. `runs`: so many jobs run there, when that is known. */
  | { readonly say: 'is-out'; readonly of: readonly (Name | null)[]; readonly until: number | null; readonly because: Name | null; readonly runs: number | null; /** The queue does not answer, and hears it when it is back. */ readonly later: boolean }
  | { readonly say: 'is-in'; readonly of: readonly (Name | null)[]; readonly still: boolean; readonly later: boolean }
  | { readonly say: 'out-or-in-unsure' }
  /** `form`: how the queue stands after it, or nothing when that did not come in time. */
  | { readonly say: 'is-paused'; /** The end and the reason that were typed. */ readonly until: number | null; readonly because: Name | null; readonly form: Status | null; readonly now: number }
  | { readonly say: 'goes-on'; readonly form: Status | null }
  /** `of`: all that share the processor. `is`: nothing when the word is over. */
  | { readonly say: 'has-mode'; readonly of: readonly (Name | null)[]; readonly is: 'full' | 'shared' | null; /** The end that was typed. */ readonly until: number | null; readonly form: Status | null; readonly now: number }
  /** `instead`: the project whose place it has taken, without a name when whoever asks may not see it. */
  | { readonly say: 'goes-first'; readonly project: Name; readonly ends: boolean; /** The end that was typed. */ readonly until: number | null; readonly instead?: Name | null | undefined; readonly form: Status | null; readonly now: number }
  /** `here`: this computer has left itself. `later`: its queue did not answer. `whom`: the computers whose pause has ended with that. */
  | { readonly say: 'has-left'; readonly of: Name | null; readonly here: boolean; readonly later: boolean; readonly whom: readonly (Name | null)[] }
  /** `no-queue`: this computer is in none. `keeps-none`: none is kept here. `file`: the queue has let go of it, and `computer.json` still names the queue. */
  | { readonly say: 'has-not-left'; readonly of: Name | null; readonly here: boolean; readonly why: LeaveWhy; readonly jobs: number }
  | { readonly say: 'only-itself'; readonly here: Name | null; readonly of: Name | null }
  | { readonly say: 'only-queue-steers' }
  /** `of`: the computers that it keeps off, without a name for one that whoever asks may not see. `named`: what was typed. */
  | { readonly say: 'keeps-off'; readonly of: readonly (Name | null)[]; readonly named: Name; readonly project: Name; /** `null`: it keeps off no more. */ readonly until: number | null; readonly because: Name | null; readonly form: Status | null; readonly now: number }
  | { readonly say: 'no-other-computer'; readonly project: Name; readonly until: number; readonly now: number }
  | { readonly say: 'only-own-projects'; readonly project: Name }
  /** `kept`: whether a receiver has the job that this command handed in. `perhaps`: it was said and no answer came. Nothing when it was no job. */
  | { readonly say: 'not-done'; readonly why: Refusal; readonly number: Name | null; readonly kept: boolean | 'perhaps' | null; readonly now: number }
  /** `order`: something else than a job was asked, and nobody has heard it. */
  | { readonly say: 'no-receiver'; readonly number: Name | null; readonly asked: 'job' | 'order'; readonly kept: boolean | 'perhaps' }
  /** An order was said, and no answer came. `look`: the command that shows how it stands. */
  | { readonly say: 'order-unsure'; readonly silent: 'receiver' | 'queue'; readonly look: 'status' | 'rent' | 'guard' }
  /** `session`: the conversation of whoever asks. `project`: that of the folder, when it is known. */
  | { readonly say: 'status-short'; readonly form: Status; readonly own: readonly OwnJob[]; readonly session: string | null; readonly project: Name | null; readonly now: number; readonly trouble: Trouble | null; readonly faults: readonly Fault[]; readonly waits: boolean; readonly here: Name | null; readonly key: string | null }
  | { readonly say: 'status'; readonly form: Status; /** What was typed on this computer. */ readonly own: readonly OwnJob[]; readonly lone: boolean; readonly now: number; readonly trouble: Trouble | null; readonly faults: readonly Fault[]; readonly waits: boolean; readonly keptFor: readonly KeptFor[]; readonly here: Name | null; readonly key: string | null }
  | { readonly say: 'guard'; readonly kept: Kept; readonly now: number }
  /** Goes into the output of the command that is ended. */
  | { readonly say: 'guard-ended'; readonly noted: Noted }
  | { readonly say: 'guard-not-kept' }
  | { readonly say: 'rented'; readonly form: RentForm; readonly now: number }
  | { readonly say: 'rent-limit'; readonly rented: NonNullable<RentForm['rented']> }
  | { readonly say: 'rent-on'; readonly until: number | null }
  | { readonly say: 'rent-size'; readonly most: number; readonly rented: NonNullable<RentForm['rented']> }
  /** `now`: what was rented goes at once. */
  | { readonly say: 'rent-off'; readonly now: boolean; /** Those of which the service has not said that they are gone. */ readonly there: readonly Name[] }
  /** `off`: what was ordered was `off`, and whether with `--now`. */
  | { readonly say: 'rent-not-kept'; readonly off: 'now' | 'later' | null }
  | { readonly say: 'rent-not-written'; readonly why: 'computers-not-there' | 'computers-unread' | 'computers-not-written' }
  /** One text of a setting, for a program. `why`: why it cannot be changed. */
  | { readonly say: 'setting-words'; readonly id: Name | SettingId; readonly part: 'label' | 'says' | 'why'; readonly why: WhyFixed | null; /** An older queue does not say it. */ readonly idle_for?: WhyIdle | undefined }
  | { readonly say: 'setting-choice'; readonly id: Name | SettingId; readonly value: string }
  | { readonly say: 'settings'; readonly form: SettingsForm; readonly now: number }
  | { readonly say: 'no-settings-here' }
  | { readonly say: 'setting-set'; readonly setting: SettingForm; readonly now: number }
  | { readonly say: 'setting-tried'; readonly tried: TriedForm; readonly now: number }
  /** `setting`: how it stands, when whoever asks may see it. `lacks`: what is too old. */
  | { readonly say: 'setting-not-set'; readonly why: NotSet; /** `since`: the version that first took such a change. */ readonly ids: readonly (Name | SettingId)[]; readonly since: string; readonly of: Name | null; readonly setting: SettingForm | null; readonly lacks: 'queue' | 'receiver' | null; readonly now: number }
  | { readonly say: 'rent-alone' | 'only-queue-rents' | 'asks-key' }
  | { readonly say: 'no-key'; readonly why: 'nobody' | 'no-key' | 'cut' }
  | { readonly say: 'wrong-words'; readonly wrong: WrongWords }
  | { readonly say: 'result-not-put'; readonly file: WholePath }
  | { readonly say: 'report'; readonly report: Report; readonly days: number; readonly project: Name | null; readonly now: number }
  | { readonly say: 'format'; readonly lone: boolean }
  | { readonly say: 'tried'; readonly found: Found; readonly may_go: MayGo; /** The computers in the queue, when that is known. */ readonly knows: readonly Name[] | null; readonly mine: Mine }
  | { readonly say: 'help'; readonly lone: boolean }
  /** `silent`: the queue does not answer. */
  | { readonly say: 'agents'; readonly lone: boolean; readonly silent: boolean }
  | { readonly say: 'session'; readonly lone: boolean; readonly silent: boolean }
  | { readonly say: 'trust' }
  | { readonly say: 'fault' }
  /** What `lease check` found. `number` is that of the program of the receiver. */
  | { readonly say: 'check'; readonly checked: Looked }
  | { readonly say: 'later'; readonly word: Later };

/** How the copy gets what the project needs. `lock` is the file that says so. */
export type Prepared = { readonly how: 'packages'; /** What a rented computer does instead, when the card lets the job go to one. */ readonly there: null | 'never' | { readonly with: string } } | { readonly how: 'lock'; readonly lock: FileName; readonly with: string } | { readonly how: 'as-others' } | { readonly how: 'not' };

/** What the copy of a job is made ready with, for the line about a command that no settings name. */
export function preparedWith({ settings, job, made_there, to_rented }: Found, picture: Picture): Prepared {
  if (picture.packages !== null) return { how: 'packages', there: to_rented === 'packages' ? 'never' : made_there && picture.may_go !== 'home' && picture.may_go.rented ? { with: made_there.prepare.text } : null };
  if (!job.prepare) return { how: 'not' };
  const [lock] = job.prepare.again_for;
  return settings === null && lock ? { how: 'lock', lock, with: job.prepare.text } : { how: 'as-others' };
}
