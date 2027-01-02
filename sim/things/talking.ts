// Both ends in memory, for whoever builds one of them: a receiver that plays a script to a command, and a queue that only remembers.
import type { AtQueue, AtReceiver, FileUp, From, HandIn, HandUp, HowFar, KeptHere, Look, Order, Over, Printed, Refusal, RentOrder, SettingOrder, State, ToComputer } from '../../src/talk/offers.ts';
import { follows } from '../../src/talk/offers.ts';
import type { Bytes, Mark, Name } from '../../src/shared/domain/texts.ts';
import type { Clock } from './clock.ts';

export const encoded = (text: string) => new TextEncoder().encode(text);
/** It looks only at the last piece, as whoever keeps them may, and never at how many there should have been. */
export async function allOf({ size, pieces }: Bytes): Promise<Uint8Array | 'gone'> {
  const out = new Uint8Array(size);
  let at = 0;
  for await (const piece of pieces()) { if (piece === 'gone') return 'gone'; out.set(piece, at); at += piece.length; }
  return out.subarray(0, at);
}
/** Bytes that come in pieces of so many, and break off after `lacks` less than they should be. */
export const inPieces = (bytes: Uint8Array, piece = 1_000, lacks = 0): Bytes => ({
  size: bytes.length,
  async *pieces() {
    for (let at = 0; at < bytes.length - lacks; at += piece) yield bytes.slice(at, Math.min(at + piece, bytes.length - lacks));
    if (lacks) yield 'gone' as const;
  },
});

/** What an invented receiver says of each job, in its order. A number is a rest of so many milliseconds. */
export type Play = readonly (State | { readonly prints: string; readonly run: Mark } | Over | Refusal | number)[];
type Live = { state: State | undefined; over: Over | undefined; refusal: Refusal | undefined; readonly printed: { readonly run: Mark; readonly at: number; readonly bytes: Uint8Array }[]; changed: PromiseWithResolvers<void> };
export type Remembered = { readonly jobs: HandIn[]; readonly orders: Order[]; readonly rents: (RentOrder | null)[]; readonly settings: (SettingOrder | null)[]; readonly froms: (From | null)[]; handIns: number; readonly lives: Map<Mark, Live> };
/** Its jobs live on when a receiver is gone: give the same one to the next. */
export const receivingDisk = (): Remembered => ({ jobs: [], orders: [], rents: [], settings: [], froms: [], handIns: 0, lives: new Map() });

/** With `anew` it says all that was printed again, whatever the command has already, and in one piece. */
export function playing(clock: Clock, play: Play, disk: Remembered, number: Name | null, anew = false): AtReceiver {
  function begin(mark: Mark): Live {
    const live: Live = { state: undefined, over: undefined, refusal: undefined, printed: [], changed: Promise.withResolvers() };
    disk.lives.set(mark, live);
    const changes = () => { live.changed.resolve(); live.changed = Promise.withResolvers(); };
    void (async () => {
      for (const one of play) {
        if (typeof one === 'number') await clock.until(clock.now() + one);
        else if ('prints' in one) {
          const at = live.printed.reduce((sum, piece) => piece.run === one.run ? sum + piece.bytes.length : sum, 0);
          live.printed.push({ run: one.run, at, bytes: encoded(one.prints) });
          changes();
        } else {
          if ('refused' in one) live.refusal = one; else if (one.what === 'over') live.over = one; else live.state = one;
          changes();
          await clock.until(clock.now() + 1);
        }
      }
    })();
    return live;
  }
  return {
    async handIn(job) {
      disk.handIns += 1;
      if (!disk.jobs.some(({ mark }) => mark === job.mark)) disk.jobs.push(job);
      return { number };
    },
    async follow(which, from, says) {
      disk.froms.push(from);
      const job = disk.jobs.find(({ mark }) => 'number' in which ? which.number === number : which.mark === mark);
      if (!job) return { refused: 'unknown-job' };
      const live = disk.lives.get(job.mark) ?? begin(job.mark);
      let said: State | undefined;
      let next = 0;
      if (anew && from) {
        next = live.printed.length;
        const bytes = Uint8Array.from(live.printed.flatMap((piece) => piece.run === from.run ? [...piece.bytes] : []));
        if (await says({ what: 'printed', run: from.run, from: 'out', at: 0, bytes }) === 'gone') return;
      }
      for (;;) {
        const changed = live.changed.promise;
        if (live.state && live.state !== said) { said = live.state; if (await says(said) === 'gone') return; }
        for (; next < live.printed.length; next += 1) {
          const { run, at, bytes } = live.printed[next] as Live['printed'][number];
          const skip = from?.run === run ? Math.min(bytes.length, Math.max(0, from.at - at)) : 0;
          if (skip < bytes.length && await says({ what: 'printed', run, from: 'out', at: at + skip, bytes: bytes.subarray(skip) }) === 'gone') return;
        }
        if (live.refusal) return live.refusal;
        if (live.over && live.state === said) { await says(live.over); return; }
        if (live.state === said) await changed;
      }
    },
    async order(order) { disk.orders.push(order); return 'done'; },
    async settings(order) { disk.settings.push(order); return { form: encoded('{"form":1}') }; },
    async rent(order) { disk.rents.push(order); return { form: encoded('{"form":1}') }; },
    status: async () => ({ form: encoded('{"form":1}'), own: number ? disk.jobs.map(({ typed: { whole, folder, session, title } }) => ({ number, state: 'runs' as const, whole, folder, run: null, session, title })) : [], trouble: null, waits_to_change: false }),
    report: async (since) => ({ form: encoded(`{"form":1,"since":${since}}`) }),
    guard: async () => ({ form: encoded('{"form":1}') }),
    red: async () => ({ refused: 'other' }), guardEnded: async () => ({ refused: 'other' }), makeWay: async () => ({ refused: 'other' }),
  };
}

/** What a command hears, one after the other, with what was printed as one text for each run. */
export function hearing() {
  const said: (KeptHere | State | Printed)[] = [];
  return {
    said,
    hears: (one: KeptHere | State | Printed) => { said.push(one); },
    states: () => said.flatMap((one) => one.what === 'printed' || one.what === 'kept' ? [] : [one.what]),
    text: (run: Mark) => said.flatMap((one) => one.what === 'printed' && one.run === run ? [new TextDecoder().decode(one.bytes)] : []).join(''),
  };
}

/** What a command heard of a job that ran, and no good one ever says. Its exit tells nothing of it, so a run with 0 can hide it. */
export function oddIn(over: unknown, said: readonly (KeptHere | State | Printed)[]): readonly string[] {
  if (typeof over !== 'object' || !over || !('how' in over) || over.how !== 'ran') return [];
  const { lacks, files, still_seconds } = over as Over;
  return [
    ...lacks ? [`not all of its ${lacks} came`] : [], ...files && 'left' in files ? ['its files stayed away'] : [], ...still_seconds ? [`it stood still for ${still_seconds} s`] : [],
    ...said.flatMap((one) => one.what === 'back' ? ['it went back into the queue'] : one.what === 'output' && !one.comes ? ['its output did not come for a while'] : one.what === 'queue' && !one.answers ? ['the queue did not answer'] : []),
  ];
}

/** What a run has really printed, wherever it ran. */
export type ReallyPrinted = readonly { readonly from: string; readonly bytes: Uint8Array }[];
/** Where the output that a command got is another one than what its job printed. `whole`: nothing may be missing at the end either. */
export function strayIn(said: readonly (KeptHere | State | Printed)[], really: (run: Mark) => ReallyPrinted | undefined, whole: boolean): readonly string[] {
  const pieces = said.filter((one): one is Printed => one.what === 'printed');
  return [...new Set(pieces.map(({ run }) => run))].flatMap((run, nth, runs) => {
    const printed = really(run) ?? [];
    const froms = [...new Set(printed.map(({ from }) => from))];
    const [bytesOf, origin] = [Buffer.concat(printed.map(({ bytes }) => bytes)), Buffer.concat(printed.map(({ from, bytes }) => Buffer.alloc(bytes.length, froms.indexOf(from))))];
    let next = 0;
    for (const { from, at, bytes } of pieces.filter((one) => one.run === run)) {
      if (at < next) return [`byte ${at} of its output came twice`];
      if (at > next && whole) return [`byte ${next} of its output did not come`];
      const [its, end] = [froms.indexOf(from), at + bytes.length];
      // Nearly always all of it is right, and there can be much of it.
      const isRight = bytesOf.subarray(at, end).equals(bytes) && origin.subarray(at, end).equals(Buffer.alloc(bytes.length, its));
      const wrong = isRight ? -1 : bytes.findIndex((byte, index) => bytesOf[at + index] !== byte || origin[at + index] !== its);
      if (wrong >= 0) return [`byte ${at + wrong} of its output is not what the job printed there`];
      next = at + bytes.length;
    }
    return whole && nth === runs.length - 1 && next < bytesOf.length ? [`byte ${next} of its output did not come`] : [];
  });
}

/** A queue that keeps what it hears and says what it was told to. It decides nothing. */
export function rememberingQueue() {
  const kept = {
    rents: [] as (RentOrder | null)[],
    settings: [] as (SettingOrder | null)[],
    looks: [] as { readonly from: Name; readonly look: Look }[], jobs: new Map<Mark, HandUp>(), code: new Map<string, Uint8Array>(), output: new Map<Mark, Uint8Array>(),
    files: new Map<string, { readonly file: FileUp; readonly bytes: Uint8Array }>(), orders: [] as Order[], half: 0,
    /** What each computer has to know now. */
    standing: new Map<Name, readonly ToComputer[]>(), ended: new Map<Mark, number>(),
    howFar: { changes: null, highest: null, nobody_after: null } as HowFar,
  };
  const NOT_THERE: Refusal = { refused: 'not-there' };
  const whole = async (bytes: Bytes) => { const all = await allOf(bytes); if (all === 'gone') kept.half += 1; return all; };
  const answers: AtQueue = {
    async said(from, look) { kept.looks.push({ from, look }); return 'kept'; },
    standing: async (from) => kept.standing.get(from) ?? [],
    neighbours: () => [],
    howFar: () => kept.howFar,
    async handIn(_, job) { if (!kept.jobs.has(job.asks.mark)) kept.jobs.set(job.asks.mark, job); return { number: '412' as Name, wants: job.work ? ['code'] : [], has: [] }; },
    work: async (_, mark) => kept.jobs.get(mark)?.work ?? { refused: 'unknown-job' },
    async codeUp(_, { mark, what }, bytes) { const all = await whole(bytes); if (all !== 'gone') kept.code.set(`${mark} ${what}`, all); return 'kept'; },
    async codeDown(_, { mark, what }) { const code = kept.code.get(`${mark} ${what}`); return code ? { bytes: inPieces(code) } : NOT_THERE; },
    async outputUp(_, { run, at }, bytes) {
      const before = kept.output.get(run) ?? new Uint8Array(0);
      const fresh = follows(before.length, at, bytes.length);
      if (fresh !== 'gap') kept.output.set(run, Uint8Array.from([...before, ...bytes.subarray(fresh.skip)]));
      return { at: kept.output.get(run)?.length ?? 0 };
    },
    async outputDown(_, { run, at }) {
      const all = kept.output.get(run) ?? new Uint8Array(0);
      if (at < all.length) return { what: 'printed', run, from: 'out', at, bytes: all.subarray(at) };
      return kept.ended.get(run) === all.length ? { what: 'end', printed: all.length, files: { count: kept.files.size } } : { what: 'nothing yet' };
    },
    async fileUp(_, file, bytes) { const all = await whole(bytes); if (all !== 'gone') kept.files.set(`${file.run} ${file.nth}`, { file, bytes: all }); return 'kept'; },
    async fileDown(_, { run, nth }) { const one = kept.files.get(`${run} ${nth}`); return one ? { file: one.file, bytes: inPieces(one.bytes) } : NOT_THERE; },
    async order(_, order) { kept.orders.push(order); return 'done'; },
    async settings(_, order) { kept.settings.push(order); return { form: encoded('{"form":1}') }; },
    async rent(_, order) { kept.rents.push(order); return { form: encoded('{"form":1}') }; },
    status: async () => ({ form: encoded('{"form":1}') }),
    report: async (_, since) => ({ form: encoded(`{"form":1,"since":${since}}`) }),
  };
  return { kept, answers };
}
