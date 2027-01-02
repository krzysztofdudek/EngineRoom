# Which tests to run, and when

The times were taken with 2 cores of a busy computer. On a calm one they are shorter.

**While you build:** `node test/run.mjs <test file>…` runs only these files, without the types and the law. Most files take a second or two.

**After a change:** `node test/run.mjs` runs the types, the law and only the tests that the change can reach. That takes about 3 s when nothing has changed, 4 to 6 s for a change at the edge of the program, such as an adapter or a sentence, and 15 to 23 s for one in the middle, such as `src/passage/domain` or `src/line/domain`.

**Before you hand over:**

- `node test/run.mjs --all` runs every test anew, with the types and the law, in 22 to 33 s.
- When you touched Git, Docker, programs, the worker or the installer: `node test/real.mjs` runs the real sides that the change can reach.

**At a landing or a release,** each once: `node test/run.mjs --landing`, which adds the whole law, and `node test/real.mjs --all`, in about 80 s. One person reads the change. Then it runs on one computer, and on the others when it works there.

**No more than that.** Nobody plants faults, and nobody repeats long runs of random days.

**How the time is counted:** all tests together may take 25 s of processor time, and `BUDGET_MS` in `test/run.mjs` holds that limit. A second is not worth the same everywhere, so each process also does a small fixed piece of work, `test/measure.mjs`, four times at its start and then once after each second of work. The time of the tests is multiplied by `PIECE_MS` and divided by what the piece took, and the last lines of a run say the result. A change to the piece needs a new `PIECE_MS`, measured on the same code with the old piece and the new one in turn, so that the limit stays where it is.

**A landing that is red for its time alone** may be run once more, when the computer is not crowded, before anybody mends a test. Beside much other work the tests slow down more than the piece does, and the same code then counts as more.

**On a slow or busy computer** no limit has to be raised. A test counts as hung only when nothing at all is on its way any more, and that is seen at once. In `test/real.mjs` a test may take 40 s on a calm computer, and as much longer as this one is slower just then: `test/warm/pace.mjs` measures that all through the run, with a small piece of work that starts Git and writes to the disk. The last lines say how slow the computer was at most.

A program that a test starts has no limit of its own beside that one: `ran` and `endsWith` in `test/driver/ends-with-test.ts` end it with its test.

**What a computer cannot run** `test/real.mjs` says as `NOT RUN HERE`, with the reason. Some systems with Linux give an ordinary account no namespace of its own, and then the tests with a Docker of their own or a small disk do not run. Others give one, and do not show a Docker in it the profiles of AppArmor, so it can start no container. The run names each test that this leaves out. When all the others are right, the run ends with 3 and not with 0, and those tests have to run in a container or on another computer: 0 means that all is right, and 1 that something is wrong.

**In a container** `node test/real.mjs --in-container` runs exactly those tests, on a Linux where this account may use Docker: `lease cpu --system linux --minutes 60 -- node test/real.mjs --in-container`. After `--all`, only the tests of a Mac are left then, and one of `test/contracts/run/programs.test.ts` that does not run within a job of the queue: type that file by itself. A `<test file>` behind it runs only that one. The container has a systemd and a Docker of its own. It gets a copy of the repository and nothing else of the computer: no folder, no socket, no network, at most 4 cores and 8 GB. It is not `--privileged`: `test/container/run.mjs` names the few guards that it lifts, and without any one of them the tests do not run. It goes with the command, also when that is cut off. The image `engine-room-real-tests` stays, about 850 MB, and is built anew when `test/container/` changes. Only that needs the network.

**After a change to `test/warm/`:** `node test/warm/tried.mjs` shows that the runner turns red on each way a test can go wrong, and stays green for one that is only slow.

Whole runs go through the queue: `lease cpu --system linux -- <command>`. With `--again` it measures anew; without it the queue gives back the result that it has for the same code.
