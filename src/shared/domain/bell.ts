/** Tells whoever waits in this program that something is new. Nothing rung between two looks is missed, when each looks at `rung` first. */
export type Bell = { readonly rung: number; ring(): void; after(rung: number): Promise<void> };

export function newBell(): Bell {
  let rung = 0;
  let next = Promise.withResolvers<void>();
  return {
    get rung() { return rung; },
    ring() { rung += 1; const before = next; next = Promise.withResolvers(); before.resolve(); },
    after: (before) => rung === before ? next.promise : Promise.resolve(),
  };
}
