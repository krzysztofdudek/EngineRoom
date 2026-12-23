// The script is piped into sh. A download that breaks off must run nothing, so everything stands in functions and the last line calls them.
const FINE = /^(#.*|set -eu|[A-Za-z_]\w*\(\) \{( .*\})?|\}|[A-Z_]+=('[^']*'|"[^"$`]*"|[\w./:-]*))?$/;

export function check({ files: [file] }) {
  const last = file.lines.findLastIndex((text) => text.trim() !== '');
  const out = file.lines[last] === 'main "$@"' ? [] : [{ line: Math.max(1, last + 1), message: 'has to end with the line: main "$@"' }];
  file.lines.forEach((text, index) => {
    if (index !== last && /^\S/.test(text) && !FINE.test(text)) out.push({ line: index + 1, message: `runs "${text.slice(0, 40)}" while the rest is still on its way; put it into a function that the last line calls` });
  });
  return out;
}
