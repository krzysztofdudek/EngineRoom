// A Mac has no Docker for jobs. One that needs it hears `no-docker`, so nothing of it is ever there to be cleared.
import type { Docker } from '../../ports/docker.ts';

export const noDocker: Docker = {
  answers: async () => false,
  starts: async () => 'no',
  door: async () => 'could not ask',
  carries: async () => false,
  clear: async () => 'cleared',
  ends: async () => 'done',
  takeBack: async () => 'could not ask',
  forget: async () => 'done',
};
