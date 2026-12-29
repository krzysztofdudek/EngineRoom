// How the programs in which agents work take a text at the start of a session, and after a command that failed.
import { isName, type Name } from '../../shared/domain/texts.ts';
import type { Host } from './typed.ts';

const EVENTS = { start: 'SessionStart', child: 'SubagentStart', failed: 'PostToolUseFailure' } as const;
/** One line. After a failed command Copilot shows its agent the plain output of a hook, so there the text goes as it is. */
export const enveloped = ({ name, moment }: Host, text: string): string => name !== 'copilot' ? JSON.stringify({ hookSpecificOutput: { hookEventName: EVENTS[moment], additionalContext: text } })
  : moment === 'failed' ? text : JSON.stringify({ additionalContext: text });

/** The tool with which each of them runs a command. */
const SHELLS: readonly unknown[] = ['Bash', 'bash'];
/** The session whose command has failed, from what the hook was given. Nothing when it was something else than a command. */
export function failedIn(given: string): Name | null {
  let its: Readonly<Record<string, unknown>> | null;
  try {
    its = JSON.parse(given) as typeof its;
  } catch {
    // Whatever is no JSON names no session.
    return null;
  }
  const { session_id, sessionId = session_id, tool_name, toolName = tool_name } = its ?? {};
  return SHELLS.includes(toolName) && typeof sessionId === 'string' && isName(sessionId) ? sessionId : null;
}
