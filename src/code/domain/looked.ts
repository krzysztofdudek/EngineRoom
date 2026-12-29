import type { FileName } from '../../shared/domain/texts.ts';
import type { SecretKind } from './found.ts';

/** What nothing may hold. Each of them only where it counts: a repository may say the name of another one. */
export type Forbidden = {
  readonly secrets?: { readonly values: readonly string[]; readonly not_secret: readonly FileName[] };
  /** Words of others, and names of what is kept. `packed`: nothing that nobody can look into, either. */
  readonly words?: { readonly all: readonly string[]; readonly packed: boolean };
};
/** What was found, and where that lies. */
export type Seen = { readonly what: 'could-not-look' } | { readonly what: 'of-others'; readonly lies: string } | { readonly what: 'looks-like-password'; readonly lies: string; readonly kind: SecretKind };
