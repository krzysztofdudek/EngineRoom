import {
  isCommandWord, isCommitNumber, isFileName, isFolderName, isMark, isSum, isVariable, isWholePath,
  type CommandWord, type CommitNumber, type FileName, type FolderName, type Mark, type Sum, type Variable, type WholePath,
} from '../../shared/domain/texts.ts';
import { fieldsOf, holds, isCount, listOf, text } from '../domain/fields.ts';

export const LARGEST = 1_000_000;

/** First on each connection. A worker that is at work already says its run. */
export type Ask = { readonly form: number; readonly run?: Mark };

export type Code = {
  readonly store: Mark; readonly work: CommitNumber; readonly head: CommitNumber; readonly brought: CommitNumber | null;
  readonly branches: readonly { readonly name: FolderName; readonly commit: CommitNumber }[];
};
/**
 * What to run. A word that names a file which the command took along is not a text but `brought`, with what stands in front of it in
 * the same word as `before`. `keep` names the folders that stay in the copy from job to job.
 */
export type Word = CommandWord | { readonly before?: CommandWord; readonly brought: FileName };
export type Job = {
  readonly run: Mark; readonly copy: Mark | null; readonly code: Code | null; readonly packages: Sum | null;
  readonly prepare: { readonly text: CommandWord; readonly again_for: readonly FileName[] } | null; readonly keep: readonly FileName[];
  readonly command: readonly Word[];
  readonly folder: FolderName | WholePath; readonly variables: readonly Variable[];
  readonly docker: boolean; readonly bring: readonly FileName[]; readonly seconds: number;
  /** Its history, its packages and its copy lie in the folder of the run and go with it. So a client's code stays on no computer where it was not typed. */
  readonly leaves_nothing: boolean;
  /** It is there to measure time, so its command does not step back behind other programs. */
  readonly measures?: boolean;
  /** What a person calls the job, so that a later one on this copy can say whose products it found. `null`: one that is no mere number. */
  readonly number?: number | null;
  /** It wants nothing in its copy that an earlier job has left. */
  readonly clean?: boolean;
};
export type Asked =
  | { readonly form: number; readonly do: 'run' } & Job
  | { readonly form: number; readonly do: 'pass-on'; readonly run: Mark }
  | { readonly form: number; readonly do: 'go-on'; readonly at: number }
  | { readonly form: number; readonly do: 'leave' };

export function readAsk(json: unknown): Ask | undefined {
  const said = fieldsOf(json);
  if (!said || !isCount(said.form) || said.form === 0) return undefined;
  if (said.run === undefined) return { form: said.form };
  return holds(said.run, isMark) ? { form: said.form, run: said.run } : undefined;
}

/** The answer to `said`. A worker at work hears `go-on` or `leave`, and one without a run never hears `go-on`. */
export function readAsked(json: unknown, said: Ask): Asked | undefined {
  const heard = fieldsOf(json);
  if (!heard || !isCount(heard.form, said.form) || heard.form === 0) return undefined;
  const { form } = heard;
  if (heard.do === 'leave') return { form, do: 'leave' };
  if (said.run !== undefined) return heard.do === 'go-on' && isCount(heard.at) ? { form, do: 'go-on', at: heard.at } : undefined;
  if (heard.do === 'pass-on') return holds(heard.run, isMark) ? { form, do: 'pass-on', run: heard.run } : undefined;
  const job = heard.do === 'run' ? readJob(json) : undefined;
  return job && { form, do: 'run', ...job };
}

/** With a copy the folder lies in it. Without one there is no code either, and the folder is a whole path. */
export function readJob(json: unknown): Job | undefined {
  const said = fieldsOf(json);
  if (!said) return undefined;
  const { run, copy, packages, folder, docker, seconds } = said;
  const code = said.code === null ? null : readCode(said.code);
  const prepare = said.prepare === null ? null : readPrepare(said.prepare);
  const command = listOf(said.command, (one) => readWord(one, Boolean(code?.brought)));
  const variables = listOf(said.variables, text(isVariable));
  const [keep, bring] = [listOf(said.keep, text(isFileName)), listOf(said.bring, text(isFileName))];
  if (code === undefined || prepare === undefined || !command?.length || !variables || !keep || !bring) return undefined;
  if (!holds(run, isMark) || !(packages === null || holds(packages, isSum)) || typeof docker !== 'boolean' || !isCount(seconds) || seconds === 0) return undefined;
  // Whoever does not say it may have a client's code.
  const { leaves_nothing = true, measures = false, clean = false, number } = said;
  if (typeof leaves_nothing !== 'boolean' || typeof measures !== 'boolean' || typeof clean !== 'boolean' || !(number === undefined || number === null || isCount(number))) return undefined;
  const rest = { run, packages, prepare, keep, command, variables, docker, bring, seconds, leaves_nothing, ...measures && { measures }, ...number !== undefined && { number }, ...clean && { clean } };
  if (copy === null) return code === null && holds(folder, isWholePath) ? { ...rest, copy, code, folder } : undefined;
  return code !== null && holds(copy, isMark) && holds(folder, isFolderName) ? { ...rest, copy, code, folder } : undefined;
}

function readCode(json: unknown): Code | undefined {
  const said = fieldsOf(json);
  const branches = listOf(said?.branches, (one) => {
    const branch = fieldsOf(one);
    return holds(branch?.name, isFolderName) && branch.name !== '' && holds(branch.commit, isCommitNumber) ? { name: branch.name, commit: branch.commit } : undefined;
  });
  if (!said || !branches) return undefined;
  const { store, work, head, brought } = said;
  return holds(store, isMark) && holds(work, isCommitNumber) && holds(head, isCommitNumber) && (brought === null || holds(brought, isCommitNumber)) ? { store, work, head, brought, branches } : undefined;
}

function readPrepare(json: unknown): Job['prepare'] | undefined {
  const said = fieldsOf(json);
  const again_for = listOf(said?.again_for, text(isFileName));
  return again_for && holds(said?.text, isCommandWord) ? { text: said.text, again_for } : undefined;
}

function readWord(json: unknown, mayBeBrought: boolean): Word | undefined {
  if (holds(json, isCommandWord)) return json;
  const said = fieldsOf(json);
  if (!mayBeBrought || !holds(said?.brought, isFileName)) return undefined;
  if (said.before === undefined) return { brought: said.brought };
  return holds(said.before, isCommandWord) ? { before: said.before, brought: said.brought } : undefined;
}
