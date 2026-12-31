import type { Caretaker } from '../../../src/shared/ports/caretaker.ts';

/** `says` is asked each time. Nothing: it is not there. */
export const inventedCaretaker = (says: () => unknown = () => undefined): Caretaker => ({ async state() { const said = says(); return said === undefined ? 'could not ask' : { said: JSON.parse(JSON.stringify(said)) as unknown }; } });
