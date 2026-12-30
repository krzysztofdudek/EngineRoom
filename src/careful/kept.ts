import { DatabaseSync } from 'node:sqlite';
import { fileThere, isOwnFile, move, remove, removeLocked } from './files.ts';

/**
 * The kernel gives a lock to one holder at a time, and frees it when the program of that holder is gone, however it ended.
 * `isAnew`: something else stood in its place, so nobody knows who has held it until now.
 */
export type Lock = { readonly isAnew: boolean; free(): void };
const [BUSY, BROKEN, FULL, NOT_ITS_FILE] = [5, 11, 13, 26];
const codeOf = (error: unknown) => (error as { errcode?: number }).errcode ?? 0;

/**
 * Takes the lock that this file is, or says at once that another one holds it. The file stays when the lock is free: whoever
 * deletes it lets two in. Nobody opens it in another way, because a program that does loses its lock and hears nothing of it.
 * Only a new lock needs room on the disk.
 */
export async function lock(path: string): Promise<Lock | 'held'> {
  // SQLite looks for these beside its file, and a lock has none of them.
  for (const more of ['-journal', '-wal', '-shm']) await removeLocked(`${path}${more}`);
  if (await isOwnFile(path) !== false) {
    try { return await locked(path, false); } catch (error) { if (![BROKEN, NOT_ITS_FILE].includes(codeOf(error))) throw error; }
  }
  await removeLocked(path);
  return locked(path, true);
}
async function locked(path: string, isAnew: boolean): Promise<Lock | 'held'> {
  await fileThere(path);
  const file = new DatabaseSync(path, { timeout: 0 });
  try {
    // With a journal in a file beside it a lock would need room, and in one mode of SQLite it would lie there too, where a second
    // worker does not see it. Without any is not to be had: Node passes over OFF.
    file.exec('PRAGMA journal_mode = MEMORY; BEGIN EXCLUSIVE');
    // SQLite writes into an empty file before it locks it, and on a full disk it cannot. So something stands in it from the first time on.
    if (!file.prepare('PRAGMA user_version').get()?.user_version) file.exec('PRAGMA user_version = 1; COMMIT; BEGIN EXCLUSIVE');
    return { isAnew, free: () => file.close() };
  } catch (error) {
    file.close();
    if (codeOf(error) === BUSY) return 'held';
    // It says so in words of its own, and everybody else here knows a full disk by this one.
    throw codeOf(error) === FULL ? Object.assign(error as Error, { code: 'ENOSPC' }) : error;
  }
}

type Rows = ReadonlyMap<string, string>;
/** A state in a file of its own. `keep` writes all of a change or nothing. */
export type State = {
  readonly was: 'there' | 'new' | 'damaged';
  rows(): Rows;
  keep(puts: Rows, drops: readonly string[]): 'kept' | 'no-room' | 'another-holder';
  /** Has nothing that was dropped stay readable in the file or beside it. `false`: not now, for example because the disk lacks the room. */
  wipe(): boolean;
  close(): void;
};
/** The number of how the rows lie in the file. What a row says has numbers of its own. */
const LAYOUT = 1;
const isDamaged = (error: unknown) => [BROKEN, NOT_ITS_FILE].includes(codeOf(error) & 0xff);
const isFull = (error: unknown) => (codeOf(error) & 0xff) === FULL;

/**
 * Opens the state that lies at this path. Its lock has to be held by now. A file that cannot be read is set aside, and never written
 * over. Beyond `mostBytes` it counts as a full disk.
 */
export async function state(path: string, mostBytes: number): Promise<State | 'no-room' | 'newer'> {
  const there = await isOwnFile(path);
  try { return opened(path, mostBytes, there === undefined ? 'new' : 'there'); } catch (error) {
    if (isFull(error)) return 'no-room';
    if (!isDamaged(error)) throw error;
  }
  let nth = 1;
  while (await isOwnFile(`${path}.damaged-${nth}`) !== undefined) nth += 1;
  await move(path, `${path}.damaged-${nth}`);
  // What was written last can lie in the file beside it, and SQLite would take it for a part of the new one.
  if (await isOwnFile(`${path}-wal`) !== undefined) await move(`${path}-wal`, `${path}.damaged-${nth}-wal`);
  await remove(`${path}-shm`);
  try { return opened(path, mostBytes, 'damaged'); } catch (error) { if (isFull(error)) return 'no-room'; throw error; }
}
function opened(path: string, mostBytes: number, was: State['was']): State | 'newer' {
  const file = new DatabaseSync(path, { timeout: 5_000 });
  try {
    // Without FULL the last changes can be gone after a power cut, and on a Mac also without the other two.
    file.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA fullfsync = ON; PRAGMA checkpoint_fullfsync = ON');
    const layout = Number(file.prepare('PRAGMA user_version').get()?.user_version);
    if (layout > LAYOUT) { file.close(); return 'newer'; }
    if (file.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok') throw Object.assign(new Error('damaged'), { errcode: BROKEN });
    file.exec(`PRAGMA max_page_count = ${Math.floor(mostBytes / Number(file.prepare('PRAGMA page_size').get()?.page_size))}`);
    file.exec(`BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS rows (name TEXT PRIMARY KEY, text TEXT NOT NULL) STRICT, WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS holder (one INTEGER PRIMARY KEY CHECK (one = 1), number INTEGER NOT NULL) STRICT;
      INSERT INTO holder VALUES (1, 1) ON CONFLICT DO UPDATE SET number = number + 1;
      PRAGMA user_version = ${LAYOUT};
      COMMIT`);
    const holder = file.prepare('SELECT number FROM holder');
    const [mine, put, drop] = [holder.get()?.number, file.prepare('INSERT INTO rows VALUES (?, ?) ON CONFLICT DO UPDATE SET text = excluded.text'), file.prepare('DELETE FROM rows WHERE name = ?')];
    return {
      was,
      rows: () => new Map(file.prepare('SELECT name, text FROM rows').all().map(({ name, text }) => [String(name), String(text)])),
      keep(puts, drops) {
        try {
          file.exec('BEGIN IMMEDIATE');
          if (holder.get()?.number !== mine) { file.exec('ROLLBACK'); return 'another-holder'; }
          for (const name of drops) drop.run(name);
          for (const [name, text] of puts) put.run(name, text);
          file.exec('COMMIT');
          return 'kept';
        } catch (error) {
          if (file.isTransaction) file.exec('ROLLBACK');
          if (isFull(error)) return 'no-room';
          throw error;
        }
      },
      wipe() {
        // SQLite leaves the bytes of old rows in its pages, also of those that it has moved. Writing the file anew leaves them out.
        try {
          if (mine !== holder.get()?.number) return false;
          file.exec('VACUUM');
          return file.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()?.busy === 0;
        } catch { return false; /* Whatever hinders it, the rows are whole, the bytes may still lie there, and it can be tried again. */ }
      },
      close: () => file.close(),
    };
  } catch (error) { file.close(); throw error; }
}
