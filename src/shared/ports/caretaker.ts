/** The program Caretaker, where a person has it. Whatever it says is judged by whoever asks. */
export type Caretaker = {
  /** What it says of this computer now, as it came. `could not ask`: it is not here, or lets nobody ask. It answers within seconds or not at all. */
  state(): Promise<{ readonly said: unknown } | 'could not ask'>;
};
