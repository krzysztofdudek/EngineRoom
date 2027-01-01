// One job, from the answer to `ask` to its last file.
import { HAS_MOST, mayGo, type By, type Calls, type End, type Files, type From, type Job, type NotReady } from '../../passage/offers.ts';
import { written, type Noted } from '../../shared/domain/noted.ts';
import type { Bytes, ContainerNumber } from '../../shared/domain/texts.ts';
import { volumesIn } from '../../shared/domain/volumes.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { preparedWith } from '../domain/prepared.ts';
import { after, firstOf, type Came, type Following, type Step } from '../domain/steps.ts';
import { variablesOf, wordsOf, type Variables } from '../domain/variables.ts';
import type { Copy, Goes, Laid, NotLaid, Taken } from '../ports/copy.ts';
import type { Docker } from '../ports/docker.ts';
import type { Command, Programs, Started } from '../ports/programs.ts';
import { endAll } from './ending.ts';
import { linkOf, type Link, type Told } from './link.ts';
import { recordOf } from './record.ts';
import { bell, within } from './waits.ts';

export type Around = {
  readonly clock: Clock; readonly copy: Copy; readonly programs: Programs; readonly docker: Docker;
  /** The variables that this worker was started with, the home of its account, and the version of the Node that jobs use. */
  readonly own: Variables; readonly home: string; readonly node: string;
  /** So many bytes of output may wait for the receiver. Then the job waits. */
  readonly holds: number;
  /** Hangs the door of this run. */
  readonly door: (comes: (end: End) => void) => Promise<(() => void) | 'could not ask'>;
};

const EVERY = 5_000;
const AGAIN = 1_000;
/** A worker that nobody asks waits so much longer than its job may take. */
const ALONE = 600_000;
/** Below the most bytes of a report, with room for its JSON. */
const PIECE = 60_000;
/** So long the output may stay open after a program has ended, first by itself and then after all that it left behind was ended. */
const [LETS_GO, LETS_GO_ENDED] = [700, 2_000];
/** What a shell says of a program that was asked to end. */
const ASKED_TO_END = 143;
const LINE_MOST = 2_000;
/** So long a job that names Docker waits until its door carries a word, and so often it asks. A Docker that hangs holds the last question a few seconds longer. */
const [CARRIES_MOST, CARRIES_AGAIN] = [10_000, 250];

export async function work(first: { readonly end: End; readonly calls: Calls }, asked: Job, around: Around): Promise<void> {
  // Its copy is of no use to anybody else, and Docker knows a copy by its name.
  let job: Job = asked.leaves_nothing && asked.copy !== null ? { ...asked, copy: asked.run } : asked;
  const { clock, copy, programs, docker } = around;
  /** Rings when there is something to report or to hear. */
  const news = bell();
  const record = recordOf(programs, clock, around.holds, news.ring);
  const link: Link = linkOf(first, job.run, {
    clock, alone: job.seconds * 1_000 + ALONE, goesOn: record.heard,
    // What lies half here is laid anew the next time.
    told() { copy.stop(); news.ring(); },
  });
  let shut: (() => void) | 'could not ask' = 'could not ask';
  const containers: ContainerNumber[] = [];
  /** What the steps leave for each other. */
  let tmp = '';
  let folder: string | undefined = job.copy === null ? job.folder : undefined;
  /** A project is prepared in the root of its copy, wherever in it the command runs: the next job may stand elsewhere. */
  let root = folder;
  /** What was found in the copy, until it is said. */
  let found: Noted | null = null;
  let processes: number | null = null;
  let door: string | undefined;
  let last: Started | undefined;
  /** What still runs although it was ended by force, or may not be ended. */
  let stays: readonly string[] = [];
  /** The program that ran when the job was told to end. */
  let cut: Started | undefined;
  let isCommand = false;
  /** How the command is over, until the receiver has heard it. All that was printed before goes first. */
  let stopped: { readonly by: By; readonly isNext: () => boolean } | undefined;
  let isStopped = false;
  const stops = (by: By) => { stopped = { by, isNext: record.mark() }; isStopped = true; news.ring(); };
  /** Whatever this job has begun in its copy has ended by itself, and a preparation without a fault. */
  let isRight = false;
  let exit = ASKED_TO_END;
  let files: readonly Files[] | 'too-large' | 'no-room' = [];
  let over = false;

  /** One line for each thing that the job does not say itself. The words before them come from `words`. */
  const names = (from: From, all: readonly string[]) => { for (const one of all) record.add(from, new TextEncoder().encode(`${one.replaceAll(/[\s\p{Cc}]+/gu, ' ').slice(0, LINE_MOST)}\n`)); };

  const notes = (noted: Noted) => record.add('programs', written(noted));

  /** Names a container, or tells how the command is over or what was printed, or says `nothing` when there is nothing else. */
  const report = () => link.say(async (calls) => {
    const number = containers[0];
    if (number) {
      const heard = await calls.report({ what: 'container', number });
      if (typeof heard !== 'string') containers.shift();
      return heard;
    }
    if (stopped?.isNext()) {
      const heard = await calls.report({ what: 'over', by: stopped.by });
      if (typeof heard !== 'string') stopped = undefined;
      return heard;
    }
    const piece = await record.next(PIECE);
    const heard = await calls.report(piece ? { what: 'printed', from: piece.from, at: piece.at, bytes: bytesOf(piece.bytes) } : { what: 'nothing' });
    if (typeof heard !== 'string' && piece) record.heard(piece.at + piece.bytes.length);
    return heard;
  });
  const owes = () => record.owes() || containers.length > 0 || stopped !== undefined;
  const flush = async () => { while (owes() && link.told() !== 'leave') await report(); };
  /** Goes on beside the steps, so that a silent job can be ended too. */
  async function reports(): Promise<void> {
    while (!over && link.told() !== 'leave') {
      if (!owes()) await within(clock, EVERY, news.next());
      if (!over) await report();
    }
  }

  async function runs(what: Command, at: string | undefined, processes: number | null, prepares: boolean): Promise<number | Told> {
    const one = await programs.start(what, at ?? tmp, variablesOf(job, { own: around.own, home: around.home, tmp }, processes, door), (from, bytes) => record.add(prepares ? 'prepare' : from, bytes), !prepares && job.measures);
    last = one;
    record.watch(one.reads);
    const heard = await Promise.race([one.exit, link.tells()]);
    if (typeof heard === 'string') { cut = one; return heard; }
    await within(clock, LETS_GO, one.silent);
    return heard;
  }
  /** Ends what the last program has left behind, and hears its last words. */
  async function clears(): Promise<'gone' | 'left'> {
    const how = await endAll(programs, clock);
    if (last) await within(clock, LETS_GO_ENDED, last.silent);
    return how;
  }
  /** Its containers write into the copy too, so they go first. A program that was cut can have left the folders that stay half changed. */
  async function givesBack(how: 'gone' | 'left'): Promise<'cleared' | 'could not ask'> {
    const cleared = job.docker || door !== undefined ? await docker.clear() : 'cleared';
    if (isRight && how === 'gone' && cleared === 'cleared' && job.copy !== null) await copy.back(job.copy);
    return cleared;
  }
  /**
   * Gathers what the receiver sends. When it breaks off, the call is said once more. It is taken only after the call, or nobody
   * could withdraw the job while a large repository is unpacked.
   */
  async function fetched(make: (calls: Calls) => ReturnType<Calls['fetch']>, take: () => Promise<Taken>): Promise<Came> {
    let isFull = false;
    const heard = await link.say(async (calls) => {
      const answer = await make(calls);
      if (typeof answer === 'string' || answer.do === 'leave') return answer;
      const how = await copy.gather(job.run, answer.bytes);
      isFull = how === 'no-room';
      return how === 'gone' ? how : answer;
    });
    if (heard === 'leave' || heard.do === 'leave') return 'leave';
    const how = isFull ? 'no-room' : await take();
    return how === 'taken' ? 'done' : { why: how };
  }
  const laid = (how: Laid | NotLaid): Came => {
    if (typeof how === 'string') return { why: how };
    root = how.folder;
    found = how.kept ? { note: 'kept', ...how.kept } : job.clean ? { note: 'clean' } : null;
    isRight = job.prepare === null;
    folder = job.folder === '' ? how.folder : `${how.folder}/${job.folder}`;
    return 'done';
  };

  /** A program that finds nobody behind its door ends red, and that says nothing of the job. */
  async function reachesDocker(): Promise<Came> {
    if (!job.docker || door === undefined) return 'done';
    const until = clock.awake() + CARRIES_MOST;
    while (!await docker.carries()) {
      const told = link.told();
      if (told) return told;
      if (clock.awake() >= until) return { why: 'no-docker' };
      await within(clock, CARRIES_AGAIN, link.tells());
    }
    return 'done';
  }

  const DOES: Readonly<Record<Step, () => Promise<Came>>> = {
    async docker() {
      return await docker.starts(job.run) === 'yes' ? 'done' : { why: 'no-docker' };
    },
    // Only now nobody else has the copy, and its door and its containers are this job's. Nobody has to name Docker to use it. Where
    // there is none, a job that has not named it runs without a door.
    async door() {
      const isInFolder = job.copy === null;
      const chooses = isInFolder || !job.docker;
      const folders = { copy: job.copy === null ? null : copy.where(job.copy), folder: isInFolder ? job.folder : null, tmp };
      const hung = await docker.door(job.run, folders, { volumes: volumesIn(job.variables), stay: !job.leaves_nothing }, (number) => { containers.push(number); news.ring(); }, chooses ? variablesOf(job, { own: around.own, home: around.home, tmp }, null) : undefined);
      if (hung === 'no door') { if (isInFolder) names('prepare', ['no-door']); return 'done'; }
      if (hung === 'could not ask') return job.docker ? { why: 'no-docker' } : 'done';
      door = hung.path;
      // Nothing comes through it before the next step. A copy without a door is not noted, or its end would wait for a Docker that is not there.
      if (job.copy !== null && await copy.mayHaveContainers(job.copy) === 'no-room') return { why: 'no-room' };
      if (await copy.notesDoor(job.run, { copy: job.copy, folder: isInFolder ? job.folder : null }) === 'no-room') return { why: 'no-room' };
      return reachesDocker();
    },
    async code() {
      const { code } = job;
      return code ? fetched(async (calls) => calls.fetch({ what: 'code', has: await copy.has(code.store, HAS_MOST) }), () => copy.take(job.run, code)) : 'done';
    },
    async packages() {
      const { packages } = job;
      return packages && !await copy.hasPackages(packages) ? fetched((calls) => calls.fetch({ what: 'packages' }), () => copy.takePackages(job.run, packages)) : 'done';
    },
    async lay() {
      if (!job.code || job.copy === null) return 'done';
      const what = { code: job.code, packages: job.packages, keep: job.keep, tmp, prepares: job.prepare !== null, ...job.clean && { clean: job.clean } };
      const lies = await copy.lay(job.copy, what);
      // A container of an earlier job may have left files there that this account cannot delete.
      const again = lies === 'no-code' && job.docker && await docker.takeBack(copy.where(job.copy)) === 'done';
      return laid(again ? await copy.lay(job.copy, what) : lies);
    },
    async prepare() {
      const { prepare } = job;
      if (!prepare) return 'done';
      const wants = async (name: NonNullable<Job['copy']>) => preparedWith(prepare, around.node, await copy.sums(name, prepare.again_for));
      if (job.copy !== null) {
        if (await copy.noted(job.copy) === await wants(job.copy)) { isRight = true; return 'done'; }
        if (await copy.note(job.copy, null) !== 'kept') return { why: 'no-room' };
        await copy.hands(job.copy, job.number);
      }
      const heard = await runs({ text: prepare.text }, root, null, true);
      if (typeof heard === 'string') return heard;
      await clears();
      if (heard !== 0) { await flush(); return { why: 'did-not-prepare', exit: heard }; }
      if (job.copy !== null && found?.note === 'kept') {
        const folders = await copy.holds(job.copy, found.folders);
        found = folders.length ? { ...found, folders } : null;
      }
      // Without room for the note the copy is ready all the same, and is only prepared again the next time.
      if (job.copy !== null) await copy.note(job.copy, await wants(job.copy));
      isRight = true;
      return 'done';
    },
    async place() {
      if (found) notes(found);
      found = null;
      await flush();
      const reaches = await reachesDocker();
      const told = link.told();
      if (told) return told;
      if (reaches !== 'done') return reaches;
      const heard = await link.say((calls) => calls.place({ ready: true }));
      if (heard === 'leave' || heard.do === 'leave') return 'leave';
      if (heard.do === 'wait') { await within(clock, AGAIN, link.tells()); return 'wait'; }
      if (heard.do === 'begin') processes = heard.processes;
      return 'done';
    },
    async command() {
      isCommand = true;
      isRight = false;
      if (job.copy !== null) await copy.hands(job.copy, job.number);
      const heard = await runs({ words: wordsOf(job, tmp) }, folder, processes, false);
      if (typeof heard === 'string') return heard;
      stops('itself');
      exit = heard;
      isRight = true;
      return 'done';
    },
    async clear() {
      if (cut) {
        const left = await programs.running();
        if (left !== 'could not ask') names('programs', left.map(({ command }) => command));
      }
      if (!isStopped) stops('cut');
      const how = await clears();
      if (how === 'left') { const left = await programs.running(); stays = left === 'could not ask' ? [] : left.map(({ command }) => command); }
      // A job that was withdrawn before its command began has no exit of its own, however its preparation ended.
      const heard = isCommand && cut && await within(clock, 0, cut.exit);
      if (typeof heard === 'number') exit = heard;
      await givesBack(how);
      return 'done';
    },
    async pack() {
      if (!job.bring.length || folder === undefined) return 'done';
      const packed = await copy.pack(job.run, { copy: job.copy, tmp }, job.bring);
      files = typeof packed === 'string' ? packed : mayGo(packed.files) ? packed.files : 'too-large';
      // The end of the run is told only when all is cleared up, and the next one could be typed meanwhile.
      if (files === 'too-large') notes({ note: files });
      if (typeof packed === 'string') return 'done';
      names('files', packed.behind);
      return 'done';
    },
    async ended() {
      // In a job that was told to end, a name says that something was cut. So it comes last, and only when nobody has told so.
      if (!link.told()) names('programs', stays);
      record.close();
      await flush();
      over = true;
      const heard = await link.say((calls) => calls.report({ what: 'ended', exit, files: typeof files === 'string' ? files : files.length }));
      return heard === 'leave' ? 'leave' : 'done';
    },
    async files() {
      let rest = typeof files === 'string' ? [] : files;
      while (rest.length) {
        let count = 0;
        const heard = await link.say((calls) => {
          count = calls.together(rest);
          const [first, ...also] = rest.slice(0, count) as [Files, ...Files[]];
          return calls.files(first, ...also);
        });
        if (heard === 'leave') return 'leave';
        rest = rest.slice(count);
      }
      return 'done';
    },
  };

  const began = await copy.begin(job.run, job.leaves_nothing);
  // Everything here goes by the name of the run. Whoever has it already is left alone, and for the receiver this run is lost.
  if (began === 'taken') { link.close(); return; }
  const reporting = reports();
  try {
    let next: Following = began === 'no-room' ? { tells: { why: began } } : firstOf(job);
    if (began !== 'no-room') {
      tmp = began.tmp;
      const picked = job.copy === null ? null : await copy.picks(job.copy);
      const bar: NotReady | null = picked === 'none' ? { why: 'no-room', taken: true } : picked === 'no-room' ? { why: 'no-room' } : null;
      job = { ...job, copy: bar ? null : picked as Job['copy'] };
      // It gives its place back, because nobody waits here with cores in hand.
      if (bar) next = { tells: bar };
      // The door hangs in the folder of the run, which is there only now.
      shut = await around.door(link.comes);
      await programs.begin(job.run, { copy: job.copy === null ? null : copy.where(job.copy), tmp });
    }
    while (typeof next === 'string' && next !== 'over') {
      const came: Came = await DOES[next]();
      next = after(job, next, link.told() ?? came);
    }
    if (typeof next === 'object') { const { tells } = next; await link.say((calls) => calls.place({ ready: false, ...tells })); }
  } finally {
    over = true;
    record.close();
    link.close();
    copy.stop();
    if (shut !== 'could not ask') shut();
    const cleared = await givesBack(await endAll(programs, clock));
    await reporting;
    // Docker has just been asked. When it said nothing, whoever clears next asks again.
    await copy.drop(job.run, goesWith(docker), async () => cleared === 'cleared' ? 'done' : cleared);
  }
  await copy.tidy(clock.now(), goesWith(docker), programs.shows, docker.ends, job.copy);
}

/** What goes with a copy that is deleted. */
const goesWith = (docker: Docker): Goes => async (folder, mayHaveContainers, isShut = false) => !mayHaveContainers ? 'done' : isShut ? docker.takeBack(folder) : docker.forget(folder);
/** Clears what workers have left that are gone. Whoever has started them asks for it, and no next job has to come first. */
export const clearing = ({ copy, docker, programs, clock }: Pick<Around, 'copy' | 'docker' | 'programs' | 'clock'>) => () => copy.clear(clock.now(), goesWith(docker), programs.shows, docker.ends);
/** Lets go of what nobody needs any more, also when no job ends for a while. */
export const tidying = ({ copy, docker, programs, clock }: Pick<Around, 'copy' | 'docker' | 'programs' | 'clock'>) => () => copy.tidy(clock.now(), goesWith(docker), programs.shows, docker.ends);

const bytesOf = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { yield bytes; } });
