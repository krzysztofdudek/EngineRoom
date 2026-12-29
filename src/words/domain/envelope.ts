// How the programs in which agents work take a text at the start of a session.
import type { Host } from './typed.ts';

/** One line. */
export const enveloped = ({ name, moment }: Host, text: string): string => JSON.stringify(name === 'copilot'
  ? { additionalContext: text } : { hookSpecificOutput: { hookEventName: moment === 'start' ? 'SessionStart' : 'SubagentStart', additionalContext: text } });
