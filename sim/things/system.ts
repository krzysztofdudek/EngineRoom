// The invented system: which programs run, in which group, and which containers their Docker has started.
import type { ContainerNumber } from '../../src/shared/domain/texts.ts';
import type { Clock } from './clock.ts';
import { inventedDock, type Dock } from './dock.ts';

/** What an invented program does, one after the other, and how it ends. */
export type Does = {
  readonly steps?: readonly Doing[];
  readonly exit?: number;
  /** It goes on until somebody ends it. */
  readonly stays?: boolean;
  /** It ends only by force. */
  readonly deaf?: boolean;
  /** So long it needs to end after it was asked. */
  readonly tidies?: number;
  /** It ends with this one when it is asked, as if nothing had happened. */
  readonly politely?: number;
  /** Each time it is asked it starts itself anew and ends. */
  readonly again?: boolean;
  /** No signal ends it, such as one that waits for a disk that is gone. */
  readonly stuck?: boolean;
};
type Doing =
  | { readonly prints: 'out' | 'err'; readonly text: string }
  | { readonly rests: number }
  /** One that it makes past the door of its job may still hold the copy. */
  | { readonly makes: ContainerNumber; readonly develops?: boolean; readonly past?: { readonly folder: string } }
  /** Another program of its own beside it. One that has let go keeps no hold of the output. */
  | { readonly starts: Does; readonly called: string; readonly letsGo?: boolean }
  | { readonly calls: () => void };
/** Whoever starts a program hears what it prints, how it ended, and when nobody holds its output any more. */
export type Hears = { prints(from: 'out' | 'err', bytes: Uint8Array): void; ended(exit: number): void; silent(): void };

export type Invented = { readonly number: number; readonly start: number; readonly command: string; readonly job: string | null; /** Somebody asks it to end. */ asked(): void; end(exit: number): void; /** The system ends all of its group. */ emptied(): void };
export type System = {
  readonly programs: Map<number, Invented>;
  /** How each program ended, in that order. */
  readonly ends: { readonly command: string; readonly exit: number }[];
  readonly containers: Dock['containers']; readonly dock: Dock;
  /** `job` is whose programs these are. A stranger has none. */
  start(command: string, does: Does, job: string | null, hears?: Hears): Invented;
  /** Whether the output of this job is read. */
  reads(job: string, goes: boolean): void;
};

/** A shell says so of a program that was ended by a signal. */
export const [ASKED, FORCED] = [143, 137];

export function inventedSystem(clock: Clock): System {
  const programs: System['programs'] = new Map();
  const ends: System['ends'] = [];
  const dock = inventedDock(clock.now);
  const stopped = new Map<string, PromiseWithResolvers<void>>();
  let numbers = 100;
  function start(command: string, does: Does, job: string | null, hears?: Hears, holds = { count: 0 }): Invented {
    numbers += 1;
    holds.count += 1;
    const over = Promise.withResolvers<number>();
    const one: Invented = {
      number: numbers, start: clock.now(), command, job,
      asked() {
        if (does.deaf || does.stuck || !programs.has(one.number)) return;
        const ended = does.politely ?? ASKED;
        if (does.again) start(command, does, job);
        if (does.tidies) clock.ring(clock.now() + does.tidies, () => over.resolve(ended)); else over.resolve(ended);
      },
      end(exit) { if (!does.stuck) over.resolve(exit); },
      emptied: () => over.resolve(FORCED),
    };
    programs.set(one.number, one);
    const alive = () => programs.get(one.number) === one;
    async function goes() {
      for (const step of does.steps ?? []) {
        if (!alive()) return;
        if ('rests' in step) await (step.rests === Infinity ? new Promise(() => {}) : clock.until(clock.now() + step.rests));
        else if ('calls' in step) step.calls();
        else if ('starts' in step) { if (step.letsGo) start(step.called, step.starts, job); else start(step.called, step.starts, job, hears && { ...hears, ended() {} }, holds); }
        else if ('makes' in step) {
          // A Docker that says nothing makes nothing, and its program hears an error.
          if (!dock.silent) dock.adds(step.makes, step.past ? { job: '', develops: false, runs: true, called: 'past', folders: [step.past.folder] } : { job: job ?? '', develops: step.develops === true, runs: true });
        }
        else {
          // The pipe is full when nobody reads.
          await stopped.get(job ?? '')?.promise;
          if (alive()) hears?.prints(step.prints, new TextEncoder().encode(step.text));
        }
      }
      if (!does.stays) over.resolve(does.exit ?? 0);
    }
    void goes();
    void over.promise.then((exit) => {
      programs.delete(one.number);
      ends.push({ command, exit });
      hears?.ended(exit);
      holds.count -= 1;
      if (holds.count === 0) hears?.silent();
    });
    return one;
  }
  return {
    programs, ends, containers: dock.containers, dock, start,
    reads(job, goes) {
      if (goes) { stopped.get(job)?.resolve(); stopped.delete(job); } else if (!stopped.has(job)) stopped.set(job, Promise.withResolvers<void>());
    },
  };
}
