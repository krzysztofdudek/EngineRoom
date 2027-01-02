/**
 * Some questions have a limit, and whoever asks one on a busy computer can hear that there is no answer. That says nothing of what was asked, so here it is
 * asked anew. `within`: that limit in milliseconds. No answer that came sooner is a fault, and it comes back as it is.
 */
export async function inTime<T>(within: number, asks: () => Promise<T>, isNone: (said: T) => boolean): Promise<T> {
  for (;;) {
    const from = performance.now();
    const said = await asks();
    // A timer may ring a little before its time.
    if (!isNone(said) || performance.now() - from < within * 0.99) return said;
  }
}
