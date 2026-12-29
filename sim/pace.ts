/**
 * How long something takes in the simulator: nothing, unless somebody waits for the invented clock. So the world has to know when
 * nobody can go on by themselves, and this is the one file of the simulator that asks the machine for it.
 */
export const settled = () => new Promise<void>((resolve) => { setImmediate(resolve); });
