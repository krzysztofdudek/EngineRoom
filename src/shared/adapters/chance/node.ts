import { randomBytes } from 'node:crypto';
import type { Fresh } from '../../domain/texts.ts';
import type { Chance } from '../../ports/chance.ts';

export const realChance: Chance = { key: () => randomBytes(20).toString('hex') as Fresh };
