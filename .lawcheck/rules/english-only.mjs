import { FOREIGN_TEXTS } from './lib/allowed.mjs';

/** A letter that English does not have, and words of another language that are written with English letters alone. */
const LETTER = /(?![A-Za-z])\p{L}+/u;
const WORDS = /(?<![\w'-])(nie|sie|oraz|przez|tylko|zeby|ktory|ktora|ktore|kolejka|kolejki|zadanie|zadania|maszyna|maszyny|trzeba|moze|kiedy|czeka|biegnie|wszystkie|jezeli|dlatego)(?![\w'-])/i;

export function check({ files: [file] }) {
  const known = Object.keys(FOREIGN_TEXTS).filter((text) => FOREIGN_TEXTS[text].trim());
  return file.lines.flatMap((line, index) => {
    const rest = known.reduce((left, text) => left.replaceAll(text, ''), line);
    const [found] = LETTER.exec(rest) ?? WORDS.exec(rest) ?? [];
    return found ? [{ line: index + 1, message: `"${found}" is not English; everything in this repository is, the messages of the program too` }] : [];
  });
}
