import type { Fresh } from '../../../src/shared/domain/texts.ts';
import type { Chance } from '../../../src/shared/ports/chance.ts';
import type { Chance as Dice } from '../../things/chance.ts';

const SIGNS = '0123456789abcdef';
/** Each move of a line takes a key, so this runs more often than anything else in a world. */
export const keysFrom = (dice: Dice): Chance => ({ key() { let key = ''; for (let at = 0; at < 40; at += 1) key += SIGNS[dice(16)]; return key as Fresh; } });
