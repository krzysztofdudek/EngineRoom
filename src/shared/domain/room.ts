// How much room on a disk is little, and how much files may take that nobody waits for any more.
const GB = 1024 ** 3;
/** With less free than this, what nobody needs any more goes sooner. */
export const TIGHT_ROOM = 40 * GB;
/** The files that jobs brought, all of them together. Above it the oldest goes first. */
export const RESULTS_BYTES_MOST = 3 * GB;
