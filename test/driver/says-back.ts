// A program that stands where a worker does: it hears one line on its own input, says it back with what follows, and closes.
import { ownInput } from '../../src/passage/adapters/end/wire.ts';

const end = ownInput();
const heard = await end.line(32);
if (typeof heard === 'object') {
  await end.write(new TextEncoder().encode(`${heard.line}\n`));
  for (let left = Number(heard.line); left > 0;) {
    const piece = await end.some(left);
    if (piece === 'gone') break;
    left -= piece.length;
    await end.write(piece);
  }
}
end.close();
