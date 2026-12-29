/** Whether one name fits a pattern without a slash. A star passes over a dot at the beginning. */
function fits(pattern: string, name: string): boolean {
  const [first = '', ...parts] = pattern.split('*');
  const last = parts.pop();
  if (last === undefined) return pattern === name;
  if (!name.startsWith(first) || (first === '' && name.startsWith('.'))) return false;
  let at = first.length;
  for (const part of parts) {
    const found = name.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return name.endsWith(last) && name.length - last.length >= at;
}

const TMPDIR = '$TMPDIR/';
/** What stands in `TMPDIR` is named with that word in front, so it never meets a file of the copy. */
export const isInTmpdir = (name: string) => name.startsWith(TMPDIR);
export const withoutPlace = (name: string) => isInTmpdir(name) ? name.slice(TMPDIR.length) : name;

/** `report/`, `report/**` and `./report` all mean the folder `report`. What begins at the root names nothing. */
function namesOf(said: string): readonly string[] {
  const path = withoutPlace(said).replace(/(\/(\*\*)?)+$/, '');
  return path.startsWith('/') ? [] : path.split('/').filter((name) => name !== '' && name !== '.');
}

/**
 * Whether `bring` means this file, by its own name or by that of a folder it lies in. Both ends ask here. Each name of the file
 * is read once, so no pattern can hold up the receiver.
 */
export const brings = (bring: readonly string[], file: string): boolean => bring.some((said) => {
  if (isInTmpdir(said) !== isInTmpdir(file)) return false;
  const patterns = namesOf(said);
  const end = patterns.length;
  if (end === 0) return false;
  /** Before another name `**` may also stand for no folder at all, so whoever is at one is at the next as well. */
  const reached = (places: Iterable<number>) => {
    const all = new Set(places);
    for (const place of all) if (patterns[place] === '**' && place + 1 < end) all.add(place + 1);
    return all;
  };
  let places = reached([0]);
  for (const name of withoutPlace(file).split('/')) {
    const next: number[] = [];
    for (const place of places) {
      const pattern = patterns[place];
      if (pattern === '**') { if (!name.startsWith('.')) next.push(place, ...place + 1 === end ? [end] : []); }
      else if (pattern !== undefined && fits(pattern, name)) next.push(place + 1);
    }
    places = reached(next);
    if (places.has(end)) return true;
  }
  return false;
});
