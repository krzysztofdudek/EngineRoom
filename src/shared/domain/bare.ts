/** What a repository without files has to have, for Git to take it for one. What Git itself makes last stands last. */
export const BARE = ['HEAD', 'config', 'refs/heads', 'objects/pack', 'objects/info'] as const;
