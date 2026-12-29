// The one connection of a worker that is at work. Receivers come and go, and each call is said until its answer has come.
import { calls, FORM, type Calls, type End, type Lost } from '../../passage/offers.ts';
import type { Mark } from '../../shared/domain/texts.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { bell, within } from './waits.ts';

/** What the receiver has said of the whole job. It never takes back an `end`, and after `leave` there is nothing more to say. */
export type Told = 'end' | 'leave';
export type Link = {
  /**
   * Says a call, one at a time. What it says is made anew each time, because the receiver may have kept more by then. After
   * `leave` nothing is said any more.
   */
  say<T extends { readonly do: string }>(make: (calls: Calls) => Promise<T | Lost>): Promise<T | 'leave'>;
  /** Somebody comes to the door of the run and takes the place of the connection before. */
  comes(end: End): void;
  told(): Told | undefined;
  /** Keeps its promise with the first of them. */
  tells(): Promise<Told>;
  close(): void;
};

type Own = {
  readonly clock: Clock;
  /** After so long without any receiver the worker leaves by itself. */
  readonly alone: number;
  /** The receiver has so much of the output. It says whether the rest is here. */
  goesOn(at: number): boolean;
  /** Is called whenever something was told. */
  told(what: Told): void;
};
export function linkOf(first: { readonly end: End; readonly calls: Calls }, run: Mark, { clock, alone, goesOn, told: tellsOf }: Own): Link {
  let now: typeof first | undefined = first;
  let next: End | undefined;
  let told: Told | undefined;
  let busy: Promise<unknown> = Promise.resolve();
  const came = bell();
  const ended = Promise.withResolvers<Told>();
  const hears = (what: Told) => {
    if (told === 'leave' || told === what) return;
    told = what;
    ended.resolve(what);
    tellsOf(what);
  };

  /** Waits for whoever comes to the door, and learns how much of the output is kept. */
  async function again(): Promise<void> {
    now = undefined;
    while (told !== 'leave') {
      if (!next && await within(clock, alone, came.next()) === 'late') return hears('leave');
      if (!next) continue;
      const end = next;
      next = undefined;
      const link = { end, calls: calls(end) };
      now = link;
      const heard = await link.calls.ask({ form: FORM, run });
      if (typeof heard === 'string') continue;
      if (heard.do !== 'go-on' || !goesOn(heard.at)) return hears('leave');
      return;
    }
  }
  async function said<T extends { readonly do: string }>(make: (calls: Calls) => Promise<T | Lost>): Promise<T | 'leave'> {
    while (told !== 'leave') {
      if (!now) { await again(); continue; }
      const heard = await make(now.calls);
      if (typeof heard === 'string') { now.end.close(); now = undefined; continue; }
      if (heard.do === 'leave' || heard.do === 'end') hears(heard.do);
      return heard;
    }
    return 'leave';
  }
  return {
    say(make) { const turn = busy.then(() => said(make)); busy = turn; return turn; },
    comes(end) { next?.close(); next = end; now?.end.close(); came.ring(); },
    told: () => told,
    tells: () => ended.promise,
    close() { hears('leave'); now?.end.close(); next?.close(); came.ring(); },
  };
}
