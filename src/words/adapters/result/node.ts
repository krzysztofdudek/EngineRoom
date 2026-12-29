import { write } from '../../../careful/files.ts';
import type { ResultFile } from '../../ports/result.ts';

export const resultOnDisk: ResultFile = {
  async put(path, text) {
    try { await write(path, text, 0o644); return 'put'; } catch { /* Whatever stands in the way, the command says so, and its exit code stays that of the job. */ return 'could not ask'; }
  },
};
