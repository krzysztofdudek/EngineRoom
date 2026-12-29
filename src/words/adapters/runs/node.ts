import { startAsked, startInPlace } from '../../../careful/programs.ts';
import type { Runs } from '../../ports/runs.ts';

export const runsInPlace: Runs = {
  start([program = '', ...args], folder, run, prints) {
    const { ended, signal } = startInPlace(program, args, folder, run === null ? {} : { LEASE_RUN: run }, prints);
    return { ended: ended.then((how) => 'code' in how ? how.code : how.missing ? 'not found' : 'could not ask'), cut: signal };
  },
  asks([program = '', ...args], folder) {
    const { out, end } = startAsked(program, args, folder);
    return { said: out.then((text) => text === null ? 'could not ask' : { text }), end };
  },
};
