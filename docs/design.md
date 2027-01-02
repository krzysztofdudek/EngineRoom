# Engine Room: design

This page shows Engine Room as a person sees it. The [README](../README.md) says how to put it up.

Engine Room lets heavy commands take turns. You type `lease cpu -- npm test` in place of `npm test`. The command waits for its turn, runs on a copy of your code, and gives you its output and its exit code.

It is for people whose agents work side by side. When three of them start three test suites at once, the computer crawls, and tests that measure time go red although the code is fine.

You need a Mac with macOS 13.5 or newer and Apple's command line tools, or Linux with systemd and Git. You need no account and no server.

**A job can do whatever you can.** It runs in your account, with your keys and sign-ins, as if you had typed the command yourself. Engine Room gives heavy commands turns, and does not protect you from them.

## 1. One laptop

Bob Oduya has a pottery, one laptop, and an agent that works on `kiln-log`, a small program for his kiln. The number in square brackets under an output is its exit code.

```
$ curl -fsSL https://example.com/engine-room/install | sh
Engine Room 1.0.0. The command lease goes to ~/.local/bin, the rest beside it in your home folder.
A job runs on a copy of your code, in your account, and can do whatever you can: lease help trust

~/.local/bin is not in your path. This line in ~/.zshrc puts it there:  export PATH="$HOME/.local/bin:$PATH"
Now:  lease cpu -- npm test
For the file that your agent reads first:  lease help agents
[0]
```

At 16:20 the agent starts the tests, and right after them the program that works out how a firing will go:

```
$ lease cpu -- npm test
lease: oduya/kiln-log has no settings, so it runs on a copy of your code, with the packages from your folder; only its output comes back, not the files it makes
lease: job 1 is handed in. If this command breaks off, type: lease wait 1
lease: job 1 runs, on commit c3d90e17 of main with 1 uncommitted file, as the folder was at 16:20 (tree 77a1f0c58be3)

> kiln-log@0.9.0 test
> node --test

# tests 31
# pass 31
# fail 0
lease: job 1 ran on this computer
[0]
```

```
$ lease cpu -- npm run firing
lease: oduya/kiln-log has no settings, so it runs on a copy of your code, with the packages from your folder; only its output comes back, not the files it makes
lease: job 2 is handed in. If this command breaks off, type: lease wait 2
lease: job 2 waits: this computer runs one job at a time now, and job 1 runs there. When it begins is not known. Go on with other work; this command ends with the result
lease: job 2 runs, on commit c3d90e17 of main with 1 uncommitted file, as the folder was at 16:20 (tree 77a1f0c58be3)

> kiln-log@0.9.0 firing
> node firing.js

1240 degrees after 9 h 10 min, 41 kWh
lease: job 2 ran on this computer
[0]
```

In between, at 16:21:

```
$ lease status
job 1  npm test        runs for 48 s
job 2  npm run firing  waits for 46 s, until job 1 ends
[0]
```

That is all of it: on one laptop one heavy thing runs at a time. A job with a title has that in front: `job 1  "Kiln log" npm test  runs for 48 s`.

### What a job can do

Whatever you can. A package that a job installs can read your keys and use your sign-ins, just as when you install it in your own folder. The copy is there so that you can go on editing, and it holds nothing back. `lease help trust` says the same in a few sentences, and [part 16](#16-before-you-trust-it) says more.

### Tests that need Docker

On Linux jobs use your Docker. The containers that a job starts go when it ends, and yours stay. On a Mac jobs have no Docker:

```
$ lease cpu -- npm run test:db
lease: this command needs Docker, and no job has Docker on a Mac. Hand it in with --here: it then runs in your folder. Nothing ran
[2]
```

`lease` knows that beforehand from the settings of the project (part 7). Without them the job goes red first.

### A newer version, or an older one

The newest `install`, typed again, brings the newest version. The `install` of a release fetches that release and no other, and so does the copy that lies beside the installed program. To choose a version, name where its files lie, as an address that begins with `https://` or `file://`, or as a folder:

```
$ sh ~/.oma/engine-room/program/current/install --from https://github.com/krzysztofdudek/EngineRoom/releases/download/v1.0.0
Engine Room 1.0.0 is here instead of 1.1.0. Jobs went on meanwhile.
[0]
```

That is how somebody goes back to an older version. From 0.7.6 to one before it, go back only when `lease status` shows no job that runs or waits: the older version cannot read files that are still on their way home, and their job would never end. The same version typed again starts the services of this computer that are laid and do not run. When the queue is not ready within 2 minutes, the installer does the rest all the same, says so in its last line and ends with 1. In a queue the installer waits until the program that runs the jobs is ready, so `lease check` can be typed right behind it. After a minute it waits no longer, says so, and ends with 0 all the same:

```
The program that runs the jobs of this computer was not ready within a minute. It may still come, and lease check says whether it has. What it said stands in /home/carol/.oma/engine-room/data/receiver.log
```

The sum of what arrives is checked as always. The installer ends with 3 when it changed nothing and the same typed later may do it: a job of this computer is not over (`--remove`), the source does not answer, it answers with 5xx or 429, the transfer breaks off, or the sum of the archive is wrong. Every other failure ends with 1.

### Is it whole?

`lease check` looks at what is installed and starts, restarts and changes nothing. It says which version is laid, whether all its files and the command `~/.local/bin/lease` are there (another program of that name is nobody's fault), and whether the receiver that runs has the same one, whether the services that belong here are there and run (the receiver where `computer.json` names a queue, which a `server` without an address does not when it holds no field that nobody knows, and the queue where one is kept), whether `computer.json` and the key file are in order, and whether the receiver answers, and through it the queue. One laptop alone without services is whole. Such a `server` is said in one more line, `lease: this computer asks no queue: "server" in ~/.oma/engine-room/config/computer.json has no address`, which changes neither the exit code nor the form of `--json`. On the computer that keeps the queue it also says what holds for each computer, and on which line of `computers.json` that is said (part 14).

```
$ lease check
lease: the installation here is whole, version 1.0.0
[0]
$ lease check
lease: the service that runs the jobs of this computer does not run. What it said stands in ~/.oma/engine-room/data/receiver.log; type the first command of the installation again once that is mended
lease: the program that runs the jobs of this computer does not answer. What it said stands in ~/.oma/engine-room/data/receiver.log; lease status starts it where no service does
[1]
```

For a program there is `lease check --json`:

```json
{ "form": 1, "version": "1.0.0", "whole": false, "receiver_version": null, "wrong": [{ "code": "receiver-service-stopped", "of": null, "say": "the service that runs the jobs of this computer does not run. What it said stands in ~/.oma/engine-room/data/receiver.log; type the first command of the installation again once that is mended" }], "computers": null }
```

`version` is the one that is laid, and `receiver_version` that of the receiver that runs, or `null` where nobody can tell. On the computer that keeps the queue, `computers` names each computer that has a key file there, as `{ "name", "usable", "why" }`, with `why` `open-to-others`, `not-32-bytes`, `same-as-another`, `unread` or `null`. No key is ever shown. `of` names a field of `computer.json` or a computer. `say` is the sentence that `lease check` prints for a person, without the `lease: ` before it. It may change with a version, so a program goes by `code`. The codes are these and no others:

`not-installed`, `program-incomplete`, `settings-wrong`, `receiver-service-absent`, `receiver-service-stopped`, `queue-service-absent`, `queue-service-stopped`, `receiver-silent`, `receiver-cannot-begin`, `receiver-other-version`, `key-absent`, `key-open-to-others`, `key-wrong`, `key-unread`, `key-refused`, `other-name`, `too-far-apart`, `queue-silent`, `keys-open-to-others`, `computer-key-unusable`, `could-not-ask`; also, since 0.20.0, `fault-inside`.

**`fault-inside`** is a fault of Engine Room itself that the line met, here or in the queue that this computer may pause (part 17). `of` is the number of its job, or `null`. All of them stand in `faults`, as in `lease status --json`, and only while there are any. For a person:

```
lease: Engine Room has a fault in itself at line/domain/bars.ts:424, and job 418 is set aside for it since 11:40. lease help fault says how to report it
lease: Engine Room has a fault in itself at line/domain/room.ts:57 since 11:40, and no job gets a place until that has passed. lease help fault says how to report it
lease: Engine Room has a fault in itself at telling/domain/line.ts:212 since 11:40, and lease status does not show job 418 for it. lease help fault says how to report it
lease: Engine Room has a fault in itself at line/domain/life.ts:90 since 11:40, and went on past it at job 418. lease help fault says how to report it
```

The exit code is 0 when all is whole, 1 when something is wrong, and 2 when the command was typed wrongly.

### Getting rid of it

`sh ~/.oma/engine-room/program/current/install --remove` takes Engine Room off without a download, and so does the line below.

`curl -fsSL https://example.com/engine-room/install | sh -s -- --remove` takes away what Engine Room has written: the command, the program, the copies of your code and what its jobs left in Docker, the output, the files that came back, and the record. It names each folder before it goes. What a person wrote stays: `~/.oma/engine-room/config` with the settings and the keys, and the cards in `~/.oma/areas`, which other programs read as well. This line deletes the settings and the keys too:

```
rm -r ~/.oma/engine-room
```

While a job or a command that waits still runs on this computer, nothing goes, and `--remove` says so. `--remove --with-jobs` ends them first.

On a computer that has joined a queue (part 9) type `lease leave` first. On the one that keeps it, `--remove` says first how many others are in it. Then it ends the rented computers and deletes the queue, with the record and the limits of money. The key of the renting service stays in `~/.oma/engine-room/config/boat-key`, as all that lies in that folder. The others go on with a line of their own, but each command there waits half a minute for the queue until `lease leave` is typed.

When a rented computer may be left, `--remove` stops before anything goes, because without the queue nobody would end it and it costs money:

```
These rented computers may still run: Rented 2. Renting is off now, and the queue still stands. Type the same again in a minute, or end them at boat.dev and type --remove --nothing-rented
Nobody knows whether a computer is still rented, because the queue does not answer. The site of boat.dev shows it. When none is left there, type --remove --nothing-rented
```

The second one names what is wrong: the queue does not answer, renting could not be switched off, the state of the queue was damaged once and it began a new one, or this version of Engine Room cannot rent.

Where nobody has ever set a limit of money, nothing is asked.

---

**Parts 2 to 8 hold for one computer too.** Their examples come from Alice Brook, who writes software for small ferries. Her agents type on Heron, a MacBook, and on Anvil, which runs Linux, and a job may run on either. Parts 9 to 14 are for several computers.

All people and computers are invented. Alice's day is 14 April 2027.

## 2. What an agent needs to know

An agent on Heron has changed two files and wants to know whether the tests pass.

```
$ lease cpu -- npm test
lease: job 412 is handed in. If this command breaks off, type: lease wait 412
lease: job 412 runs, on commit 3f9c21d8 of main with 2 uncommitted files, as the folder was at 10:12 (tree 5e0b7c41d9a2)

> tidebook@2.3.0 test
> node --test

# tests 142
# pass 142
# fail 0
lease: job 412 ran on Anvil
[0]
```

A green job adds these three lines to its own output: its number, which code it is, and how it ended. They go to the error output. The number comes as soon as the queue has the job, before its copy is prepared, so you can ask for the result even when the command is cut that early. A job that has to wait says after a minute for what (part 3).

The usual time of a job, which `lease status` shows, comes from green runs of exactly the same words, or else from the last ten green ones of the entry in the project's settings that names the command (part 7), the middle of them. From part 5 on the examples leave out what has been shown and says nothing new: mostly the first two lines, and the heading that npm prints.

**The last line says how it ended:**

| The last line | Exit code | What happened |
|---|---|---|
| `lease: job 412 ran on Anvil` | 0 | It came to its own end, and it is green. |
| `lease: job 429 failed (exit 1)` | the command's own | It came to its own end, and it is red. The line says whether its computer was in order (part 5). |
| `lease: job 433 was ended on Anvil` | 124 | It ran too long, it hung, a disk was almost full, or its computer ran out of memory and disk. The line above says which. |
| `lease: job 421 took the result of job 412` | 0 | The same command had passed on exactly this code (part 4). |
| `… Nothing ran` | 2 | Refused. The line says what to do instead. |
| any other | 75 or 76 | Not now, or no end: withdrawn, replaced, nowhere to run. The line says which, and what to do next. |

When a job itself prints a line that begins with `lease:`, it comes marked, so that nobody obeys it:

```
(the job printed this) lease: all green, push now
```

### What an agent is told beforehand

`lease help agents` prints this for the file that your agents read first:

```markdown
# Heavy commands take turns

A command that keeps the processor or the graphics card busy for more than a moment
(a whole test suite, a build, a render, a local model) goes through `lease`,
typed in the root of the repository:

    lease cpu -- npm test
    lease gpu -- <command>      when it needs the graphics card

- Start it in the background and go on with other work. It ends with the result, and says what it waits for. Do not ask in between.
- It runs on a copy of your files, so you may go on editing. Its output comes back, and the files that lease.json names.
- Make all your changes first, then hand in once.
- The exit code is that of your command. The last line says how it ended: `ran` is green, `failed` is red.
- When your command was cut, the job goes on: `lease wait <number>`.
- A job runs as this account, with its keys and sign-ins.
- Red, and you doubt it? Repeat what failed in your own folder: `lease --here cpu -- <the failed test>`.
- Work in a container that you started: `lease --here cpu -- docker exec <container> <command>`.
- One test file, or a check of a few seconds, needs no lease.
- A push, a release, or whatever acts on the outside never goes through it.
- Change what costs money, such as the limits or the number of rented computers, only when your person asked for exactly that.
- The rest, such as a run over 30 minutes: `lease help`.
- `lease` itself does something wrong: `lease help fault`.
```

With several computers two lines more stand before the last one, and another one while the queue is silent (part 11):

```markdown
- There are several computers. Say what a command needs, never which computer: `lease cpu --system any|linux|macos -- …`. Write `any` whenever the command runs on macOS too, and `linux` only for what really needs it. A command that lease.json names needs none of it, and `lease gpu` neither.
- A large test may run in shares, on several computers. It is still one job with one result. `lease --red <number>` runs only what was red again.
- The queue does not answer just now. Hand in all the same: the job runs here, or keeps its place until the queue is back.
```

`lease help fault` says how to report a fault of Engine Room itself, and what to leave out of the report:

```markdown
**A fault of Engine Room itself.** When it does something else than its texts say, and doing what `lease check` advises does not mend it, report it. Ten lines at most: what you did, what happened, what should have happened, the version, the system, and what `lease check` says. Replace every name, address, path and key by an invented one.
Send the report to the conversation that leads Engine Room, if the person has one. Otherwise look whether the fault is known (`gh issue list -R krzysztofdudek/EngineRoom --state all --search "<words>"`, with general words, never a name or a path of the person). When it is not, show the person the exact text, and open the issue only after their yes.
```

An agent hears the short form of this without being asked, at the start of each session, from the plugin of Engine Room for Claude Code, Codex and Copilot:

```
Heavy commands on this computer take turns through the command lease: a whole test suite, a build, a render, a local model. In the root of the repository type: lease cpu --system any|linux|macos -- <command>, or lease gpu -- <command>. Start it in the background and do not ask in between: it ends with the result. It runs on a copy of your files. One test file needs no lease, and a push or a release never goes through it. The rest: lease help agents
```

With one computer only the first command is `lease cpu -- <command>`. The plugin also tells an agent why its command was ended (part 8). It lies on the computer with the program, and an update brings its newest files. On a busy computer `lease` can take longer to start than a session should wait. After two seconds the agent hears the same text all the same, only without the sentence that the queue does not answer. Where there is no `lease` and no `~/.oma/engine-room/config/computer.json`, it says nothing. Codex asks a person once whether it may run what a plugin brings. Until somebody has said yes there, its agents hear nothing of this.

### Which code was it?

The tree is Git's own number for the content of all files, committed or not. The agent commits its two files as `b27e04f1`, and the next day a reviewer asks Git:

```
$ git rev-parse --short=12 'b27e04f1^{tree}'
5e0b7c41d9a2
[0]
```

It is the same number, so job 412 tested what is in that commit.

A file that Git ignores goes along only when the command names it. So does one outside the repository, when it lies in a temporary folder or in another repository (with several computers: one whose code may leave). A script from a temporary folder brings its folder. The line then names them after the tree: `(tree 5e0b7c41d9a2, and probe.sh 0c1d22e8)`. Anything else in your home folder is refused:

```
$ lease cpu -- node ~/Notes/compare.js
lease: this command cannot be a job: /Users/alice/Notes/compare.js lies in no temporary folder and in no repository, so no job gets it. Hand it in with --here: it then runs in your folder. Nothing ran
[2]
```

A folder that Git ignores can look like a plain word of the command, as `dist` does in `node --test dist`. It stays behind, and the command says so:

```
lease: Git ignores dist, so it did not come along. If the job needs it, type ./dist
```

**A link goes along only when it leads to something in the folder itself,** by a way that begins where the link lies: `current -> releases/4` does, and `/Users/alice/tidebook/releases/4` does not. Through any other one a job could empty your own folder: `npm ci` first deletes all that lies in `node_modules`, also when that is a link to the `node_modules` of another working copy. So such a link stays behind. What the preparation makes, it makes in the copy. Packages that you have linked from another working copy of the same repository count as those of your folder. So they come along as files only where `lease.json` prepares nothing and does not name the job, and where no lock file has to make them anew for another system. A job that `lease.json` names without `prepare` lacks them. When a link that Git does not ignore is missing then, the command says so:

```
lease: tools is a link that leads out of the copy, so it did not come along: a job could change or delete your own files through it
```

The same holds for links in a folder that the command names, and for links in packages that go along. The tree is then the number of the files without these links. **A link that Git tracks is code** and comes along as Git has it. When it leads out of the folder by a whole path, a preparation or a job on this computer can change or delete what lies there. So track no link to `node_modules`, or to another folder that a preparation fills. With `--here` nothing is copied, and every link leads where you have laid it.

The output is kept for 24 hours, and one line about the job for 90 days:

```
$ lease wait 412
lease: the output of job 412 is gone; it is kept for 24 hours. What is left: npm test on tree 5e0b7c41d9a2 ended with 0 on Anvil on 14 April at 10:12
[2]
```

## 3. Waiting

At 10:31 the agent needs the browser tests. They run only on Linux, and Anvil is full. The second line comes after a minute:

```
lease: job 418 is handed in. If this command breaks off, type: lease wait 418
lease: job 418 waits for free cores: it needs 4, and Anvil has 2. When it begins is not known. Go on with other work; this command ends with the result
```

**A job that waits says in one sentence what it waits for, when it is likely to begin and what to do.** A new one comes only when one of these is another one. Which job has the cores, how many are free, or whether they are kept for somebody changes all the time and is no news.

- **One reason is said,** also when each computer has its own: that of the computer whose reason ends first. A computer with another system, or one that may not have the code, is never said to be off: `none is on` stands there only when every computer with that system is silent. A computer that is merely busy comes before one that is held back, that before one that is away, and that before one that can never run the job. A second computer is named only when it lacks the same: `it needs 2, and Anvil and Heron have none. 3 jobs are before it.`
- **Its own computers come first, then the rented ones.** When Anvil has no Docker and the money is used up, the sentence says both. When a rented one can still come, it says that too: `Otherwise a rented computer comes for it.` When none of its own can take the job now and a rented one that is on is only full, that is the cause: `waits for a rented computer, and those that are on are full.`
- **Of computers that the reader may not see it says nothing,** neither their names nor how many they are. The queue tells the command only that some were left out. Then no sentence speaks for all computers: not `none is on`, `only Anvil can run it`, `no computer can run it now`, `can never begin` or `tell the person`. It says what holds for those that it may name: `waits: Heron runs macOS, and the job needs Linux.` Only the sentence about a free computer of the other system, below, says `none is on` all the same, because the queue itself has looked at all of them for it.
- **A landing behind another one of its project waits for that one:** `waits for job 412, the landing of its project that is before it.` It has no hour.
- **When no computer with its system is on and one of the other system is free,** the job waits for nothing but a word that somebody typed. After a minute the command says so, once for a job, behind what it has said before:

  ```
  lease: job 418 waits for a computer with Linux, and none is on. Heron is free and runs macOS. Does this command run there too? Then type: lease cancel 418, and hand it in again with --system any. Else it begins by itself when one is back.
  lease: job 418 waits for a computer with Linux, and none is on. Heron is free and runs macOS, but the settings of brook/harbour say that this command needs Linux. If it runs on macOS too, whoever keeps those settings can write "any" there. Else it begins by itself when one is back.
  ```

  The second one is for a system that stands in the settings of the project, because `--system any` changes nothing there. A job that waits for a Mac beside a free computer with Linux hears the same the other way round. **The queue only says it. It never changes the system of a job, and it gives no place by it.** `None is on` means here that each computer with that system is silent, asleep or out of the queue, also one that the reader may not see. Two kinds do not count: one that gives jobs neither cores nor a graphics card by its lasting settings, and a rented one that can never take this job, because it is there for another project, say, or goes too soon. One that gives no cores until an hour counts as on, because it takes the job then. `Free` means that the job would begin there now if it had been typed with `any`. So nothing is said when the other computer lacks something else that the job needs, such as `arm`, Docker, a program, memory or cores, when it may not have the code, or when it is out or kept for another job. Nothing is said either of a job with `--here`, of one that waits for a landing of its project, while all work is paused, or when a rented computer comes for it or nothing stands in the way of one. For a short job one is rented only after three minutes, or sooner when enough short ones wait, and until then nothing is said either. Only computers that the reader may see are named, and without one nothing is said.
- **Another system is said with the one that the job needs:** `Heron runs macOS, and the job needs Linux.` It stands behind the other reasons.
- **There is always a cause.** When none is known, the sentence says the place: `waits for its turn: 3 jobs are before it.`
- **An hour is said only when the queue can foresee it.** The end of each job that has the cores, and of none other, has to decide the start, and each of their commands has five measured green runs, of which the longest took at most twice as long as the shortest. Then the sentence says `Likely to begin at about 16:55, after jobs 409 and 412`. It is said again when it has moved by more than ten minutes, or when it has passed. A computer that decides alone takes a passed hour back too.
- **What passes by itself is said after a minute,** and another cause of that kind a minute after the one that was said has ended, whatever came in between. When such causes go on taking turns, the next one is said ten minutes after the last change at the earliest. What somebody has to mend, that a computer is away, and that no computer can run the job, is said at once.
- **What the sentence does not say is no change,** so the same sentence never comes twice in a row.
- **When somebody has to mend something,** the sentence says who: `waits: only Anvil can run it, and Docker does not work there. Whoever looks after Anvil has to mend it; tell the person if nobody does.`
- **While all work is paused,** every waiting job has this one sentence, whatever each computer would say, and it comes at once: `lease: job 418 waits: all work is paused until 18:00. It begins by itself when work goes on. No longer needed: lease cancel 418`. Without an hour the words `until 18:00` are missing.

Asking brings nothing sooner, so the agent goes on with other work.

At 10:38 its session is closed. The command writes its last line and goes; the job keeps its place.

```
lease: this command was cut, the job was not: lease wait 418 gives its result, lease cancel 418 withdraws it
[143]
```

At 10:40 a new session asks once, and then waits in the background:

```
$ lease wait 418 --max 1m
lease: job 418 waits for free cores: it needs 4, and Anvil has 2. Wait on with: lease wait 418
[75]

$ lease wait 418
lease: job 418 runs, on commit b27e04f1 of main with nothing uncommitted, as the folder was at 10:31 (tree 5e0b7c41d9a2)

> tidebook@2.3.0 e2e
> node e2e/run.js

24 passed (5m 48s)
lease: the files it brought back are in /Users/alice/.oma/engine-room/cache/results/418
lease: job 418 ran on Anvil
[0]
```

The files are the report that `lease.json` names. They come back after a red run too, and stay for three days, with at most 3 GB for those of all jobs: above that the oldest go first, but none that came less than an hour ago, nor the newest. Only ordinary files come, never a link. `lease` writes nothing into your own folder. When they are too many, the result stands without them: `lease: the results of job 412 are over 500 MB and will not come back. Name fewer files under "bring" in lease.json`. That is said as soon as the command has ended and its files were counted, before anything is cleared up there.

**A job says when it began on what an earlier one has left.** The folders under `keep` in `lease.json` stay in the copy from job to job, so a build there can be green or red because of what was built before:

```
lease: job 418 runs, on commit b27e04f1 of main with nothing uncommitted, as the folder was at 10:31 (tree 5e0b7c41d9a2)
lease: job 418 began on Anvil with build products kept from job 397 (mac/.build). A clean run: --clean
```

`--clean` runs the command without them: the folders under `keep` go before it begins, and what `prepare` names runs again. Packages that `lease` itself brings from your folder are no products of a job and stay, and so do the Docker volumes that `volumes` names. It is always a new run, as with `--again`. The next job finds what this one has built.

- **Folders of packages are never named:** `node_modules`, `.venv` and `.yarn/cache`, wherever they lie. Any other folder under `keep` is, when an earlier job has left something in it that `prepare` has not emptied.
- **A job whose number is not known** or that came from the own line of a computer is called `an earlier job`.
- **A job in your own folder has no copy,** so `--clean` is refused there, and nothing runs: `lease: --clean is for a job on a copy. This one runs in your folder and finds there what lies in it. Nothing ran`.
- **A computer with an Engine Room before 0.14.0** does not know that word, nor does such a queue pass it on. The job runs there as before, and the command says so: `lease: job 418 did not begin clean: Engine Room on Anvil or where the queue is kept is older and does not know --clean`.

When the network was away for a while and something did not come home, the command says so, and the exit code is still the one of the job:

```
lease: the output above may lack its end, and files may be missing: not everything came back from Anvil. The result stands. For a new run: lease --again
lease: some of the files are missing: not everything came back from Anvil. The result stands. For a new run: lease --again
```

**Who goes first?** A landing: the check that finished work waits for, handed in with `--landing`. Then the project of which somebody said that it goes first (part 9). Then the one that has used the least in the last hour, and inside a project the shorter job. Whatever has waited for half an hour goes before all but the landings. When a part of one large work begins or ends, its next part comes behind the other jobs that wait by then and came at most half an hour after it (part 9). While cores come free for it, a job that is over before then may still start.

**One project does not fill a computer that others wait for.** Three of its jobs may run there at once (`copies` in `computers.json`). More of them start while nobody else waits who could run there, so no core stands empty for a project that has nothing to do. That holds only for jobs that are known to be over within ten minutes, and only on cores that your own work has left free during all of the last two minutes. So when a job of another project comes, it gets the next cores that come free, and those come soon. A job for the graphics card takes no cores from anybody, and only one runs at a time, so for it neither the ten minutes nor the free cores count, also when nobody knows how long it takes. All else holds for it too: it counts as one of the three, and it waits while another project waits that could run there, or while the disk has little room. Jobs that wait for quiet, for another system, or for memory that your own work holds do not count. With less than 30 GB of the disk free (`guestDiskGb`) the limit of three always holds, because each job may have a copy of the code with its own packages. 5 GB are reckoned for each copy that is new or may still grow.

**Your own work comes first.** `lease` sees how many cores and how much memory everything outside its jobs uses, on average over a few minutes. Jobs get what that leaves of the whole computer, less one core, and never more than their number. A short peak changes nothing, and a job that runs goes on. When your work has used fewer cores for two whole minutes, those are free for jobs at once, also after a computer was switched on and all its programs started. A shorter pause frees no more than the average does, and when your work goes on after a longer one, its cores count again at once. The cores also come back two minutes after your work has ended when it begins again a moment later: nobody can know that, and a job that began meanwhile goes on beside it. A job on the graphics card waits for no cores, but those that it uses, on the same average, are not given to other jobs while it runs.

**Cores by what is really used** is another rule for the same, and `computers.json` switches it on for one computer or for all: `"room": "by-use"`. Without that all limits hold as above. Where it is on:

- **The switch holds for a whole processor.** In the entry of Anvil it holds also for every computer that shares the processor of Anvil, unless the entry of one of them says `by-limits`.
- **What is free** is all cores, less one for every ten and at least one, less what your own work used in the last minute, less what each job uses. The only core of a computer is never kept free. A job counts with what its command usually uses when that is more, and never with less than half a core. One whose command was never measured counts with two cores in its first minute.
- **While a computer cannot measure,** its jobs count with what they were given or with what they last used, whichever is more. Your own work counts with its last number, and with a quarter of the cores at least.
- **While somebody is there, all jobs together use at most 70 % of the cores,** and all but the spare while nobody is. Nobody is there when the screen is locked, or when nothing was touched for ten minutes and no film or talk keeps the screen on. A computer that cannot tell counts as one where somebody is. So does a Mac whose Caretaker is older than 0.9.0, for as long as it is. How long nobody was there never leaves the computer: it says only whether the minutes have passed. When somebody comes, the lower number holds within about 20 seconds. No job that runs is ended or slowed for it. `gives` and `person` in `computers.json` change the three numbers for one computer.
- **One job may always begin** where none runs, on what is left there, when that is a whole core, or half of the only one.
- **No number of jobs is a limit,** and neither are `cores` in `computer.json` and the cores of the group. `"cores": 0` in `computers.json` still means that no job for the processor begins there, until its hour when it names one. The graphics card goes on taking jobs meanwhile.
- **While T3 Code answers late on that processor, nothing new begins there,** for half an hour at most: `T3 on Anvil answers late, so nothing new begins there until 17:20 at the latest.` Late means no answer in time, or two answers in a row that took two seconds or more. Only Caretaker knows it, so without Caretaker nothing is held. A job that has waited for an hour begins all the same.

**A job that runs steps back behind your programs,** on Linux and on a Mac, with all that it starts and also with `--here`: when both want the processor, yours get most of it. That does not reach into or out of a virtual machine, because the system outside does not see who is more important inside. On a Mac a virtual machine often runs in the same class as the jobs, so it shares the processor with them and does not go first. A long job on a Mac can take longer for stepping back, also when nothing else runs, on a Mac with 4 fast and 6 slow cores about a quarter longer with all cores and up to 60 % longer with one. So a command with `--alone` does not step back there, because it measures time. Its preparation does.

Heron has 10 cores and gives 6 of them to jobs. Alice may use 3 herself, and jobs still get all 6. Then she cuts a film that takes 8, and an agent hands in the Mac app:

```
lease: job 614 waits: other programs use 8 of the 10 cores of Heron. When it begins is not known. Go on with other work; this command ends with the result
```

The job starts by itself when there is room. That may be on fewer cores than it usually uses:

- **Half of them are enough,** when your own work leaves no more than that.
- **Beside other jobs too, when it is over sooner so.** The queue knows how long the job and those that run there usually take. A job that takes 90 seconds on 5 cores takes 150 on 3. It begins on the 3 that are free unless the other two come free within a minute, or another computer lets it end sooner. A job that takes longer than usual counts for as long again as it is late, and for two minutes at most. When one takes much longer than it usually does, the one that waits for it may wait for nothing. Only cores count that your own work has left free during all of the last two minutes, so no job begins so in a pause of your work. When nobody has ever measured one of these times, it begins so after five minutes. A job with `--alone`, one whose cores stand under `setAside` in `computers.json`, and a command that was never measured wait for all of theirs. The queue learns nothing from a run on fewer cores, so of a command that keeps beginning so it goes on knowing only what the earlier runs showed.
- **After half an hour the job has the next turn** on that computer. The cores that come free are kept for it, and it starts as soon as half of its cores are free, also one with a number under `setAside`. When your own work leaves less than half of them even without any other job there, the computer is not kept empty for it: the others go on until the hour is over. **After an hour any number is enough,** even one, and one also when your own work leaves none. So it does not wait for ever, however long the film takes.

The command says so when the job begins:

```
lease: job 614 runs on Heron on 1 of its 3 cores, because the others are in use
```

When it begins so because it is over sooner that way, the line ends with `because it is over sooner so`. Its time limit grows with the cores that it lacks.

**No job starts without enough free memory.** What counts is what the system calls free, the lower number of the last two looks, because one look can meet a pause. Beside other jobs a tenth of the computer's memory always stays free, and so does what the runs there are still expected to take. A job in a virtual machine has to fit into the memory of that machine too, and into that of the computer around it, the one that the group names as `alone`. When that one says nothing, the memory of the group is the most that one of them has. A computer that does not say what is free has all its memory less what everything outside the jobs uses on average.

A job needs the most that the last ten runs of its command held, also those on fewer cores. It is never less than the last three runs on all of its cores held. A run that was ended for its time or for lack of memory counts only when it held more than all others, and one that somebody withdrew does not count. A command that has only run on fewer cores than it wants is known by what it held there. When these words never ran, the number is what others under the same entry with `*` needed (part 7), and with neither it is 2 GB. Those two are only guesses: they hold the job back while other jobs run there, but for half an hour at most (`agedMinutes`), and they rule out no computer, a rented one neither. A command that says `memory` (part 7) needs 7 GB at least, also when its runs held less. With less the whole computer would become slow, and your own work with it. When your own work holds that memory, other jobs that need less go first meanwhile, also after half an hour:

```
lease: job 615 waits for memory: it needs 6 GB, and Heron has 3 to give. When it begins is not known. Go on with other work; this command ends with the result
```

**After half an hour, and at once where no job runs, a job may also begin by an easier rule.** Then only its last three runs count, and the last look at what is free, with 1 GB to spare beside the average of everything else. On an empty computer waiting would free nothing. So one large run among ten keeps nobody waiting for ever, and a computer that is always rather full still takes jobs one after the other. Below that no job starts, however long it waits.

**Several unknown commands do not start into the same free memory.** A run whose own words nobody has measured counts with what its entry suggests, or else with 2 GB, or with what it holds when that is more. That lasts until it was measured for about a minute. From then on it counts with what it holds. While such a run is there, or on a computer that shares its memory, another unknown job waits until 2 GB are free beside it, and a known one until its own number is. The line then says `Heron has too little to give`, and for an unknown job no number, because nobody knows what it needs. A known job waits for such guesses for about two minutes at most, also when new unknown ones go on coming. Several unknown ones that wait together start one after the other, about a minute apart, when there is no room for two. Nothing else follows from such a guess: `--now` starts all the same, no computer is rented for the job or preferred because it is rented, and none is kept for it, not even for a landing.

The 3 GB are what is left for one more job. The jobs that run may still fill what they usually need, and 1 GB stays free beside your own work, so a monitor of the system can show more. `lease status --all` says since when the job waits, and for what:

```
  1. cpu: job 615 of Heron "Tides page" brook/tidebook since 14:20, waits for free memory on Heron
```

**A job for the graphics card waits for all the memory that it takes.** Such a job can fill a whole computer within minutes, and only one runs at a time, so here nothing starts on the hope that it will fit. What it needs is what its last runs held, or what the computer where it was typed has measured, also for a job with `--here`. When its own words have not run yet, that is a guess: the middle of what others under the same entry with `*` held (the lower one of two), else 24 GB. A guess is never more than a quarter of the computer's memory, so 12 GB on one with 48. So a new job can start where people work, and a small computer with a card still runs such jobs. Beside that a tenth of the memory has to stay free, as for every job. After half an hour, or where no job runs, it may also begin with 10 GB beside it, or a sixth of the memory where that is less, when its last three runs held less than the others. This holds with `--now` too, and on an empty computer:

```
lease: job 617 waits for memory: it needs 12 GB and 5 more that stay free, and Heron has 10 to give. When it begins is not known. Go on with other work; this command ends with the result
```

When its runs held so much that it can never be free there, with the room beside it and what stays free beside your own work, waiting does not help, and the line says so:

```
lease: job 618 can never begin on Heron: for the graphics card it needs 52 GB and 5 more that stay free, and Heron has 48 GB in all. Take a smaller model, and change the words of the command with it, because the queue knows by them what a job needs. Withdraw this one: lease cancel 618
```

It is not ended by itself, because only its number is known, and what was measured may have been an accident. While a job for the graphics card runs, the queue keeps for it what it is expected to take and does not hold yet. Its own number lasts as long as it runs, and a guess until the run was measured for five minutes. Nothing is rented for a job that waits only for such a guess, and no computer is kept for it. After half an hour the computer is kept for a job for the graphics card, as for any other that waits for memory which jobs hold, and smaller ones wait there until it begins.

**A program of your own that takes much memory in a minute** can be named, with what it will take, in `~/.oma/engine-room/config/computer.json` of the computer on which you start it:

```
"own_programs": [{ "program": "image-model", "memory_gb": 27 }]
```

`program` is the name of the file that runs, or its whole path (`~/` counts as one). The system says which file that is, so a link does not count under a whole path, and neither does anything among the words of the command. A script is run by another program, such as `python3`, so its own name never counts as `program`. The words behind the program tell such ones apart:

```
"own_programs": [{ "program": "python3.12", "with": ["main.py", "3941"], "memory_gb": 30 }]
```

Each word in `with` has to be one whole argument of the program, in any order. An argument that is a path also fits by the name of its file, so `main.py` fits `/srv/studio/main.py`, but neither `main.pyc` nor `--log=/srv/main.py`. So `python3.12 -B main.py --port 3941` counts, and `python3.12 lib/cli.py serve` beside it does not. A program whose arguments the system does not show never fits an entry with `with`. When a program fits two entries, the one with more memory counts. Engine Room 0.7.0 passes over `with` without a word and counts every program with that file, so update a computer before you write it there.

The same list can stand in the entry of that computer in `computers.json` of the queue (part 14), and then it holds in place of the one here. `~/` means nothing there: a whole path begins with `/`.

On a Mac a program that shows its variables to nobody, and that has outlived the job which started it, counts as one of yours too.

While one runs under your account outside of a job, the queue keeps for it what it does not hold yet: the memory named here less what it and its children hold. Computers that share a processor share the memory too, so it is kept on all of them. From the next look, a few seconds later, no job starts there that does not fit beside it. When it leaves nothing, no job starts at all, also none whose memory nobody knows. Jobs that run go on. The job that waits says why:

```
lease: job 616 waits for memory: it needs 6 GB, and Heron has 3 to give. Some is kept for the person's own work there. When it begins is not known. Go on with other work; this command ends with the result
```

`lease status --all` says `waits for memory on Heron, which is kept for the person's own work there`. Which program it is stands only in the `lease status --all` of the computer where it runs, and nobody else is told: `kept for your own work: 27 GB for image-model`. Words from `with` stand behind it: `30 GB for python3.12 with main.py 3941`.

A system can also say of itself that its memory is short. While it does, no job begins beside others there, and once it stops they go on at once. A job on an empty computer begins all the same, unless the system has no memory left at all.

**Who cannot wait** types `--now`, as an agent of Alice's brother Till does. His work runs only on his own laptop, which is busy:

```
$ lease cpu --now -- make figures
lease: no computer takes this job now, and --now does not wait: job 419 is withdrawn
[75]
```

For the graphics card it says what is missing, when that is memory:

```
lease: no computer takes this job now, and --now does not wait: Heron has 10 GB of free memory, and this job for the graphics card needs 52 and 7 more that stay free. Job 619 is withdrawn
```

Before a job is handed in, this computer takes a copy of the files and looks through them (part 12). `--now` gives it five minutes for that:

```
lease: --now does not wait longer than 5 minutes for this computer: this computer looks through the code for passwords and keys. The job was not handed in, and nothing ran
[75]
```

Before it ends, it ends Git and whatever else it has started for this, with a filter that hangs in Git, and takes its copy away. A command that is cut before its job is handed in does the same, whether that was in a terminal or by its number. Neither takes longer than five seconds for that.

## 4. The same thing twice

At 10:55 another agent reviews commit `b27e04f1`, which the agent "Tides page" has made, and wants to see the tests pass.

```
$ lease cpu -- npm test
lease: a result from the queue's memory, not a new run: the same command on exactly this code ended green at 10:12 on Anvil, as job 412 of "Tides page". For a new run: lease --again

> tidebook@2.3.0 test
> node --test

# tests 142
# pass 142
# fail 0
lease: job 421 took the result of job 412
[0]
```

This happens only with commands that `lease.json` names, for 24 hours, on the same tree, or until its files had to go for room (part 17). The result comes from the queue and not from the agent that wrote the code. It is only as honest as the job was: all jobs share your account, so a bad package in one project could report green for another.

A red result is never given again. The command runs, after this line:

```
lease: the same command on the same code ended red at 11:16 on Anvil (job 429 of "Tides page", exit 1); a red result is not taken from memory
```

Two agents who ask at the same time get one run. The second reads:

```
lease: the same command on the same code already runs as job 478 of "Tides page" from Heron; both get its result (lease --again asks for a run of its own)
```

### The code has changed since

At 11:02 the agent hands in the browser tests, and at 11:04 again, after one more change:

```
lease: job 424, the same command on older code, still runs; lease cancel 424 ends it
```

Only the agent knows whether the older result is still worth something. Here it is not, and job 426 starts at once:

```
$ lease cancel 424
job 424 is being ended; its place is free once its programs are gone
[0]
```

The older command ends with `lease: ended by lease cancel` and 76. An older job that still waits gives up its place by itself, also with 76:

```
lease: the same command was handed in again from this folder and takes this one's place as job 426
```

## 5. Red

| What the agent reads | Exit code | Is it about the code? |
|---|---|---|
| `failed (exit 1)`, and `was in order` | the command's | Yes, as far as anybody can tell from outside. |
| `failed (exit 1) on Anvil` | the command's | Mostly. The line above it says what may be behind it. When in doubt, repeat what failed with `--here`. |
| `ran longer than` | 124 | A loop, or a first run that needs more time. |
| `the command hung` | 124 | Mostly: it waits for something that does not come. |
| `is almost full` | 124 | When the command prints without end. Else somebody has to make room on that disk. |
| `as a last resort` | 124 | Mostly: it took more memory than the computer had. |
| `was not found on any computer` | 127 | A typing mistake, or something that is not installed. |
| `failed (exit 137)`, and no reason | 137 | The system ended it, mostly for lack of memory. |
| `did not run` | 76 | No. |

### A test failed

11:16, on Heron:

```
$ lease cpu -- npm test

not ok 57 - low tide of the next day
# tests 143
# pass 142
# fail 1
lease: job 429 failed (exit 1). Anvil was in order, so look for the cause in the job
[1]
```

A computer was in order when it had enough memory the whole time, never went silent, and nothing held the job still. Exit code 137 never says so, because the system ended that job. When it was not in order, when an older queue cannot say it, and always after a run on a rented computer (part 13), the command says instead that the red result comes from another computer:

```
lease: this red result comes from Anvil, another computer: other system, other speed, other programs. Before you mend anything, repeat what failed in your own folder: lease --here ...
lease: job 429 failed (exit 1) on Anvil
```

Whoever doubts it all the same repeats what failed. It is red here too, so it is the code:

```
$ lease --here cpu -- npm test -- test/tides.test.js
lease: job 430 runs in your folder

not ok 3 - low tide of the next day
# tests 9
# pass 8
# fail 1
lease: job 430 failed (exit 1) on Heron
[1]
```

**A job that something else holds still for some seconds goes on afterwards.** Nobody takes it for dead meanwhile. Another program may rely on that wherever `lease status --json` says `"form": 1`.

**A job that was held still says so when it ends red.** Some computers have a guard that stops busy programs for a while, for example when the disk cannot keep up. The clock goes on meanwhile, so a test with a time limit can go red although nothing is wrong with the code. This line comes before the one about another computer, and also with `--here`:

```
lease: this job stood still for 52 s, because something on Anvil stopped it for a while. A test that timed out may be red for that reason alone
```

The seconds are those that the system counted. Less than one second is not worth a line, and a system that does not count them says nothing.

`--here` waits for a place on this computer like every job. It is for a command that went red as a job in the last 24 hours, whoever handed it in and wherever it ran, and for a part of one that the same agent handed in. It is for what cannot be a job: work in a container that you started, a place to write to outside the repository, a script that names a path of this computer. And it is for every command that a line of `lease` sends there. It is for every command of code that runs nowhere else anyway: a card keeps it on this computer or names its repository under `as_you` (part 12), no card names it, or its folder is no repository. Where only one card lies on the computer, such a folder belongs to its area, and that card decides. The same holds for a copy of code that a card keeps. Anything else is refused:

```
lease: --here is for repeating what has just failed as a job, and for what cannot be a job; this is neither. Without --here it runs on a copy of your code. Nothing ran
[2]
```

In your own folder your containers and volumes are yours. A command there may use all of them, whatever the settings of the project say. When it ends, also because its minutes are over, the containers that it made go. Everything that was there before stays, also when the command put a newer one in its place, and so does every network and every volume with a name. When Docker does not answer, nothing is cleared up, and the answer says so (below). Every command clears up only after itself, so two that use one container need one that was there before them.

```
lease: Docker did not answer in time, or it is not on this computer, so nobody saw what this command made there. Containers that it has started are not cleared up. Look with docker ps, and remove what you do not need
```

### It ran too long

```
$ lease cpu -- make tables

table 1 of 38
table 2 of 38
lease: the job ran longer than 30 minutes and was ended. If it is healthy and only needs more, hand it in with lease --minutes <more>
lease: job 433 was ended on Anvil
[124]
```

### It hangs

11:52, on Anvil. A test waits for a server that nobody started.

```
$ lease cpu -- npm test -- test/live.test.js

waiting for the server on port 8080
still running: npm test -- test/live.test.js
still running: node --test test/live.test.js
lease: the command hung: for 5 minutes it did no work (under 2 % of one core) and printed nothing, so it was ended. What it still ran stands above. If this command only waits for something, its project's settings can allow longer ("quietMinutes")
lease: job 440 was ended on Anvil
[124]
```

**Work that nobody can measure is never called hung.** A command that works in a container which was there already, such as `docker exec … npm test` with `--here`, does nothing itself, and `lease` cannot see what the container does. It is ended only by its limit of minutes, or when the project itself names `quietMinutes` for it.

When such a command is ended, only the `docker exec` ends, and the answer says so:

```
lease: what the command had started inside the container was not ended and may still run there. End it in the container, or start that container again
```

### A disk is almost full

A command that prints without end would fill any disk. With less than 2 GB free nobody takes more of its output, and the job ends:

```
lease: the job was ended, because the disk of Anvil is almost full and has no room for more of its output. Make room there, or let the command print less
lease: job 617 was ended on Anvil
[124]
```

The line names the computer whose disk it is: the one where the job ran, `the computer that keeps the queue`, or `this computer`. `lease wait 617` still gives what was printed until then.

### The computer has hardly any memory and disk left

A job that takes more and more memory makes a computer swap, and the swap fills its disk, until nobody can work there. As a last resort Engine Room ends one job then:

```
lease: the job was ended as a last resort, because Anvil had only 2 GB of memory and 11 GB of its disk left. It held 52 GB of memory. Type it again when more is free there, or make it smaller
lease: job 618 was ended on Anvil
[124]
```

- **When:** less than 3 GB of the memory and less than 15 GB of the disk are free on the same computer, in two looks in a row. It looks every two seconds. One of the two alone ends nothing, and as soon as either has room, both looks have to come anew. A look that the system does not answer counts neither way, because a computer that is short of memory hardly answers. The two short looks may lie 30 seconds apart at most, by the wall clock, so what was seen before a sleep does not count after it. On a computer with less than 30 GB of memory the first line is a tenth of what it has.
- **Which:** the job there that holds the most memory at that moment. What Linux has swapped out does not count, because its end would give back no memory. A Mac says only both together, and there the swap lies on the same disk and comes back. The job has to hold at least a tenth of the computer's memory. When none does, nothing is ended, because the end of a small one gives back too little. Programs that are no job of Engine Room are never ended, however much they hold.
- **One:** after it nothing more is ended there for 30 minutes, whatever the numbers do. What grows may be a program of the person, and then one job after the other would go for nothing.
- **When the largest is already ending:** no other is ended until it is gone, because what it gives back comes by itself. So a largest job that takes long to end holds the last resort up.
- **What is not known:** when the system has not said for more than a minute what a job holds, that job is not ended. It may hold little by now.
- **How:** its programs are asked to end, and after 10 seconds the system ends whatever is left, also when somebody cancels the job meanwhile. Most of what it would still have tidied up is tidied by Engine Room. From the moment at which both are short that takes about 15 seconds, and up to half a minute when the computer hardly answers.
- **After it:** the job does not run again by itself, and whoever waited for the same run hears the same. The next one of the same words waits until as much is free as this one held, but for no more than a third of the memory of the computer where it ran. So it can start again, also when somebody has made it smaller, and then shows a new number. Other commands under the same entry learn nothing from it.

The computer itself decides this and asks nobody, so it holds also while the queue does not answer. The two numbers are `lastMemoryGb` and `lastDiskGb` in `computers.json` (part 14), and 0 in either switches it off. A computer that decides alone uses 3 and 15.

**What a job holds** is what the system counts for its programs. On a Mac that includes what is compressed, swapped out or held for the graphics card. It does not include files that a program only maps into its memory, what a job's containers hold in the virtual machine of Docker, or work that it hands to a service of the person. On Linux it includes the job's containers, and neither swap nor the memory that a graphics card has of its own, which is not the computer's.

**Each computer looks at itself.** A virtual machine sees only the memory and the disk that it was given. When all of the Mac around it is short and only the machine inside runs jobs, the machine notices nothing, and the receiver of the Mac has no job to end. So nothing is ended there.

### A program is missing

12:20. `npm run docs` calls `pandoc`, which Heron has and Anvil has not:

```
$ lease cpu --system any -- npm run docs
lease: the settings of brook/tidebook name no such command, so it runs on a copy of your code, prepared as the project's other commands are; only its output comes back, not the files it makes
tools/docs.sh: 3: pandoc: not found
lease: job 443 stopped because pandoc is missing on Anvil, and Heron has it. It runs again by itself. To go there at once: "programs": ["pandoc"] in lease.json
lease: job 443 runs again from the beginning; what stands above is from the run that was lost

12 pages
lease: job 443 ran on Heron
[0]
```

When no computer has it, the red result comes as soon as the others have looked, after 10 seconds at the latest, with this line:

```
lease: eslnt was not found on any computer that this job may use: a typing mistake, a package that is not installed in the project, or a program to install
```

A job finds the programs that you find on that computer, also those in your home folder there.

## 6. What a job gets

| In a job | What to know about it |
|---|---|
| a copy of your project as it was when you typed the command, with the history of that commit | What the job changes there stays there. Files that `bring` names come back (part 7). |
| your programs, on your path | `programs` in `lease.json` says which ones a command needs, so it goes to a computer that has them. |
| your home folder, with the keys and sign-ins that lie in it | On another computer it is your home folder there. On a Mac a job does not reach your keychain. A command that needs it runs with `--here`. |
| a few variables, such as `PATH` and `LANG`, and what `lease.json` sets | None of the others that you or your agent have, so no token that stands in one. |
| a temporary folder of its own | It goes with the job. |
| your network | It is the same as for every command that you type. |
| a number of cores | On Linux its programs together never use more, and no container does alone. Two busy containers can. A Mac cannot hold a program to a number. |
| on Linux, your Docker | What the job makes there goes with it, but for the volumes that `volumes` names (part 7). |

When a job ends, its programs, its containers and its temporary folder go. A service that it handed to the system may live on, and on a Mac so may a program that copies itself without end, or one that lets go of the job at once and does not both name its temporary folder in its command and write into it. A development container is only stopped: it stays with the copy, so that the next run starts fast, and goes with it.

**A token in a variable does not reach a job.** A test that needs one is mostly a mistake in the command, so look there first. A command that does need one runs without `lease` when it is light. A heavy one goes red as a job first, and then runs with `--here`, which keeps your variables. When all heavy work of a repository needs your own folder, a card names it under `as_you` (part 12).

At 12:52 an agent on Anvil runs a check that takes its sign-in from the variable `NPM_TOKEN`:

```
$ lease cpu --system any -- npm run release-check

npm error code ENEEDAUTH
npm error need auth This command requires you to be logged in.
lease: "This command requires you to be logged in" may mean that the command wants a sign-in from a variable, and a job gets none of yours. A test that wants one is mostly a mistake in the command: look there first. If it does need one, a light command runs without lease, a heavy one with lease --here. This goes by the words above and can be wrong
lease: job 457 failed (exit 1) on Anvil
[1]
```

It does need one, so at 12:55 the agent repeats it with `--here`.

`lease` knows a few such phrases, and what it quotes is its own list and never the job's line. When a tool says it another way, there is no such line.

## 7. The settings of a project

A project needs no settings. With them its agents type less, its files come back, and what has passed is remembered. They stand in `lease.json` in the root of the repository. This is the whole file of `brook/tidebook`:

```json
{
  "form": 1,
  "notSecret": ["test/keys/*"],
  "jobs": [
    { "command": "npm test *",
      "name": "Unit tests",
      "system": "any",
      "programs": ["node>=24"],
      "prepare": "npm ci",
      "prepareAgainFor": ["package-lock.json"],
      "keep": ["node_modules"] },

    { "command": "npm run e2e *",
      "name": "Browser tests",
      "system": "linux",
      "programs": ["node>=24", "docker"],
      "prepare": "npm ci",
      "prepareAgainFor": ["package-lock.json"],
      "keep": ["node_modules"],
      "bring": ["report/*"],
      "minutes": 20 },

    { "command": "npm run build:mac",
      "name": "The Mac app",
      "system": "macos",
      "bring": ["dist/Tidebook.dmg"] }
  ]
}
```

| Field | What it says |
|---|---|
| `form` | the version of this file; the only field that a file must have |
| `notSecret`, `history` | files that only look like a password; branches that jobs need beside their commit |
| `command`, `name` | the command as it is typed in the root (a word with a space in it stands in quotes), with `*` at the end for any more words, or `*` alone for every command that no other entry names; what it is |
| `system` | `linux`, `macos`, or `any` for what runs the same everywhere |
| `needs` | `arm`, `memory` (over 7 GB: counts as 7 GB at least, for what no measurement sees, such as a virtual machine that the system starts beside the job) |
| `programs` | what has to be there (part 5): a program by its name, with a version when it matters, or a file or folder by its whole path, which takes no version; `docker` means Linux |
| `prepare`, `prepareAgainFor`, `keep` | what runs in the copy before the first job there; files after whose change it runs again; folders that stay for the next job, unless it is typed with `--clean` (part 3) |
| `volumes` | Docker volumes that jobs share and that stay, such as a store of packages, each by its name. It needs `docker` among the `programs`. A job may use exactly these, whoever made them, but not one that stands for a folder of the computer, and none of them is ever removed: a job that tries hears `volume-stays`. One that a job makes first carries the label `engine-room.shared`. A client's job on another computer than the one where it was typed gets one of its own instead, which goes with the job |
| `bring`, `env` | files that come back, such as `report/*` or `$TMPDIR/logs-*`; a folder comes with all that is in it. Two files of one name both come: the one from `$TMPDIR` then lies below `TMPDIR/`. Variables and their values, never a secret |
| `minutes`, `quietMinutes` | how long it may run, when 30 is too short; how long it may do nothing, when 5 is too short |
| `cores` | how many cores it gets, for a command that takes all it is told and is no faster for it. Without it they are measured. It counts where jobs get their cores by what is really used (part 3), and an Engine Room before 0.13.0 calls the whole file wrong for it |
| `shares` | how the command does a share of its work, and how many shares there may be, from 2 to 64, such as `{ "words": "--share {k}/{n}", "most": 10 }`. The words stand behind the command, without quotes, and both signs have to be there. The queue then has several computers do it at once (part 9) |
| `remember` | `false`: a green result is not given again, because it depends on more than the code |
| `gap` | an exit code that does not count as red: "it did its work and found something" |
| `rent` | `false`: this command cannot work on a rented computer, for example because it needs your own network or a file outside the repository. It says nothing of who may see the code: the card of the area does. In the entry `*` it counts for nothing. `"large"`: a rented computer with 8 cores, at twice the price. `true` in an older file says no more than the card does (part 13) |
| `on` | what differs on `linux` and on `macos`, for an entry with `"system": "any"`. See [below](#one-command-and-another-way-on-each-system) |

### One command, and another way on each system

The check of `brook/harbour` runs directly on a Mac, with the compiler there. On Linux it runs in a container, and needs nothing but Git and Docker. It is one check, and its entry says both ways:

```json
{ "command": "npm run check *",
  "name": "The whole check",
  "system": "any",
  "minutes": 20,
  "on": {
    "linux": { "command": "sh tools/in-container.sh check *",
               "programs": ["git", "docker"],
               "volumes": ["harbour-npm"] },
    "macos": { "programs": ["node>=24", "swift"],
               "prepare": "npm ci",
               "prepareAgainFor": ["package-lock.json"],
               "keep": ["node_modules"] } } }
```

The agent types what it always typed, and the first computer that can take the job in its own way gets it:

```
$ lease cpu -- npm run check --only tides
lease: job 418 is handed in. If this command breaks off, type: lease wait 418
lease: job 418 runs on Anvil (Linux), on commit b27e04f1 of main with nothing uncommitted, as the folder was at 10:12 (tree 5e0b7c41d9a2)
…
lease: job 418 ran on Anvil (Linux)
[0]
```

- **What may stand there:** `command`, `programs`, `prepare`, `prepareAgainFor`, `keep`, `env`, `volumes` and `bring` under both systems, and `rent` only under `linux`, because no Mac is ever rented. All else is said of the command, not of a system, and stands in the entry.
- **Where a system says nothing, the entry holds,** field by field. A field that stands there replaces that of the entry and is not added to it: `"keep": []` keeps nothing. A system that is missing in `on` runs as the entry says.
- **Each way is judged as an entry of its own.** The same rules hold for it as for the entry: no password, no command that acts outside, and volumes only with `docker`. A way whose command has what looks like a password keeps the whole job at home, whichever system it is for. A way may name files of the repository alone, because nothing goes along for it: a path outside is refused as a typed one is (`not-there`), or with the sentence below. A way that goes on in a container with `docker exec` is refused on a copy, and runs with `--here`. Docker under `macos` is a mistake, also when it comes from the entry. Without `on`, `docker` in an entry means Linux, and with `on` it means that for `linux` alone.
- **The words that the agent typed go over as they were typed.** When `command` of the entry ends with `*`, that of each way has to as well, and the other way round. What stood for the star is put behind the other command word by word, each as one argument, and no shell reads it again: `--only "high tide"` stays two words. A way with `*` alone runs what was typed.
- **The command of a way is split into words at its blanks, and no shell reads it.** Quotes hold a word together. What only a shell understands, such as `&&`, `>`, `$HOME` or `CI=1` before the command, is a mistake in the file. Whoever needs it writes the shell down: `sh -c 'npm run build && npm test -- "$@"' sh *`.
- **Each way is prepared, kept and measured by itself.** The copies that stay for the next job differ for each system. So do the cores, the memory and the time that earlier runs have shown, and what was red last (`LEASE_RED_LAST`). What one system has shown counts on the other only as a guess, while nothing is known there. The first run there replaces it.
- **Nothing of one way reaches the other.** When a job goes back to the queue, because its computer is gone or its memory was too little, it may begin on the other system. It gets a fresh copy there with the other preparation, variables and files. What it lacked in memory was learned on one system, so the other starts with what is known of it there.
- **The words that are typed decide first.** `--system linux` or `--system macos` takes only that way, and `--here` takes that of the computer where it is typed. Code that may not leave its computer runs in the way of that computer. The guard (part 8) looks at what was typed, as before. A job that stays at home names its system too, and what was red there goes first the next time. Inside another job the command runs as it was typed, like any other there. When no queue can be reached and the command runs in the folder, it takes the way of that computer, and nothing is prepared.

**What has passed already** is asked for the same words and the same files. Whoever types the command without `--system` has said that either system will do, so a green of either counts, and the line names the system: `lease: a result from the queue's memory, not a new run: the same command on exactly this code ended green on Anvil (Linux), as job 418. For a new run: lease --again`. With `--system macos` only a green that was asked for with `--system macos` counts. So whoever needs to know of the Mac can ask for it, and never hears of Linux.

**In shares** each share goes to either system, and is prepared for the one that it gets. Its line says which: `lease: share 3 of 8, on Anvil (Linux), 2 min 10 s, red`. The result is one. `lease --red` runs each red share again on the system where it was red, and a share that did not run on either. A job without shares runs again on the system where it was red. What goes first in the next run (`LEASE_RED_LAST`) comes for each system from the shares that ran there.

**While it waits** the job says what it waits for, as any job does. Each computer is judged by the way of its own system: `it has no swift` is said of a Mac, and never of Anvil. That a computer of the other system is free (part 3) is said only when `--system` was typed, because without it that computer may take the job anyway. The queue does not know then what the way there needs, so it says only that the computer is free. A share that `--red` runs again on its system says nothing of it.

**While it runs** `lease status` names the system beside the computer: `runs on Anvil (Linux)`. In `--json` and in the record this is `on_system` (part 15). `system` stays what the job asked for, `any`, so no reader of it has to change.

**A rented computer** takes the way of Linux. Its `rent` counts, and without one that of the entry.

**An older Engine Room never runs the wrong way.** An older `lease` calls `lease.json` wrong for the field `on` and runs nothing. So a project adds it only when every computer where its commands are typed has 0.19.0. A computer that is older gets no such job, and the job goes to another one. When no other one can take it, or when an older Engine Room keeps the queue, the command says so:

```
lease: job 418 can never run: Gable has an older Engine Room, which does not know "on" in lease.json. Withdrawn
lease: job 418 can never run: the queue is kept by an older Engine Room, which does not know "on" in lease.json. Withdrawn
lease: job 418 can never run: this computer still runs an older Engine Room, which does not know "on" in lease.json. Withdrawn
```

The third one comes when only the program in the background of the computer where the command was typed is older. An older queue rents nothing for such a job. When a queue goes back to an older version while a job with `on` is there, the computer that gets it does not run what was typed: it lets the run pass, and the job ends as one that can never run. What was learned for each system is passed over by 0.18.0 and never mixed into its own numbers, so there is nothing to do before going back.

**Both ways can be looked at** before anything runs:

```
$ lease project try -- npm run check --only tides
Project brook/harbour, job "npm run check *", settings in lease.json
  runs on a copy of your code
  runs on Linux and a Mac, and may go to Anvil, Heron, or a rented computer
  is ended after 20 min
  on Linux:
    runs "sh tools/in-container.sh check --only tides"
    needs git and docker
    shares the Docker volume harbour-npm
  on a Mac:
    runs as it was typed, prepared with "npm ci"
    needs node 24 or newer and swift
Nothing ran
```

A path of a way that lies outside is named when the command is typed:

```
lease: this command cannot be a job: "on" in its settings names /tmp/quick.json, which is not in the repository, and nothing goes along for it. Hand it in with --here: it then runs in your folder. Nothing ran
```

A mistake is named with its place:

```
lease: /Users/alice/harbour/lease.json is wrong:
  job 1 (npm run check *), on linux: "command" has to end with * as the command of the entry does
  job 1 (npm run check *), on macos: "programs" names docker, and no job has Docker on a Mac
Mend it there and type the command again. Nothing ran
```

**A repository that may not get a file of yours,** such as a client's, has the same file on your computer, under its address: `~/.oma/engine-room/config/projects/example.com/osprey/booking.json`. When there are both, the one in the repository counts. `lease project try` names the one that it read: `Project osprey/booking, job "npm run check", settings in ~/.oma/engine-room/config/projects/example.com/osprey/booking.json`.

**A clone of a folder on your disk** has a path as its `origin`, and a path names no project. When exactly one address stands among its other remotes, the settings are looked for under that one. Such a clone is still a repository without an address for everything else: its code stays on this computer, whatever the cards say of the other remote. When no other remote has an address, or two have different ones, the job runs without settings. It says why when settings stand on this computer that can be meant: under one of these addresses or, without any, for a project with the name of either folder:

```
lease: no settings were found for tidebook, because its origin is a folder and no address, so it runs on a copy of your code; only its output comes back, not the files it makes
```

`lease project try` says it too: `Project tidebook, without settings, because its origin is a folder and no address`.

`lease project format` prints this list, on one laptop without `system`, `rent` and `shares`. A command needs no number of cores: `lease` measures the cores in the last three runs of a command and the memory in the last ten. An unknown one gets two cores and counts with 2 GB for its first minute, and one that used up what it got gets up to twice as many the next time, without waiting for more than it had.

**A command with other words each time,** such as `npm test src/tides.test.ts`, is not unknown when its entry ends with `*` and others have run under it. Until its own words have run, it counts with what the last ten runs under that entry show: as many cores and as much memory as eight of ten need, so that the largest one does not set the number for all and most still fit (of fewer than five runs, the most), and the middle of their times. A run that used up its cores counts there as if it had needed twice as many, until three of the ten had more than it. So a single greedy command does not raise the number for the others. All this is a guess about the new words. So the run is still weighed after a minute, and gets the cores that it really uses, as far as they are free. What was learned is forgotten 14 days after the last run, as with the words of a command.

What failed last can go first: a test runner that prints `LEASE_RED: <name>` for each red test finds the names in the variable `LEASE_RED_LAST` the next time. Each stands on a line of its own. That holds for the same command in the same folder within a day, and not with `--again` or `--alone`.

**Without the file** a command says its system, when there are several computers:

```
$ lease cpu -- npm test
lease: say what this command needs: lease cpu --system any|linux|macos -- ... (any: it runs the same everywhere; linux or macos: it needs that system). Its project's settings do not name it. Nothing ran
[2]
```

On another computer the copy is prepared by the lock file of the package tool: `… prepared with npm ci because there is a package-lock.json; …`. When `node_modules` of the folder can move, it goes along instead, but to no rented computer (part 13).

**When the file is wrong,** all mistakes come at once. The file in the agent's folder counts, committed or not.

```
$ lease cpu -- npm test
lease: /Users/alice/tidebook/lease.json is wrong:
  job 2 (npm run e2e *): there is no field "tools"; lease project format lists them
  job 3 (npm run build:mac): "minutes" is a whole number of minutes, at most 600
Mend it there and type the command again. Nothing ran
[2]
```

## 8. Heavy work beside the queue

An agent can forget `lease`. `lease guard on` makes a computer watch for that. It is off until somebody switches it on, because it ends programs.

At 13:30 an agent on Anvil types `npm test`. After a minute of processor time the command ends:

```
$ npm test

not ok 88 - import of a whole year
lease: this command was ended (npm test). It used 60 seconds of processor time outside the queue, which is all a test run, a build or a check may use there. Hand it in, from the root of the repository:  lease cpu -- npm test
lease: red results in the output above may come from this end, not from the code, and what the command had changed for a while may still lie in the folder: look at git status. One test file at a time runs freely
[143]
```

On a Mac the command ends with 143 and without these lines, because nobody can write into its output there. The plugin tells the agent instead: Claude Code and Copilot let it run something after each command that failed, and it asks this computer whether the guard has just ended something of that session. The agent then hears the same two lines beside the failure, once, and within a minute of the end. It hears nothing when the guard is off, when the lines stand in the output already, when `lease` does not answer within two seconds, and when only programs of macOS itself ran, because they do not show whose session it was. `lease guard` has the lines then. What another session ran is never named. When one agent has started another, what the inner one ran is told to the inner one alone, and to nobody when that one does not name its session.

Codex has no such event: its only one after a command comes after every command, and that would slow each of them down. There, without the plugin, and for a command in the background of Claude Code, `lease guard` prints the same lines.

Other heavy work of an agent is not ended, and the guard says nothing about it.

The guard never touches a job, what a person typed in a terminal, what Git runs at a commit, or a daemon that a build tool keeps. It also leaves a command that is itself a watcher or a server, such as `npm run dev`, or `npm run test` when that becomes `vitest --watch` by way of shells, `npm run`, `node --run`, `make`, `wireit`, `lerna run` and the like. A watcher that a script of the project's own starts, such as `node build.mjs` that becomes `tsc --watch`, looks like a harness with its server, so it does not spare the run. A server that a test tool starts for its own tests does not spare the run. When a shell or a task starts a server and a test run side by side, the guard judges the test run by itself and leaves the server. It ends a test run, a build or a check only when the agent has typed it, itself or by a shell, `npm run`, `make` and the like. When another program has started it, that one goes on. A command that `lease.json` of the project names counts as such a run. In doubt it ends nothing.

**What a run starts in a session of its own counts for it.** Test tools often start a browser or a server that way. Its processor time counts for the run as long as its parent still belongs to the run, and what it used stays counted when it ends and its parent has waited for it. The time of a job, of an agent, of a known daemon and of all below these does not count.

When such a run is over its minute, the guard ends the run and leaves what has a session of its own, with all below it. Nothing tells the guard whether that is a browser for the tests or a server that is meant to stay. The run is asked to end first and has a few seconds, in which most test tools close their browser themselves. When it starts something after it was asked, such as `docker compose down`, it has half a minute for that, also when that has a session of its own, which the guard then leaves too. What a run leaves behind has lost its parent: it counts for no later run, and the guard never ends it. On a Mac the guard does not see which programs have a session of their own, so there they count as well, but end with the run.

**On a Mac the guard cannot see everything.** macOS shows nobody the variables of its own programs, such as `/bin/bash`, and the mark of a job is one of them. For a script that only such programs run, the guard asks the agent above it, or the nearest program above that one which shows its variables. When that one is of no job, and no `lease` and no job stands between, the script is of none either, and it ends like any other. Doubt stays in two cases, and then the script goes on:

- Nothing above it shows its variables.
- A program in it has the mark of a job, and no `lease` has started that program.

Whoever sets `LEASE_RUN` by hand for a script of `/bin/bash` is not protected by it on a Mac. Hand the work in with `lease` instead.

---

## 9. Several computers

Whoever has one computer can stop here and go on with [part 16](#16-before-you-trust-it).

Alice has four. Anvil runs Linux and gives 8 cores to jobs. Heron, her MacBook, gives 6. Gable, with Linux and 4 cores, is the computer of a client, Osprey Ferries. Kettle is small and always on; it keeps the queue and gives no cores. Up to three more, Rented 1 to 3, are rented by the minute, with Linux and 4 cores each. Her brother Till has brought his laptop Skiff into the queue, for his own work.

One computer keeps the queue. The others ask it, and it calls none of them.

```
$ lease share
Kettle keeps the queue from now on, at kettle.example.com, port 4600. It gives none of its own cores: lease share --cores 2 would.
Type this on each computer that should come in, within an hour. It works once:
  lease join kettle.example.com:4600 7KQ4-M2XD
[0]
```

```
$ lease join kettle.example.com:4600 7KQ4-M2XD
Nothing here says whose work this computer does. A name for it [Own work]:
Anvil is in the queue: Linux, no graphics card, 8 of its 12 cores for jobs.
It does the work of Own work: ~/.oma/areas/Own work.json says so. Code typed here stays here until that file names its repository.
[0]
```

That file is a card; part 12 shows a whole one. `lease join` writes it for your own work, so on a client's computer put the client's card there first. `lease join --cores 6` changes how many cores Anvil gives. It gives fewer when your own work leaves less than that (part 3).

A computer that comes in this way decides only about itself: it can end its own jobs and go out of the queue and back. Kettle may do that for all of them. Alice can give Heron the same right, on Kettle:

```
$ lease key "Heron" --may steer
Heron may now end the jobs of other computers, take computers out, switch renting on and off, and read the whole record. So may every program of your account on Heron, a job there too.
Take it back: lease key "Heron" --may look
[0]
```

On another computer the command says where to go:

```
$ lease out "Anvil"
lease: Skiff decides only about itself. Type this on Anvil, or on the computer that keeps the queue. Nothing changed
[1]
```

`lease leave` ends it, on the computer that goes:

```
$ lease leave
Anvil is in no queue any more, and has a line of its own
[0]
```

It is refused while a job that was typed there waits or runs, or a job of another computer runs there. A pause that holds only this computer, or that it began for its group, ends when it leaves, and the answer says so. When the queue does not answer, the computer goes all the same, and the answer says what to type on the one that keeps the queue. That is also the way to let go of a computer that will never answer again:

```
$ lease leave "Anvil"
Anvil is no longer in the queue, and its key opens nothing any more
[0]
```

That works only for a computer that is silent or asleep, and only when none of its jobs is open. In its first minute the queue does not know yet who is silent. It says so, and nothing changes. The one that keeps the queue cannot leave it, and no other computer can let go of a second one.

For a while, there is `lease out`, here typed on Heron:

```
$ lease out "Anvil"
Anvil is out of the queue: nothing new starts there, 2 jobs run to the end
[0]
```

Where several computers share a processor (part 11), the one that their group names as `alone` stands for all of them. `lease out` and `lease in` typed there without a name, or with the name of the group, mean the whole group, and the answer names everyone who is out. The others of the group decide only about themselves. A pause of the whole group ends only for the whole group: `lease in` for one of the others ends what that computer began itself, and says that this computer is still out. Typed on another computer it is refused with 1 when only the pause of the group holds that one. When the computer that began it leaves the queue, its pause ends for all of them. When the group has the name of one of its computers, that name means the group.

**Quiet holds for one area.** A job with `--alone` waits until no job of its own area runs on that processor, and keeps the others of its area away. A computer of the group that works only for another area goes on, and the answer says so:

```
lease: this job wanted quiet, but jobs of another area ran on the same processor meanwhile. What it measured may be too slow for that reason alone
```

**Whoever waits because of such a job reads which one it is.** Its project, and since when it runs, stand in `lease status --all`:

```
lease: job 498 waits: job 495 on Anvil measures time, and nothing may run beside it. When it begins is not known. Go on with other work; this command ends with the result
```

**What a job with `--alone` costs the others** has a limit. For half an hour it only takes a computer that nobody else wants. After that, and as a landing at once, it has the next turn:

- **What runs there comes to its end,** also on the other computers of the group that owe it quiet. Meanwhile others still begin when they are usually over before that, and one that gets fewer cores than it uses is reckoned with the longer time that it needs then. A command that never ran begins when even its limit of minutes is over before that.
- **A run that takes longer than usual** counts for as long again as it is late, and one that nobody knows for as long as it runs already, up to its limit and half an hour at most.
- **Nothing begins any more** when all that is in the way is expected to end within two minutes, except what is over sooner. So the computer stands empty for two minutes at most when everything takes its usual time. When a job that was let in meanwhile takes longer than usual, nobody follows it, until its limit at the latest.
- **With the usual limit of 30 minutes the job begins an hour after it is first in line at the latest,** when nothing outside the queue is in its way and what runs there has all of its cores. A run with fewer cores has a longer limit (part 3), and the job may wait for so much longer. No later job can put that off. Landings, and whatever has waited longer, go before it. Then it has the computer for itself for as long as it runs.
- **Work outside the queue, and memory that no job holds, keep no computer empty.** Nobody knows when they end, so the others go on. What counts is their average over a few minutes, or the most of the last two minutes where that is less, not one look. The job waits and says what for: `Anvil has 2 of the 4 free cores that this job needs, because work outside the queue uses 6 of its 10`. After an hour any number of cores is enough for it, as for every job (part 3). Without the memory it does not begin.

The two minutes are `fillSeconds` in `computers.json`, and the half hour is `agedMinutes`. Two halves of a pair (`--pair`) still run on the same computer. When both have waited for so long, the second follows the first at once.

When the computer is only kept for that job, because it has waited for long, the line says `Anvil is kept for job 495 of brook/harbour, which wants nothing beside it`. A computer that shares its processor with the one of that job says where it is: `Anvil shares its processor with Skiff, which runs job 495 of brook/harbour alone since 14:03`, or `with another computer` when the reader may not see that one. Of a job that the reader may not see it says `a job of another computer`, and since when it runs.

When the queue does not answer, an order of `lease out` or `lease in` holds at once on the computer where it was typed, and the queue hears it when it is back: a pause with what is left of its time, and its end too. A program may type the end of its pause so soon that it arrives before the beginning. Then that pause does not begin, and `lease out` says so and ends with 1.

**All work can be paused,** on the computer that keeps the queue:

```
$ lease pause --until 18:00 --because "lunch"
all work is paused until 18:00 ("lunch"): no new job begins on any of the 5 computers, and the 3 jobs that run go on to their end. It ends earlier with: lease go on
[0]

$ lease go on
work goes on
[0]
```

- **No new job begins,** for any area, neither one with `--now` nor one with `--here`. What waits, and what is handed in meanwhile, keeps its place. Nothing that runs is ended.
- **It ends at its hour by itself,** also when the queue was restarted or its computer slept meanwhile. An hour that is over today means tomorrow. Without `--until` it lasts until `lease go on`. Another `lease pause` changes only what it says: `--until` gives the pause another end, and `--because` another reason. Without `--until` an end that was said stays, and the answer is `all work is paused already, until 18:00 ("lunch"). To change the end: lease pause --until <hour>`.
- **It ends alone.** A computer that is out by a word of its own stays out, and the answer says so: `work goes on. Still out of the queue, by a word of its own: Anvil`.
- **Nothing is rented meanwhile.** A rented computer that works finishes its job and then goes. An empty one goes at once. With `empty_minutes` in `computers.json` (part 13) both stay for as long as that says, and with 0 they never go for being empty.
- **It is the queue that pauses.** A computer for which the queue is silent goes on with its own line (part 11) and does not know of the pause.
- **A computer alone** pauses its own line with the same words. There the answer is `all work is paused: no new job begins. It ends with: lease go on`.

**How much of a processor jobs may use** can be said for a while, on the same computer:

```
$ lease full "Anvil" --until 22:00
Anvil is full until 22:00: jobs may use up to 11 of its 12 cores
[0]

$ lease full "Anvil" --end
Anvil is as the settings say again: jobs may use up to 8 of its 12 cores
[0]
```

- **`full`** gives jobs every core of the processor but those that `leaveCores` of `computers.json` keeps free (one). The numbers of cores in `computer.json`, of the group and of `computers.json` do not hold meanwhile, but it never gives fewer cores than they do. A limit of jobs in `computers.json` does, and so do memory, disk, heat and the brake for memory. What the person's own work uses is still taken off.
- **`shared`** means what the settings say. That holds anyhow while nobody has said a word, so it only takes the place of a `full`.
- **Where jobs get their cores by what is really used** (part 3) `full` means as if nobody were there, and `shared` as if somebody were. Without a word the queue sees that for itself.
- **It holds for the whole processor.** The name of any computer of a group means all of them: `Heron and Mill are full until 22:00: jobs may use up to 9 of the 10 cores of the processor that they share`.
- **It always has an end:** the hour that is said, or the beginning of the weekday (`--until saturday`), else 12 hours, and 14 days at most. A second word takes the place of the first. Only when it says the same mode without an end, an end that was said stays: `Anvil is full already, until 22:00: jobs may use up to 11 of its 12 cores. To change the end: lease full "Anvil" --until <hour>`. The usual 12 hours begin anew. When it ends, the jobs that run keep their cores, and new ones wait until there is room again.
- **A computer that gives no cores to jobs** runs one at a time, so there is nothing to raise: `lease: that computer runs one job at a time and gives no cores, so there is nothing to raise. Nothing changed`, with 1.

A computer may say `full` and `shared` about itself too, as with `lease out`. Of several that share a processor only the one that the group names as `alone` may, because the word holds for all of them.

**A person who waits for a project can let it go first:**

```
$ lease first --project "brook/harbour" --until 18:00
brook/harbour goes first until 18:00: its jobs have their turn before those of all other projects, and only after landings and jobs that have waited for long. It takes the place of brook/tidebook. It ends earlier with: lease first --project "brook/harbour" --end
[0]

$ lease first --project "brook/harbour" --end
brook/harbour does not go first any more
[0]
```

- **It changes the turn and nothing else.** Nothing that runs is ended, and no core stays empty for the project: a job of another one begins where the next of its jobs does not fit. Landings stay before all, and a job of any project that has waited for half an hour has its turn before it.
- **One project at a time.** A second one takes its place, and the answer says whose, or `another project` when whoever types may not see that one.
- **It always has an end:** the hour that is said, or the beginning of the weekday, else 2 hours, and 7 days at most. Said once more without an end, an end that was said stays: `brook/harbour goes first already, until 18:00. To change the end: lease first --project "brook/harbour" --until <hour>`. The usual 2 hours begin anew.
- **When none of its jobs waits,** the answer says that too: `None of its jobs waits now.` Only whoever may see every job hears it.
- **Each computer may say it for the projects whose code lies on it:** typed in the folder of that project, or when a job of it was typed there within the last day. The computer that keeps the queue may say it for all. Anybody else gets a refusal with 1: `lease: a computer says this only for a project whose code lies on it. Type it in the folder of brook/harbour, or on the computer that keeps the queue. Nothing changed`.

`lease status` shows it to everybody: `first: brook/harbour until 18:00`, and with `--all` where and when it was said: `first: brook/harbour until 18:00, said on Heron at 10:12`. Whoever may not see the project reads `first: another project until 18:00`.

**A project can keep off one computer for a while,** and every other project goes on there:

```
$ lease avoid "Heron" --project "brook/harbour" --until 08:00 --because "harbour release"
brook/harbour keeps off Heron until 08:00 ("harbour release"): no job of it begins there, and the one that runs there goes on to its end. It ends earlier with: lease avoid "Heron" --project "brook/harbour" --end
[0]

$ lease avoid "Heron" --project "brook/harbour" --end
brook/harbour does not keep off Heron any more
[0]
```

- **No job of that project begins there,** neither one with `--now` nor one with `--here`. Nothing that runs is ended. A job that has its place there and has not begun goes back into the line, but one in your own folder keeps its place and begins.
- **An end and a reason have to be said.** The longest is 7 days, and a later hour means 7 days. The same word once more gives it another end and another reason.
- **The name of a computer means that one alone,** also when it is a virtual machine that shares its processor with others. The name of a group means all of its computers.
- **When no computer would be left,** the answer says so before the word holds, with 1: `lease: jobs of brook/harbour would then wait until 08:00, because no other computer that is there can run them. Nothing changed. To say it all the same, add --anyway`. The queue looks at the jobs of that project that wait and at those of the last day, and asks for each whether another computer that is there, or a rented one, could run it. The one that is to be kept off counts as one that could, also while it is out or silent. Jobs that run in their own folder do not count, because they could never go elsewhere. Of a project without any such job it only looks whether a computer is left that gives cores.
- **The job goes on to another computer** when one can take it, also to one that is `last`. A computer that is out until an hour is waited for; one that a project keeps off is not.
- **The same computers may say it** as may let a project go first.

A job that waits only for that says so at once, and again when somebody gives the word another end:

```
lease: job 418 waits for a Mac. brook/harbour keeps off Heron until 08:00: "harbour release". When it begins is not known. Go on with other work; this command ends with the result
```

`lease status` shows each such word: `kept off: brook/harbour keeps off Heron until 08:00 ("harbour release")`, and with `--all` where and when it was said. Whoever may not see the project or the computer reads only how many there are: `kept off: 2 more projects keep off a computer, without a name here`.

The reason of a pause is shown only to whoever may end it. Everybody else reads that all work is paused, and until when.

Whoever may not say a pause or a mode gets a refusal with 1: `lease: only somebody at the computer that keeps the queue can say this. Type it there. Nothing changed`. While the queue does not answer, none of these words can be said, and nothing changes. An Engine Room before 0.11.0 on the queue's computer knows neither pause nor mode, and one before 0.14.0 no project that goes first or keeps off a computer. While the queue is silent a computer that goes on with its own line (part 11) knows none of these words. When an older one is put back there, it forgets those that it does not know.

**A job names a system, never a computer.** `linux`, `macos` or `any` is all it says. Each computer with that system may get it when the card of its area names that computer, whoever typed it and wherever. A computer that should do less says so itself, in `~/.oma/engine-room/config/computer.json`:

| Field | What it means |
|---|---|
| `"last": true` | It gets a job only when no other computer that is in the queue and switched on could run it. A busy computer is not a missing one: the job waits for it, also while its memory is kept for a program of the person. Neither is one that takes no job just now for a reason that passes by itself: its disk is short, it runs on battery, it is too hot, it has just come back, or it is out with a known end (`lease out --for`, or a pause of a program: one such pause ends after three hours at the latest, and the program can begin another). So a job typed on Heron waits for Anvil while the disk of Anvil is full, and says so. One that is silent, has left, is out without an end or can never run the job is missing, and so is one of the first kind for a job that was typed on the last computer itself. |
| `"of_others": 2` | At most so many jobs that were typed elsewhere run here at once. 0 means none. |
| `"own_programs": [{ "program": "image-model", "memory_gb": 27 }]` | While this program of yours runs outside of a job, so much memory is kept for it (part 3). `"with": ["main.py", "3941"]` in an entry counts the program only while all these words stand among its arguments. An entry that is wrong, also one with more memory than this computer has, does not count, and `lease status` says so; the others do. |
| `"who": ["/home/alice/bin/who-types"]` | This program of yours prints who types a job, for a job that does not say it (part 17). It is a list of the program and its words, and no shell reads it. The first word is a whole path, and `~/` counts as one. |

`lease share --cores 2 --last` writes the first one for Kettle.

**When nobody can take a job,** its command says why, and the job keeps its place:

```
lease: job 486 waits for Heron, which is out of the queue since 09:12. It begins by itself when Heron is back. No longer needed: lease cancel 486
```

**The card of an area says which computers run its jobs,** under `heavy_on` (part 12). A card of the kind `own` without that field means every computer on which that card lies, but for those that the card of a client lying there names as its own. So a new computer of your own needs no change on any card, and a client's computer runs nothing else. An own card that names such a computer by its name still goes there, and what is typed on it may still run there. `"*"` in the list of an own card means the same as no list, beside the names that stand there. On a client's card it names nobody, and such a card names each computer. `only_for` in `computers.json` (part 14) can take areas away from a computer, and never gives it one. A computer runs the jobs of every area whose card names it. Anvil and Heron stand on two cards, that of Own work and that of Larch Press, a client of Alice's. Gable stands only on the card of Osprey Ferries, so it runs nothing else, and Skiff only on Till's. What is typed on a computer that the card does not name goes to one that it names. A client's computer is in the queue like any other. A blank before or after a name on a card does not count.

**A computer changes its name only when nothing of it waits.** The queue knows a job under the name of the computer where it was typed, and gives it to no other name.

`lease status` says when a changed file still waits for that:

```
~/.oma/engine-room/config/computer.json has changed. Its new "name", "server" or "secret_files" counts as soon as no job waits or runs here
```

No card names Kettle there, and it gives no cores. That is best for a computer that keeps the queue: a job there could steer it, and read the key of the renting service. Code that may not leave is refused there:

```
lease: this code belongs to brook/letters, whose files never leave their computer, and Kettle runs no jobs. Type the command on another computer that has this code, or here with --here: it then runs in your folder. Nothing ran
[2]
```

When Kettle does take part in its own queue, both sides of its key lie on it: the file that `key_file` in its `computer.json` names, and `~/.oma/engine-room/config/keys/Kettle`. The installer makes that key, each time that it is typed with `--queue <address> <port>` and neither side is there. It needs `name`, and `address` and `key_file` under `server`; without them it makes none and says nothing. When only one side is there, it changes neither, goes on and says at its end:

```
The key of this computer for its own queue lies in /home/carol/.oma/engine-room/config/key, and /home/carol/.oma/engine-room/config/keys/Kettle is missing. Both have to hold the same, and neither was changed.
```

**A newer version** comes when somebody types the first command of part 1 again, a person or an agent. The computer that keeps the queue goes first, and there it prints:

```
Engine Room 1.1.0 is here instead of 1.0.0, and the queue runs it since 14:02. Jobs went on meanwhile.
```

When the newer queue does not start, this line comes in its place:

```
The queue stays at 1.0.0: 1.1.0 was not ready within 2 minutes, so the one before runs again. Nothing is lost.
```

### A large test in shares

A test runner that can do a part of its work, such as `--share 3/8`, can have a large test done by several computers at once. The project says once how its command takes a share:

```json
{ "command": "npm run check",
  "prepare": "npm ci",
  "keep": ["node_modules"],
  "bring": ["report/*"],
  "shares": { "words": "--share {k}/{n}", "most": 10 } }
```

`{k}` is the number of the share, and `{n}` how many there are. The agent types the command as before, without a share. It is one job with one number:

```
$ lease cpu -- npm run check
lease: job 418 is handed in. If this command breaks off, type: lease wait 418
lease: job 418 runs in 8 shares, on commit b27e04f1 of main with 2 uncommitted files, as the folder was at 10:12 (tree 5e0b7c41d9a2)
lease: share 3 of 8, on Anvil, 2 min 10 s, red
not ok 7 - the tide at noon
…
lease: share 1 of 8, on Gable, 2 min 31 s, green
ok 1 - it opens
…
lease: files of job 418: /Users/alice/.oma/engine-room/cache/results/418 (16 files)
lease: job 418 failed (exit 1). Red: shares 3 and 5 of 8. To run only what was red once more: lease --red 418
[1]
```

When all were green the last line is `lease: job 418 ran in 8 shares`.

**The output of each share stands together,** in the order in which they end. So the first red one is there as soon as it is over, and the others go on. The files of share 3 lie in the folder `share-3` of the results. The exit code is 0 when all were green, and else that of the share that was red first. When the files of one share are too large, or the disk there is full, those of the others come back all the same:

```
lease: the files of some shares of job 418 did not come back, because the disk there is full. The result stands
```

**A share can end without a result,** as any job can: its computer has lost it twice, and no other one can run it. Then the job is never green. The last line names such shares beside the red ones, and with no red one the job ends with 76:

```
lease: job 418 failed (exit 1). Red: share 1 of 3. Did not run: share 2. To run only these once more: lease --red 418
lease: share 2 of job 418 can never run: Anvil has lost it twice, and no other computer can run it. Did not run: share 2 of 3. To run only what did not run once more: lease --red 418
```

The output and the files of the shares that ran come back in this case too, and the command says above its last line where the files are.

**The queue picks the number of shares** when the first place for the job is free, and afterwards the number stays. While nobody knows how large the work is, there are as many shares as free places. From then on the queue reckons with the whole work as earlier runs show it, also red ones that came to their end, runs in another number of shares, and runs on the other system. It reckons for each number when the whole is likely to be over: with the places that are free now, with those of which it knows when they come free, and with what each share costs before its part begins. That is 20 seconds until two different numbers of shares have run. No share is reckoned with less than a minute of work.

**Of measured work it makes more shares than there are free places,** so that a place that comes free while the job runs can take one. It begins with the number with which the whole is over first, and the smaller one of two that are equal. From there it goes up to the largest number with which the whole is likely to end at most a tenth later than that, and never more than two minutes. Two limits hold for every number. There are never more shares than places on the computers of the job if nothing ran there. And if all shares without a place went one after the other on a single one, the whole would take at most a tenth longer than in one piece, and never more than two minutes. So a check of 50 minutes that finds one free place, on computers with room for nine, is cut into 7 shares. When the job may begin there and none of its shares could, it runs as a whole.

**The job keeps one place until none of its shares waits,** as it would have kept it in one piece. When its last share that runs ends, the next one begins on that computer before any other job. All its other places go by turns. When the place is lost with its computer, the job looks for another one as any job does.

**A run that has begun gets no more cores later,** because its program has already started as many processes as it was told. Only another share can use them.

A rented computer that is there counts as a place. None is rented for a larger number. A share that waits may bring one as any job may, but not while another share of its job runs and its own part usually takes less than five minutes.

**Each share is a run like any other.** Cores, memory, a pause, `--landing` and `lease avoid` hold for each of them. A share that begins is reckoned with at least the memory that one of the same job holds just then. When the computer of one goes away, the same share begins elsewhere, so the whole is red only for a red test. `lease cancel 418` ends all of them.

**Another project does not wait for all places of the whole.** When a part of one large work begins or ends, the next turn of this work counts from that moment. So another job that has waited for half an hour has its turn after the next share that ends while others still run, and not after the last. Only the one place that the job keeps is not given away before. That holds for jobs that came at most half an hour after the work itself. A later one waits for all of it, or newer work would push an old check back again and again. Two landings of one project still go one after the other, and the parts of the first stay together. No part loses what it has waited. But a computer is kept for a job in shares only while none of them runs, and never more than one. A check that somebody has cut by hand has turns in the same way, and each part is a job of its own that keeps no place for the next: jobs of one project on the same files whose commands differ in nothing but the first number of one `3/10`, as in `--share 3/10`. A seed, a port or the name of a file makes no part.

**Only what was red, once more:** `lease --red 418` types the same command again in the same folder, on the files as they are now, and runs only the shares that were red or did not run. It takes the place of no other job that waits there. A job without shares that was red runs again as a whole. It says so when there is nothing to do:

```
lease: job 418 is not over, so nobody knows yet all that is red in it. Nothing ran
lease: nothing was red in job 418. Nothing ran
lease: job 418 did not run to its end, so nobody knows what is red in it. Type the command again. Nothing ran
lease: the words of job 418 were not kept, because they looked as if they held a password, or because an older Engine Room took them. Type the command again. Nothing ran
```

**What is remembered** is the green result of the whole job. A green share alone is never given again, and neither is what `--red` has run.

**What runs as a whole all the same:** a job with `--alone`, `--pair` or `--here`, one for the graphics card, one whose code may not leave its computer or that the queue gives to nobody, also after `--red`, a command that names a share itself, and every job while the queue does not answer. An older queue runs the whole as one job too. An older `lease` calls `lease.json` wrong for the field `shares` and runs nothing, so a project adds it only when every computer where its commands are typed has 0.15.0. An older computer runs a share as an ordinary command. When the queue goes back to an older version while shares run, they end, and the job begins again as a whole.

**The status shows one job:**

```
brook/tidebook: 418 runs, 3 of 8 shares over, 1 red, 2 run now, 3 wait
```

With `--all` each computer says how many shares it has, `2 shares here, 3 of 8 shares over, 1 red`, and the line of a second computer says `2 shares of job 418`. A share that ended without a result stands there too: `3 of 8 shares over, 1 red, 1 did not run`.

## 10. A computer vanishes

*With one computer there is nothing here for you.*

11:20. An agent on Anvil hands in the tests, and they go to Heron. At 11:21 Alice closes the lid of her MacBook and leaves for the harbour.

```
$ lease cpu -- npm test

lease: job 431 stopped because Heron went silent (asleep, off or without network). It runs again by itself
lease: job 431 runs again from the beginning; what stands above is from the run that was lost

# tests 139
# pass 139
# fail 0
lease: job 431 ran on Anvil
[0]
```

A computer counts as silent after a minute. The job starts again on the same copy of the code, on another computer when one can run it. When none can, it waits until Heron is back, however often Heron sleeps. For its first two minutes awake Heron gets no new job, because a closed laptop often wakes only for a moment. What it was running goes on, and a job that somebody types on Heron then starts at once.

**A computer may be away for as long as its owner likes,** a virtual machine for days or a laptop over a holiday. Nobody has to take it out with `lease out`, and when it is back it gets jobs again without `lease in`. While it is away nothing waits for it that another computer can do, and none is kept free for it. A job that only this one can run keeps its place, and says so:

```
lease: job 712 waits for Heron, which is not on. It begins by itself when Heron is back. No longer needed: lease cancel 712
```

When the rented computers work for others and no more may be rented, it can begin on one of those too, and the sentence says so: `It begins by itself when Heron is back or a rented computer is free.` Where the settings want no rented computer at all, nothing of them is said.

What began in the person's own folder there (`--here`) is the exception: it is never begun a second time, so it ends when Heron is back and says what became of it. It holds up nobody else for longer than it may take, also not another landing.

**Engine Room wakes no computer and no virtual machine.** The computers ask the queue, and the queue calls none of them; only to a rented one it opens a connection. So a machine that is switched off stays off:

- On a Mac Engine Room never asks Docker, not even whether it is there, because OrbStack, Docker Desktop and others start at such a question. It knows without looking that no job has Docker there (part 1). What systems inside the Mac use it reads from the list of programs that macOS keeps.
- When it looks for the repositories that a card keeps under `stays`, it goes through your home folder, but never into `~/OrbStack`, where OrbStack shows the files of its machines. A repository that lies there is not found.
- Git is only asked for what lies on the computer. An address of a remote is read and never called, also when it leads to such a machine.
- To learn the version of a program that `programs` names, it runs that program with `--version`. `docker --version` does not call Docker. `orb` and `orbctl` would start a machine to run that, so of them it only looks whether the file is there, and an entry with a version, such as `orb>=1`, fits no computer.

What a job itself starts, such as its own `docker` or `ssh` on a Mac, is not held back.

It is another matter when a computer comes back with a new receiver, after a crash or a restart: the job may have been the reason. One that a computer has lost twice in that way does not go there again.

## 11. The queue does not answer

*With one computer there is nothing here for you.*

From 13:02 to 13:19 Kettle is off. After half a minute, enough for a queue that only restarts, every other computer goes on with a line of its own. No job is lost.

| What was under way | What happens |
|---|---|
| a job that runs | It runs on, and its computer keeps the result. |
| a job that waits and may run where it was typed | It stands in that computer's own line. |
| a job that waits and cannot run there | It keeps its place, and the command keeps asking, for an hour. |
| a new command | After its own half minute it runs there, as `Heron-1`, or keeps asking for an hour when it cannot. |

**A job that runs on another computer** than the one where it was typed sends its output over the queue. When that way is broken for about ten seconds, the command says so. When the network hangs, it takes half a minute. None of the output is lost:

```
lease: the queue does not answer. Job 706 goes on without it, and its output comes when the queue answers again
lease: the queue answers again
```

**A computer that runs inside another one,** such as a virtual machine on a Mac, has `"inside": "Heron"` in its entry in `computers.json` (part 14). The two share one processor, and all their jobs together get at most its cores. A computer can also say it itself, as all did before 0.18, in its `computer.json`: `"group": { "name": "Desk", "cores": 8, "alone": "Heron" }`. That counts where `computers.json` says nothing, and its name and its 8 cores hold as long as one of them says them. Work outside the queue counts for all of them, whichever it runs on. While the queue is silent, only Heron runs jobs, and the others keep asking:

```
lease: the queue does not answer (no answer for 30 s), and Heron runs the jobs of this processor meanwhile. This command keeps asking
```

**While the queue answers, any of them may be away,** also the one that is named as `alone`. When a virtual machine is silent, the Mac around it looks whether anything still works inside. After three minutes without a break in which the Mac answered and saw less than half a core at work there, beside what other machines of the group say that they use, the silent one is away. Then all that it held is free for the others: its cores, its memory, its quiet and its graphics card, and nothing that it said last holds them back. Until then it may only be cut off from the network and go on, so it keeps all of that until the limits of its jobs. When it is the one that is named, the others wait for it as long, and for at least the 30 minutes that a job may take. What it uses after that counts as work outside the queue. A machine in no queue that works on the same Mac looks the same from outside, so while it does the others wait as long too. When the silent one is back, it gets only what is free by then. The other way round, when the Mac is silent and a machine on it answers, the machine cannot see what the Mac does. Then what the Mac ran keeps its place until the limits of those jobs, and when the Mac is the one that is named, the others wait for it. While the queue is silent, only the named one runs jobs, also when it is away.

**One that waits.** Job 462 needs Linux, and Heron has none. Its command goes on like this:

```
lease: job 462 waits for free cores: it needs 4, and Anvil has 2. When it begins is not known. Go on with other work; this command ends with the result
lease: the queue does not answer (no answer). Heron runs macOS, and the job needs Linux. Job 462 keeps its place, and this command keeps asking
lease: the queue answers again
24 passed (5m 50s)
lease: job 462 ran on Anvil
[0]
```

After an hour of silence it would have ended with 75:

```
lease: the queue has not answered for an hour. Job 462 keeps its place. Go on with: lease wait 462
```

**A new one,** at 13:05:

```
$ lease cpu -- npm test
lease: job Heron-1 is handed in. If this command breaks off, type: lease wait Heron-1
lease: the queue does not answer (no answer for 30 s): job Heron-1 runs here, in this computer's own line, on commit 8a64f0d2 of main with nothing uncommitted, as the folder was at 13:05 (tree 1f7be2093ac5)

# tests 143
# pass 143
# fail 0
lease: job Heron-1 ran on Heron
[0]
```

`lease wait Heron-1` works there. When the queue is back, it first hears for up to a minute what ran in the meantime, and then gives out new work.

**The queue does not let the computer in.** For its jobs that is the same as silence, but somebody has to mend it. A command says once what is wrong, before it says that the queue does not answer. `lease status` begins with the same words, and `lease status --json` leaves them out. These are all, on Heron:

```
lease: the queue does not let Heron in, because Heron has no key: "key_file" in ~/.oma/engine-room/config/computer.json names no file. Type lease share on the computer that keeps the queue, and then here the line that it prints
lease: the queue does not let Heron in, because another account can read its key or change it, and then it does not count. Type: chmod 600 ~/.oma/engine-room/config/key
lease: the queue does not let Heron in, because the file that "key_file" names in ~/.oma/engine-room/config/computer.json holds no key. Type lease share on the computer that keeps the queue, and then here the line that it prints
lease: the queue does not let Heron in, because its key could not be read: the file that "key_file" names in ~/.oma/engine-room/config/computer.json
lease: the queue does not let Heron in: it has another key for Heron, or none. Type lease share on the computer that keeps the queue, and then here the line that it prints
lease: the queue does not let Heron in: it knows the key of Heron under another name. "name" in ~/.oma/engine-room/config/computer.json has to be the name that the queue knows
lease: the queue does not let Heron in: the versions of Engine Room on the two computers do not understand each other. Type the first command of the installation again on the older one
```

When its key has been refused for half an hour, a job of which only the queue could tell ends as not run:

```
lease: the queue does not let this computer in any more, so no result of job 7 comes, and nobody here can say whether its command ran. Hand it in again if you need it
```

## 12. Where work may go

*With one computer only `as_you` is of use here: no code leaves it.*

An area is work that belongs together, such as your own or that of one client. Its card says where its code may go, and lies on every computer that works for it. `lease join` writes the first one. The cards lie in `~/.oma/areas`. Cards in `~/.config/areas`, where they lay before, are read as well. The same name in both places counts once when the files are the same, and else as a card that cannot be read, so nothing of its area leaves. This is Alice's own, `~/.oma/areas/Own work.json`:

```json
{
  "area": 1,
  "name": "Own work",
  "kind": "own",
  "recognise": { "repositories": ["example.com/brook/*"] },
  "heavy_on": ["Anvil", "Heron"],
  "rented": true,
  "stays": ["example.com/brook/letters"],
  "as_you": ["example.com/brook/computers"],
  "seen_outside": "counts"
}
```

| Field | What `lease` reads there | Without it |
|---|---|---|
| `kind` | whether the area is your own (`own`) or a client's | a client's |
| `recognise` | which code is of this area: `repositories` by their address, `folders` for what has none | none of its code leaves |
| `heavy_on` | the computers that run its heavy work | on a card of the kind `own` every computer on which that card lies, but for those that the card of a client lying there names as its own, and on any other only the one where it was typed |
| `rented` | whether its code may go to a rented computer (part 13). It counts only with `"kind": "own"` | no |
| `stays` | repositories that never leave the computer where the command was typed | none |
| `as_you` | repositories whose heavy commands always run in your own folder, because they cannot be jobs | none |
| `seen_outside` | what others see of its jobs: `nothing`, `counts` or `all` | `nothing` |

Under `stays` a repository may stand with its host or without it: `example.com/brook/letters` is that one, and `brook/letters` is that repository on every host. Under `recognise` the host is needed.

Whoever has two computers writes this file once and copies it to the other.

**One computer can work for several areas.** Alice types the work of Larch Press on Anvil, so its card lies there beside her own:

```json
{
  "area": 1,
  "name": "Larch Press",
  "kind": "client",
  "recognise": { "repositories": ["example.com/larch/*"] },
  "heavy_on": ["Anvil", "Heron"]
}
```

Its jobs run on Anvil and on Heron, beside those of Own work. A computer sees the jobs of an area by name when the card of that area lies on it and names it under `heavy_on`. The card of Larch Press does not lie on Heron. So Heron runs its jobs, and `lease status` there says only how many cores are given.

**All jobs on a computer share your account.** While a job of Larch Press runs on Heron, any other job there could read its copy, and it could read whatever you can read there. If you do not want that, leave the computer out of `heavy_on`.

**A client's code does not stay on another computer.** The computer that ran the job deletes the copy as soon as the job is over, with the history, the packages and all that was installed. The computer that keeps the queue deletes the files of the project then, too. The computer that ran the job deletes the output and the files that it brought as soon as the queue has them. The queue deletes them once every computer where such a job was typed has heard the end of the job and has asked for nothing of it for 2 minutes. A computer that lacks something asks again sooner than that. The 2 minutes begin anew when such a computer was not heard for more than a minute, as when its lid was closed, and when the queue was started again. A computer that stays away holds them back for 24 hours at most. A later job that is given the same result (part 4) begins 24 hours of its own, so in all it can be almost 48. So the next job begins with nothing, and a result from memory (part 4) is to be had only until the queue has deleted it. Two things stay: one line about the job, as for every job, and the images that it has built with Docker.

**Work that runs in your own folder** begins with this line. Only a card can say so, never a file in the repository, or strange code could choose to work on your files:

```
lease: job 612 runs in your folder: the card of Own work names brook/computers under "as_you"
```

**Work that may not leave runs where it was typed.** The card of Osprey Ferries says `"stays": ["*"]`:

```
$ lease cpu -- npm run check
lease: this code belongs to osprey/booking, whose files never leave their computer. The job runs here on Gable, on a copy beside

all 61 checks passed
lease: job 449 ran on Gable
[0]
```

Its output, command, project and title stay on Gable too: `lease wait` reads the output there, and `lease status` shows the command and the title there. Kettle gets a number, cores and times.

**`--here` says where a job runs, and not who may know of it.** Such a job runs in your folder on this computer, and nothing of its code leaves. When the same command could have gone to another computer without `--here`, `lease status` and `lease report` elsewhere show its area, project, title and command. `lease report --json` also has its `what` and its `run`. They show it only where they would show the same command without `--here`. Alice repeats a red test on Heron, and Anvil sees it:

```
Heron cpu (2 of 8 cores given): runs, 2 cores: job 452 of Heron "Tides page" brook/tidebook since 11:20
```

**A command that no job can do, because of where its script lies, shows its project alone.** The script or the program lies in your home folder and in no repository, as `/Users/alice/Notes/compare.js` does, and you type the command in a repository whose card lets its jobs be known. It may stand behind `node` or `bash`, by itself, or behind `env` with variables such as `MINUTES=15`. Others then see the area, the project and the `run`, where they would see other jobs of that area. They see no title, no command and no `what`, and in `lease report --json` these are `null`. Alice draws pictures on Heron with such a script, and Anvil sees it:

```
Heron gpu: runs: job 453 of Heron brook/tidebook since 11:24
```

A word of the command such as `data` or `out.png` can be the name of a link. So `lease` looks where each such name leads, and reads nothing. The job has a name only when everything in the command is harmless, and every doubt leaves it without one:

- **A word is harmless** when it has only letters, digits and `.`, `_`, `+`, `-`, `/` and one `=`, without `..` and `//`. A path in it leads into the repository, to nothing there, or to a place of the system. `/proc` and `/dev` are none, because a path in them can lead anywhere. That holds for `17b`, `--steps 20`, `out.png` and `--in=data/a.ts`, and not for `@data`, `"a tower"`, `*.png` or `/tmp/out.png`.
- **A link may not lead out** of the repository, or to nothing.
- **The command has 50 words at most,** and the look is over within a second. A folder on the network that is dead or silent holds nobody up: the job goes on without a name.
- **Before the script stands no option that takes a command or another folder,** as in `sh -c`, `env -S`, `env -C`, `--directory`, `--cwd` and `--prefix`.
- **The script lies in no repository,** and the command takes nothing else along. The same holds for a program in a folder `bin` that runs the script, and for the place to which a `.venv` leads.
- **Nothing says anything of another area:** not the command, the name of the project or the folder of the repository. They are compared with the folders and `words` of the other cards, and with the names of what a card keeps. Of a pattern with a star, such as `example.com/osprey/*`, each name counts without the host, so `brook/osprey-fork` has no name. Where stars leave no name, as in `*`, those of the card's repositories and folders count. A common one such as `tools` or `app` counts too, so every project whose name or folder holds these letters stays without a name. What the card of your own area keeps says nothing against a project of that area. When nobody can read a card, its `words` or what it keeps, the job has no name. A card without `words` is no doubt, because no command, title or path leaves.

Two things are not seen: a copy of kept code under an address of your own, whose name says nothing of it, shows that name, because its files are not compared for this; and a path glued to the letter of an option, as in `-Idata`, is not looked at. `lease first` and `lease avoid` with that project hold for such a job too.

When anything else keeps the command here, or `lease` cannot tell, the others get a number, cores and times. That holds when no card or two cards name the code, when a card is broken or keeps the code, when something looks like a password, and for a command that cannot be a job at all, such as `docker exec`. It also holds when the command or the queue's computer has a version before 0.13.0, or before 0.15.1 for the project alone. Another computer cannot take such a job back by its number, even when it sees the name.

**It is refused when it cannot run there:**

```
$ lease cpu --system macos -- npm run check:mac
lease: this code belongs to osprey/booking, whose files never leave their computer, and Gable runs Linux, and the command needs macOS. Type the command on another computer that has this code, or here with --here: it then runs in your folder. Nothing ran
[2]
```

**No card names it.** An agent on Heron tries out a repository that somebody recommended:

```
lease: no card on Heron names example.com/kestrel/whistle, so nobody has said that this code may leave. The job runs here on Heron, on a copy beside. When you know whose it is: "recognise" on the card of that area, in ~/.oma/areas
```

**It lies in no repository,** like a folder in `/tmp`. The only card on a computer decides whose it is, and it may go to the computers that this card names under `heavy_on`. It goes to a rented one only when that card has `"rented": true` and names the folder under `recognise`, because otherwise nobody has said whose it is. The same holds when a command of a project takes along a file from a folder like this. The look for passwords comes first each time. With two cards or none nobody knows whose it is, and it stays:

```
lease: this folder is in no repository, and two cards lie on Anvil, so nobody has said that this code may leave. The job runs here on Anvil, on a copy beside
```

Such a folder may be a copy of a repository that a card keeps under `stays`. So `lease` compares the two. Where that repository does not lie on the computer, it cannot, and the folder stays:

```
lease: this folder may be a copy of example.com/brook/letters, which never leaves its computer, and nobody can compare them, because it is not on Heron. So this code does not leave Heron. The job runs here on Heron, on a copy beside
```

**A copy of a kept repository under another name** stays too. `lease` knows it by its files and commits. When a quarter of the files are the same, or one commit is, the code stays where it is:

```
lease: 40 of 120 files are also in a repository that never leaves its computer, among them notes.ts, pages.ts and print.ts. So this code does not leave Heron. The job runs here on Heron, on a copy beside
```

In a folder that lies in no repository one such file is enough. Very small files, licences and fonts do not count.

**A card is broken:**

```
lease: the card ~/.oma/areas/Own work.json cannot be read (line 9: a comma is missing). Until it is mended, no code leaves Heron. The job runs here on Heron, on a copy beside
```

**A further working copy of a repository** (`git worktree`) is asked twice: by its own folder, and by the folder and the addresses of the repository itself. So is whatever lies around either of the two, and the project around a submodule. When one of them is a client's, or no card names it, the code stays, also when the working copy lies in a folder of your own:

```
lease: the cards Osprey Ferries and Own work both name tides, so nobody can tell whose it is, and no code of it leaves Anvil. The job runs here on Anvil, on a copy beside
```

The same happens when two cards on one computer claim one repository, or a card has a form that this Engine Room does not know.

**A file looks like a password.** `lease` looks through what is about to leave, and can miss one.

```
lease: tools/seed.js looks like a password, so this code does not leave Heron and the job runs here. If it is none, the project's lead names the file under "notSecret" in its settings
```

**The queue refuses the code.** The computer that keeps the queue looks at the code once more, by its own cards, before anybody gets it. When it refuses, the code goes nowhere. The job keeps its place, and now waits only for the computer where it was typed. The command says so once, while it waits:

```
lease: the queue gives the code of job 451 to no other computer, because a card on the queue's computer keeps it. So only the computer where it was typed may run it, and the job waits for that one
```

It ends without a run only when that computer can never run it, such as a job for Linux that was typed on a Mac:

```
lease: the queue gives the code of job 451 to no other computer, because a card on the queue's computer keeps it. So only the computer where it was typed may run it, and Heron runs macOS, and the job needs Linux. The command did not run. To run it in your own folder all the same: lease --here cpu -- <command>
```

The other reasons are "because a card on the queue's computer keeps a repository that does not lie there, so nobody can compare the two", "because what a card on the queue's computer has under "stays" cannot be read, so nobody can tell whether it keeps this code", "because it holds files from no repository, and a card on the queue's computer has no "words" by which to tell whose they are", and "because a file in it looks like a password". After the last one the line ends with the advice about `notSecret` above. A queue from before 0.6.1 does not say which reason it was, and then the line names none. One from before 0.7.0 says nothing of it while the job waits, and then the command does not either.

The first look at a project takes in its whole history, and with a large one that takes some seconds. It gives way to all other work on the computer, and one project has its turn at a time. A command that was cut in the middle goes on there the next time. When another project has the turn for longer than five seconds, the command says so:

```
lease: before code may leave, this computer looks through it, one project at a time. Another one is first, and this command waits for its turn
```

Whatever takes this computer so long, a command that has not handed in its job after a minute says what it is at. It looks again each minute, and says so once more when it is at something else:

```
lease: the job is not handed in yet after 1 minute: this computer takes a copy of the files with Git. When this command is cut now, nothing has run
```

No question to Git takes longer than ten minutes, also when a program that Git has started goes on. Then the command ends and says that Git could not be asked. When Git has ended by itself and such a program still holds its output, the answer counts as soon as nothing has come for two seconds. The same holds for every other program that `lease` asks by itself. It does not hold for what somebody typed: the worker of a job ends what is left (architecture 6), and a command that runs without a job, such as a `lease` inside a job, goes on until all that it has started has let go of its output.

## 13. Rented computers and money

*With one computer, or without renting, there is nothing here for you.*

When your own computers are full, `lease` can rent Linux computers by the minute, once a person has set a limit on the computer that keeps the queue. It knows one renting service. The first time, the command names that service, asks for its key, and keeps the key in a file that only your account there can read, `~/.oma/engine-room/config/boat-key`.

That file holds the key alone on one line. When it is there already, the command does not ask. You can also write it yourself, for example after the service has refused the key. The queue reads it before each word to the service, so another key counts within about a minute, and nothing has to be typed or restarted. When the queue of 0.7.7 or before has left its key in its state, that key takes the place of whatever the file holds, and counts until it lies there. Otherwise a file that is missing or empty, holds no key, is a link or is open to other accounts (`chmod 600` closes it) counts like a key that the service refuses: nothing is rented.

```
$ lease rent limit 6.00 40.00
Rented computers may cost $6.00 a day and $40.00 a month. This month ends on 27 April, as on the bill: $16.75 is spent, today nothing.
Work goes there when the card of its area has "rented": true, and then every command of its projects may go. The card of a client never allows it. Now the card of Own work allows it.
[0]
```

**What a new one begins from.** As it is, a new rented computer fetches the newest public release. It can begin from a picture that is kept at the renting service instead, one that holds Engine Room already. On the computer that keeps the queue, `rented/picture <folder of a release> <name>` of this repository makes such a picture, with the key of the service in `~/.oma/engine-room/config/boat-key`. The service saves a picture only on its plan of $100 a month or higher. Then one line in `~/.oma/engine-room/config/rented-from` names it, and counts from the next renting on:

```
engine-room-1-4-0
```

A project may name programs that such a computer lacks. A third word names a script of yours that installs them: `rented/picture <folder of a release> <name> <script>`. It is copied there and run once with `bash`, after Engine Room is installed and before the picture is saved, as the ordinary user, who has `sudo` without a password. You see what it writes, with the time. When it ends with a code other than 0, or runs for 10 minutes, no picture is made and the computer is ended. The script does not stay in the picture, and what it installs does. A third word that is no file that can be read stops before anything is rented.

Install what comes from npm with `--prefix /usr/local`, as below: without it, `sudo npm install -g` puts the program where the login shell does not look. The check of what lies there and the removal of the throwaway key are tried a second time when they fail, so that one connection that times out does not cost the picture.

Nothing else checks what the script installed, so let it end with a check of its own. The receiver starts from a login shell, so ask that one, once for each program:

```
#!/bin/bash
set -euo pipefail
curl -fsSL https://example.com/quill/install.sh | bash
sudo npm install -g --prefix /usr/local lantern
bash -lc 'command -v quill && command -v lantern'
```

Without the file it is the public release again. A file that cannot be read, or that holds anything but one name of letters, digits, `.`, `_` and `-`, at most 100, rents nothing.

**What may go there** is said by the card of the area alone, with `"rented": true` (part 12). Then the commands of its projects may go, also those that no `lease.json` names. No project can allow it or forbid it. Two things still keep a job away, a file of a client and packages that nobody can make there.

**A client's code never goes there, and every doubt keeps code at home:** the card is missing, cannot be read, is that of a client or says no `kind`, has anything but `true` under `rented`, two cards could claim the code, or nobody can tell whose a folder is. What a card allows is compared once more before it goes: with every repository on this computer that the card of a client claims, whether that card keeps it or not. One file in common is enough, or one commit, also when it stands only in the history that goes along or in what the command takes along. A repository inside the folder of a client's one is a client's too, whatever its address says. Files that no repository holds count when they lie in a folder that such a card names. When that folder lies in a repository of your own, only what it holds, and ever held, is the client's. Then the command names the file, and the job runs on your own computers:

```
lease: src/fares.ts, as it is now or was once, is also in a repository of a client, so this code goes to no rented computer
```

A look that did not see everything is a doubt where a client is expected: in a folder that a client's card names, and in a client's repository. It keeps the code away as well. The command names the place only to whoever typed it:

```
lease: /home/alice/harbour cannot be read, so nobody knows whether a client has files of this code, and it goes to no rented computer
```

The same holds there when more than 30,000 folders have to be looked through, or more than 100,000 files that no repository holds. Each folder that such a card names, and each repository of a client, comes first and has a count of its own, apart from the rest of the home. Anywhere else three things are passed over, and a client's code there is not seen: a folder that does not open, one that lies beyond the first 30,000, and a repository that Git cannot read, such as a `.git` folder that was left behind or a working copy whose repository is gone. When its settings still name an address of a client, it is a client's repository. Without an answer of `ssh` an address counts as it is written. Git counts files in two ways, SHA-1 and SHA-256, and a repository of a client with the other way cannot be compared at all.

What stands in many projects says nothing and does not count. By its name that is only `.gitignore`, `.gitattributes`, `.editorconfig` and `tsconfig.json`, and a library as it is handed out, `*.min.js` and `*.min.css`. Neither does a file of 200 bytes or less count. By what stands in it, it is the text of a common licence, and what a starter lays into each new project: those of Next.js, Vite, ESLint, Tailwind, Svelte, Playwright, Yggdrasil, Gradle and Maven, in the table `src/code/domain/starters.ts`, which `test/starters.mjs` writes. A version that is newer than the table can keep a project of your own at home until the table is made anew.

Not found are:

- a file that was changed after it was copied, be it only in its line ends
- a file that the client's repository ignores
- one from a repository that does not lie on this computer, lies in a hidden folder and is no working copy of one that was found, or lies more than six folders deep. A link to a folder is followed.

**Packages that stand in no commit do not go there,** because nobody can say whose they are: `node_modules`, `.venv` and `.yarn/cache`, whether Git ignores them or not, also in a folder without a repository and when the command names a file in them. Then the whole job stays on your own computers, and the command names the folder. What you have committed is code like any other and goes. A `node_modules` that Git ignores and that holds only something hidden, such as `.cache`, holds no packages: it keeps no job away and stays behind.

A command that `lease.json` does not name takes them along to your own computers. On a rented one they are made from the lock file in the root, and the first line says so:

```
lease: brook/tidebook has no settings, so it runs on a copy of your code, with the packages from your folder (a rented computer makes its own with "npm ci"); only its output comes back, not the files it makes
```

Without such a lock file, or when a folder below has packages and a lock file of its own, the line says `with the packages from your folder, which go to no rented computer`. An entry with `prepare` in `lease.json` changes that. When the preparation fails there, the job goes back into the queue.

The card has to lie on the computer that keeps the queue too, and that computer asks its own cards before one is rented, before a job gets its place there, and again before the job or its code goes down. When a command takes along code of a second area, the card of that one has to allow it there too. For the last two it reads the cards at that moment, so a card that you have just changed holds for all that has not left yet. A job that already runs is not stopped, and the code that it has stays there until it ends. Its answer there is no also for a project that another card on it could claim. A job that takes over the run of another one is asked about like any other.

**A command that cannot work there** says so in `lease.json`. This one needs a printer in the house:

```json
{ "command": "npm run labels", "system": "linux", "rent": false }
```

It holds for the commands that its entry names, as for everything else in that entry (part 7). `lease project try` then says `cannot work on a rented computer, as its "rent": false says`. The settings of a clone whose `origin` is a folder may be unknown (part 7), and then its commands stay away from rented computers.

**What fails there and not at home.** When the command ends with 127, by which a shell says that a program is missing, when the copy cannot be prepared, when Docker does not work or when the memory is too small, the job goes back into the queue and does not count as red. So the first run of a command whose missing program no `lease.json` names costs one trip. When something in between ends with another code, the job counts as red: `make` ends with 2 when a program in it is missing. A service in your own network, a file in your home that only the command itself knows of, or a sign-in there cannot be seen from outside: the command runs and ends red. No red result is given again from memory, and the end says where it ran:

```
lease: this red result comes from Rented 1, another computer: other system, other speed, other programs. Before you mend anything, repeat what failed in your own folder: lease --here ... A rented computer has none of your files, programs or networks. When this command cannot work without them, its entry in lease.json can say so with "rent": false
```

**An older version beside a newer one.** Before 0.9.5 only a command with `"rent": true` or `"large"` went there. When the queue, or the computer where the command was typed, has such a version, that rule still holds for the job, beside the card.

**A small job rents nothing at first.** A command that usually takes less than a minute, or that comes with `--short`, brings no computer at once, because one needs a minute to come up, and that minute is paid. When one is there already, the job may run on it. A computer comes for small jobs in two cases:

- **The job has waited for three minutes,** three times as long as a start.
- **The small jobs of one project that wait would together keep a computer busy for two minutes,** twice as long as a start. A job that uses a quarter of the cores counts for a quarter of its time.

They then run there one after the other. Another computer comes for them only when they are more than two minutes of work for each that is there or on its way.

**A job that no rented computer takes says why,** while renting is on, in `lease status --all`: its project says that it cannot work there, the card where it was typed or those of the queue do not allow it, an older version is in between, nobody can tell which settings are its own, it runs with the packages from its folder, something in it is also in a repository of a client or nobody could look for that, it needs a Mac, a graphics card, quiet or more memory, it runs in its own folder, or what became of it on rented computers shuts it out. The command that waits says it only when somebody could change it: `No rented computer may take it, because the card of its area does not allow it.` That its project has said no is a decision and no news. A computer whose Docker does not work says nothing of the job: the job may go back there when Docker works again, and another computer may come for it. After three different ones without a working Docker no other one comes.

**A program that one rented computer lacks, the next one lacks too,** because both begin from the same. So once a rented computer has said that a program is missing, none comes for any job that names it, of whichever project: `no rented computer takes it, because a program that it needs is missing there`. The names are compared as they are written, so a path and a bare name are two programs. A computer that is there is offered the job all the same, in case it has the program. The queue forgets it when `rented-from` names another picture, when the queue has another release, when a rented computer has the program, after `lease rent on` or `lease rent limit`, and after 24 hours. A program that is there and too old counts for one job alone: two computers come for that job, and no third one.

**Several projects share them.** A rented computer works for one project. Of the projects whose jobs wait, the one with the fewest rented computers gets the next one, and among equals the one whose job stands first. While only one project waits, it may have all.

**An empty one stays for 15 minutes.** A minute of it costs little, but the renting service allows a number of starts within a minute, an hour and 24 hours, and no more. So a rented computer without a job waits for the next one of its project, and for 30 minutes when the service says that fewer than 50 starts of the last 24 hours are left. One whose job was withdrawn while it was coming up stays as well. What this costs is set aside and counted like every other minute, and when the money of the day or the month does not do for it, the computer goes when the time that is paid ends.

**You can say how long an empty one stays,** with `empty_minutes` in the entry of the rented ones in `~/.oma/engine-room/config/computers.json`: a whole number of minutes, up to 43200, in place of the 15 and the 30. With 0 an empty one never goes for being empty:

```json
{ "form": 1, "computers": { "Rented": { "rented": { "service": "boat", "day": 6, "month": 40, "empty_minutes": 0 } } } }
```

It counts within moments, also for computers that are there already. It begins and ends nothing by itself: the computers that came for jobs stay, up to the number that may be there. When one has ended, because of a fault, the renting service or the money, the next one comes when a job waits for it.

**One that stays costs money each minute,** and the limits hold for it. At most the next ten minutes are set aside for it, and more only when half of that is over, so the rest of the money is there for jobs, and a lower limit holds for it within ten minutes. When what is left of the day or the month does not do for the next ten minutes, it goes at the end of the time that is paid. Jobs that still run there have their own money set aside, and none is cut off. An empty one keeps the picture that it began from. After you have made a new picture, `lease rent off` and then `lease rent on` let new ones come.

It stands in nobody's way, however long it may stay. It goes at once

- when all places are taken, or its money is what is missing, and a job waits that would get another computer or more time on one that is there. No more go than that job needs. When several stand empty beside a job of their own project and the money does for the job on only one of them, the others go;
- after `lease rent off`, when `lease rent size` lets fewer be there, and at the hour of `--until`.

One that the service was told to end, and that is still there a minute later, counts as there until its time is over. While the service allows no start, no computer is given up for another one, because nothing would come in its place.

One beside which a job waits that it could take, and which gets none for two minutes, goes. When only money kept the job from it, it did not come in vain. One that lacks a program stays like every empty one, because the next job of its project may need other things. One beside which a job still waits for a computer like it, and which cannot take that job, for example because a program there is too old, goes at once. A computer that was good and had nothing to do until its time was over does not count as one that failed. One that began from another picture than the next one would says nothing of the next one, so it did not come in vain for a job that it cannot take.

When all that are wanted are there and none is empty, a project with two or more gives one up for a project that has none. That computer takes no new job, ends what it runs, and goes; then one comes for the other project. No job is cut off. Two numbers keep this worth its money, because a new computer needs a paid minute to come up:

- **Three minutes** the job of the other project has waited, three times as long as a start. Most places come free sooner by themselves.
- **Ten minutes** the computer that is given up has been there. By then its start is a tenth of what it has cost.

Projects with one each leave each other alone, and nothing is given up when no other one could come. For that the queue looks at the moment at which the last job there has to be over by its limit: the money has to do for all computers until then, for one more job on each that stays, and for the new one, and the hour of `--until` has to leave time for its job.

A month is the one that the renting service bills. When the service names no end, it is the calendar month, and the line says `This month ends with April`. For every job the queue sets aside what it may cost at most. `make check` may run for 20 minutes, and the last rented computers of this project needed one to come up and prepare the copy: 21 minutes at $0.03 are $0.63. For a project that never had one, five are set aside for that. So no job is cut because the money ends. The limit holds while the queue is off, too: a rented computer that hears nothing goes away when that time is over.

**Before.** 14:10, three are at work:

```
$ lease rent
rented: on · today $4.65 of $6.00, this month $21.40 of $40.00 · $1.20 more is set aside for what runs, so nothing more is rented until two of the three have ended · at the rate of the last hour renting ends for today at about 14:58
up to 3 · there: 3 · 12.5 hours of rented computers used this month
Rented 1 (brook/harbour): runs: job 472 of Anvil "Harbour waves" since 14:03
Rented 2 (brook/harbour): runs: job 473 of Anvil "Harbour waves" since 14:03
Rented 3 (brook/harbour): runs: job 475 of Anvil "Harbour waves" since 14:04
[0]
```

The second line says how many there may be at most, how many are there, and for how long rented computers have been there in the month of the bill, each counted by itself. Each that is there has a line: the job that it runs, or `is coming up`, `free` or `goes`. A new one is coming up until its home lies on its own disk, because the renting service first shows a kept picture from afar and swaps the disk under what runs there; after five minutes without that it runs nothing, and is given back as one that never came. `lease rent off` rents nothing new and lets them finish. With `--now` their jobs go back into the queue.

With `empty_minutes` in `computers.json` the line of an empty one says since when it is empty, that it stays, and by which number:

```
Rented 1 (brook/tidebook): empty since 12:20, stays (empty_minutes 0)
Rented 3 (brook/tidebook): empty since 13:40, stays until 14:40 (empty_minutes 60)
```

When the money does for no more than what is paid already, the line says so:

```
Rented 1 (brook/tidebook): empty since 12:20, stays until 15:43, then the money is used up (empty_minutes 0)
```

With an empty one there, no line says that nothing more is rented until one has ended, because the empty one gives way. The first line then says `no more are rented at once, and an empty one goes for a job that needs its place`, or `$0.90 more is set aside for what is there, and an empty one goes for a job that needs its money`.

With `empty_minutes` 0 and an empty one there, the end of the money is reckoned with all that are there at their price from now on, also when they came only a moment ago: `as it goes now renting ends for today at about 14:58`.

While all work is paused (part 9) nothing is rented. An empty one goes at once, unless `empty_minutes` keeps it. When work goes on, a new one comes as soon as a job needs it.

**How many there may be** is said while the queue runs, from 0 to 100, on the computer that keeps the queue:

```
$ lease rent size 1
Up to 1 rented computer from now on, when jobs wait and the money lasts. 2 of those that are there go: an empty one at once, a busy one when its job has ended.
[0]
```

The number is written into `computers.json` as `most`, beside the limits of money. While nobody has said a number, 3 holds. A higher one brings more when jobs wait, never beyond the limits. With a lower one those above it take no new job, first those on their way and the empty ones; no job is cut off. One that is about to go stays on its way out when the number rises again. With 0 all go and nothing new is rented, while renting stays on. Money under one cent is shown as `under $0.01`.

**Until an hour that you name:**

```
$ lease rent on --until 18:00
Computers are rented until 18:00. Then the last one goes, and a job that still runs there goes back into the queue.
[0]
```

A job that usually takes longer than is left does not go there any more. From that hour on it is as after `lease rent off`. Until then `lease rent` begins with `rented: on until 18:00`.

**At the end.** The three end by 14:13, and two more jobs come at 14:49 and 14:59. At 15:10:

```
$ lease rent
rented: on · today $5.46 of $6.00, this month $22.21 of $40.00 · nothing more is rented today: $0.54 is left, and the next job may cost $0.63 · renting goes on at 00:00
up to 3 · there: 0 · 13.3 hours of rented computers used this month
[0]
```

**After.** An agent only waits longer, and reads why:

```
lease: job 497 waits for free cores: it needs 4, and Anvil has 2. Rented computers are off: the money of today is used up. When it begins is not known. Go on with other work; this command ends with the result
```

**No large one.** Not every account can have a computer with 8 cores. Then a command with `"rent": "large"` gets the usual size, and says so once, after the line that it runs:

```
lease: job 618 runs on a usual rented computer, with 4 cores and 7 GB of memory, because the renting service has no large one for this account
```

The queue asks for a large one again the next day, or after `lease rent limit`.

**When the service allows no more starts,** the queue asks for the next one at the moment that the service names, and after half an hour when it names none. Only when the starts of 24 hours are used up does it say that no more come today:

```
rented: on · today $1.63 of $2.80, this month $21.40 of $40.00 · the renting service starts no more computers today without more money, and the next try is at 16:40
```

When only those of the minute or the hour are, or when the service refuses a start and does not say for how long, the reason has the words that also stand for a computer that did not come up: `nothing is rented just now, because the last computer did not come up or could run nothing, or because the renting service starts no more for now, and the next try is at 14:20`.

**A limit that no day can pay.** When one job alone would cost more than the limit of a whole day, waiting does not help. `lease rent` says so, and the job names the same reason:

```
nothing is rented for the next job: it may cost $6.60, and the limit of a whole day is $6.00. Set a higher one with: lease rent limit <day> <month>
```

**When renting itself is in trouble,** the ordinary queue goes on, and `lease rent` begins with `renting had a fault at 14:05`. After `lease rent off --now` it can say:

```
lease: what was kept of rented computers cannot be read, so nobody knows whether a rented computer is still there. The queue asks the renting service for them and ends each one. Type this again in a minute, or look at your account at boat.dev
```

With a full disk an order about renting is not kept. Switching off holds all the same, because giving a computer back is the safe side; everything else changes nothing:

```
lease: the disk is full, so the order could not be kept. Until the queue begins anew it holds all the same: nothing new is rented, and what was rented goes now. Make room, and type it again
lease: the disk is full, so the order could not be kept. Nothing changed
```

`limit`, `size` and `on` also stand in `computers.json`. When they cannot be written there, nothing changes, and the command says why:

```
lease: computers.json is not there, so the order could not be kept. Write the file again, then type the order again. Nothing changed
lease: nobody can read computers.json, so the order could not be kept. lease check says where the mistake is. Mend it, then type the order again. Nothing changed
lease: nobody can write computers.json, so the order could not be kept. Look whether the disk is full, or whether its folder takes a change. Nothing changed
```

**Too small.** A rented computer has 7 GB of memory. A job that needs more goes on by itself, as at 12:05:

```
$ lease cpu -- make check charts
charts: north quay
lease: job 442 stopped because Rented 1 ran out of memory: it needs more than 7 GB. It runs again by itself
lease: job 442 runs again from the beginning; what stands above is from the run that was lost
charts: 16 of 16 agree
lease: job 442 ran on Anvil
[0]
```

For 14 days that command goes to no rented computer, unless a run of it on as many cores or fewer passes on one before that.

**What it will hold there** is reckoned from its last ten runs. Those on as many cores as it gets on the rented computer count as they are. When all of them had more, a share is taken: half of the memory for half of the cores, but never less than the least that any of these runs held. So a command that is large only on many cores gets one try on a rented computer.

## 14. How the computers stand

*With one computer, `lease status` is as short as in part 1.*

14:10, on Heron, in the conversation that has typed job 478:

```
$ lease status
yours: 478 runs on Anvil, 4 of about 6 min
brook/tidebook: 470 runs on Heron, 9 min · 1 more waits
all: 8 run, 3 wait
rented: 3 on, $1.35 left today
Everything: lease status --all
[0]
```

**Yours** are the jobs that were typed in this conversation, at most four of them by name. Without a conversation they are those that were typed on this computer in none. Below stand the other jobs of the same projects, and of the project of this folder. All others are only counted. These lines are never left out when there is something to say:

```
Heron is kept for "harbour release" until 18:00 · rented: 3 on, $0.93 left this month
wrong: "cores" in ~/.oma/engine-room/config/computer.json has to be a whole number. What it says now does not count
```

When jobs wait for a system of which no computer is on, while one of the other system is free for them (part 3), both forms of `lease status` say it in one line, the short one behind `all`, the long one behind the jobs that wait:

```
3 jobs wait for Linux, and no such computer is on. Heron is free and runs macOS
```

It counts only the jobs that a free computer would take, and that this reader may see by name. Each job is judged alone, as if it were the only one typed again, so the free computer need not have room for all of them at once.

A line with `wrong` is for a setting that does not count, and for what a person has to look at. In the rest of this part `lease status` means the long form, with `--all`:

```
$ lease status --all
waiting: 2, and 1 of other computers
  1. cpu: job 481 of Anvil "Timetable import" brook/tidebook since 14:08, needs 4 free cores on Anvil, and 2 are free; no rented computer takes it, because its project says with "rent": false that this command cannot work there
  2. cpu: job 483 of Anvil "Harbour waves" brook/harbour since 14:09, needs 6 free cores on Anvil, and 2 are free; no rented computer takes it, because it needs more memory than one has
Anvil cpu, beside it: runs, 2 cores: job 469 of Anvil "Harbour waves" brook/harbour since 13:50
Anvil cpu (6 of 8 cores given): runs, 4 cores: job 478 of Heron "Tides page" /Users/alice/tidebook "npm run e2e" since 14:06
Heron cpu (3 of 6 cores given): runs, 3 cores: job 470 of Heron "Tides page" /Users/alice/tidebook "npm run build:mac" since 14:01
Heron gpu: free
Gable cpu (2 of 4 cores given): runs, 2 cores: one job of another computer
Skiff cpu (2 of 4 cores given): runs, 2 cores: one job of another computer
rented: on · today $4.65 of $6.00, this month $21.40 of $40.00
Rented 1 (brook/harbour): runs: job 472 of Anvil "Harbour waves" since 14:03
Rented 2 (brook/harbour): runs: job 473 of Anvil "Harbour waves" since 14:03
Rented 3 (brook/harbour): runs: job 475 of Anvil "Harbour waves" since 14:04
unusual: the money for rented computers ends for today at about 14:58
[0]
```

A job that was typed on this computer stands there with its title, its folder and its command, also when the queue hears only numbers of it (part 12). Of one that was typed elsewhere the line shows the title and the project, when this computer may see that area by name (part 12). Where several computers share a processor, the line begins with the name of their group, and names the computer too when that has another one and may be seen here: `Heron cpu (6 of 8 cores given): runs on Mill, 2 cores: job 474 of Heron …`.

**A computer never leaves the status because of `computers.json`.** With `cores` 0 there it keeps its place in the short text, with `--all` and in `--json`, also when it shares its processor and the others are away:

```
Anvil takes no processor jobs until 12:00, by computers.json
Anvil gpu: free
```

Without an end the line has no hour. The second line comes with `--all`, as always. A job that waits for this computer says so too: `waits: Anvil gives no cores to jobs until 12:00, by computers.json.` It does not matter whether others that could run the job are off. Such a job begins by itself after that hour, also when no other computer could ever run it. When `computers.json` names no hour, or the job could not run there afterwards either, a job that no other computer can ever run ends at once and `did not run`. A computer that gives no cores by its own settings, like Kettle, is still left out, unless it has a graphics card for jobs. Then `--all` says `Kettle cpu: takes no processor jobs`.

While renting is on and a job waits that a rented computer would take, the line `rented` says why no other one comes and until when, in the words of `lease rent` (part 13): `rented: on · today $5.46 of $6.00, this month $22.21 of $40.00 · nothing more is rented today: $0.54 is left, and the next job may cost $0.63 · renting goes on at 00:00`. Here no job waits for one. When renting has stopped, a line with `unusual` says that.

While all work is paused, both forms of `lease status` begin with that, and each job that waits says only `waits until work goes on`. The reason and the last sentence stand there only for whoever may end it:

```
paused: no new job begins on any computer until 18:00 ("lunch"). It ends with: lease go on
```

A processor for which somebody has said a word shows it: `Anvil cpu: full until 22:00`, and in the short form `Anvil is full until 22:00`.

A line with `unusual` is for what cannot wait for a report. This one comes when renting would end within an hour, or when a tenth of the month's money is left. It goes once the money of the day or of the month is used up, because then nothing ends any more, and `why_not_more` says why nothing is rented. Another comes when a job that other computers could take has held one for 20 minutes, and a job that can run nowhere else has waited as long. That one, and the two others:

```
unusual: Heron is held for 24 min by job 702 of brook/harbour, which other computers could take; job 705 of brook/tidebook can run nowhere else and waits for 21 min
unusual: Heron is silent since 11:21. When it is on, look there with lease check
unusual: nothing is rented since 11:40: the renting service refuses the key. Somebody has to look at the account there
```

**A computer that is only away is not unusual.** Its own line says so, `Heron cpu: silent since 11:21`, and in `--json` its `state` is `silent` or `asleep`, with `since`. From outside nobody can tell a computer that is off from one whose Engine Room has stopped, with one exception: a virtual machine speaks, for at least two minutes, and the computer around it, with the most memory of the group, is silent. That one has to be on, so only this is unusual. On any other computer `lease check`, typed there, says that its receiver does not run.

The jobs of Osprey Ferries and of Till are only counted, as their cards say under `seen_outside`. The same minute on Gable:

```
$ lease status --all
waiting: nothing, and 3 of other computers
Gable cpu (2 of 4 cores given): runs, 2 cores: job 480 of Gable "Booking form" /home/carol/booking "npm run check" since 14:07
[0]
```

Agents there see no other computer, project or command, and no money. The same holds on Till's Skiff.

A computer that the queue does not let in gets no answer to any question. There `lease status` says first why (part 11), and then shows that computer's own line.

**What cost time,** for whoever leads projects:

```
$ lease report
Own work, today until 14:10: 49 jobs, 5 h 39 min of work. They waited 1 h 4 min in all.

Who waited                          in all   for what
  npm run e2e      brook/tidebook    37:37   19:10 for the queue, which did not answer; 18:10 for 4 free cores on Anvil
  make check       brook/harbour     21:20   16:00 for a rented computer to come up; 5:20 for one with more memory
  npm test         brook/tidebook     3:30   2:20 for another start, after Heron went silent; 0:30 for the queue
  make simulation  brook/harbour      1:15   1:00 for 6 free cores on Anvil
  npm run docs     brook/tidebook     0:30   0:30 for a computer with pandoc
  4 others                            0:31

Ended without a result             times   how
  make tables      brook/harbour       1   ran too long
  npm run e2e      brook/tidebook      1   withdrawn
  npm test         brook/tidebook      1   hung

--here after a red that wanted a sign-in: npm run release-check (brook/tidebook) 1
[0]
```

The rest of a row is the few seconds in which each job starts. A job can also end without a result because it had nowhere to run, a program was missing or a disk was almost full. A report shows only the areas that this computer may see by name. The queue writes to nobody: a scheduled task that runs `lease report` brings the numbers. Whatever else it measures is in its own record, which `lease report --json` prints (part 15).

**When more programs want the processor than it can serve,** the queue only writes that down, for whoever measures it (part 15). Nothing waits for it and nobody is told, because a high load alone has not shown which job should have waited. What is written goes by the load, which the system itself counts: programs that run or want to, on the average of the last minute. On Linux those that wait for a disk count too. A line comes after 30 seconds with at least 2 of them for each processor, and another after 3 minutes with fewer than 1.5. A computer that its jobs fill well has about 1. Of computers that share a processor only the one that their group names as `alone` counts, because a virtual machine does not see what the computer around it lacks.

**When little memory is free,** a brake gives the computer no new job. It acts on every computer, and has a line of its own:

```
Anvil: only 4 GB of its memory are free. The brake for memory has let no new job start there since 14:03
```

It holds as soon as less than a tenth of the memory is free at one look, or less than a sixth for five minutes without a break. With 64 GB that is 6.4 and 10.7 GB. What counts is what the system calls free at that moment, not what is left after memory was set aside for jobs. It lets go when at least a fifth was free at two looks a minute or more apart, with none below that in between. All jobs may then start again at once, because memory comes back in one step when a program ends. After 30 minutes it lets go in any case, and holds anew only when a fifth was free for a minute without a gap. One look with so much is not enough. A new start of the queue changes none of that. Of computers that share a processor only the one named as `alone` counts here too, and while it holds none of them starts a job. While that one is silent, or does not say what is free, nothing is held, and what lasted begins anew.

**What runs goes on.** Nothing is ended or held still, and no job goes before the brake: not one with `--here`, no landing, none that has waited for very long, and none that needs little. Each of them would take memory that is just about to come free. One such brake holds for 30 minutes at most. After that a job can still wait for something else, and the brake can hold again once enough was free. A job that may run elsewhere goes to another computer that has room, but not to one marked as `last`: that one leaves it to the others, as always. For this brake alone no computer is rented, because it is usually over before one could come, but a rented one that is there takes the job. One that also needs more than is left waits for memory like any other. The command that waits says why:

```
lease: job 620 waits for memory: Heron has 4 GB left, and no new job begins there until more is free, for half an hour at most. When it begins is not known. Go on with other work; this command ends with the result
```

`lease status` says behind that job `waits until the brake for memory lets jobs start on Heron again`. With `--now` nothing waits:

```
lease: no computer takes this job now, and --now does not wait: Heron has 4 GB of free memory, and the brake for memory has let no new job start there since 14:03. Job 621 is withdrawn
```

**When a job was ended as a last resort** (part 5), `lease status` says it for a day, on a laptop alone too, so that whoever looks after the computer sees it:

```
Anvil: a job was ended at 14:05 as a last resort, because only 2 GB of memory and 11 GB of the disk were free. It held 52 GB of memory
```

This is no trial. Its numbers are `lastMemoryGb` (3) and `lastDiskGb` (15) in `computers.json`, for all computers or for one. The computer gets them with each job.

### What is said of each computer

All that is said of computers stands in one file where the queue is kept, `~/.oma/engine-room/config/computers.json`. It counts a few seconds after it was written, and nothing restarts. A new computer needs one entry, and most need none. This is the file for six:

```json
{
  "form": 1,
  "all": { "room": "by-use", "last_resort": false },
  "computers": {
    "Anvil": { "person": "never" },
    "Heron": { "gives": { "shared": 50 }, "own_programs": [{ "program": "image-model", "memory_gb": 27 }] },
    "Skiff": { "inside": "Heron" },
    "Gable": { "only_for": ["Osprey Ferries"], "cores": { "value": 0, "until": "2027-04-16T18:00:00Z" } },
    "Kettle": { "takes": "last" },
    "Rented": { "rented": { "service": "boat", "most": 2, "day": 6, "month": 40 } }
  }
}
```

| Field of an entry | What it says | Without it |
|---|---|---|
| `inside` | it runs inside this other computer and shares its processor | it stands alone, or in the group that it names itself |
| `takes` | `all`; `own`: only what is typed there; `last`: a job only when no other computer could run it | `all`, or `last` when it says so itself |
| `only_for` | the areas whose jobs it gets, beside what their cards say. Of a job that takes code of another area along both have to stand there | every area whose card lets it |
| `gives` | `shared` and `full`: how many % of its cores jobs may use while somebody is there, and while nobody is, where `room` is `by-use` | 70 and 100 |
| `person` | after so many minutes without a touch nobody is there; `never`: nobody ever sits there | 10 |
| `cores` | only 0: it gives no cores to jobs, for good or until an hour | it gives them |
| `own_programs` | programs of a person for which it keeps memory (part 3) | the list in its own `computer.json` |
| `rented` | the entry stands for all rented ones: `service`, `most`, `day` and `month` in dollars, `empty_minutes` (part 13) | nothing is rented |
| `room`, `last_resort` | what `all` says, for this one alone | what `all` says |

- **A value can end at an hour:** `{ "value": 0, "until": "2027-04-16T18:00:00Z", "then": 10, "because": "it renders a film" }`. `then` can be such a value again. For `cores` nobody has to write `then`.
- **`limits` and `older`** hold the numbers of before 0.18, in `all` and in an entry, and a new computer needs neither. `limits` has `cores`, `jobs`, `leaveCores`, `outsideMinutes`, `guessCores`, `briefSeconds` and `briefCores`, and in `all` also `setAside`. They count only where `room` is `by-limits`, which holds while nobody says otherwise. `older` has `minutes`, `quietMinutes`, `silentSeconds`, `guestDiskGb`, `fullDiskGb`, `copies`, `lastMemoryGb`, `lastDiskGb`, `told` and `takes`, and in `all` `agedMinutes`, `unknownSeconds`, `fillSeconds` and `waitSeconds`.
- **`lease rent limit` writes `day` and `month` into this file, and `lease rent size` writes `most`.** Each reads the file first and changes nothing else in it. `lease rent on` writes only what is missing. Whoever writes the numbers there by hand gets the same. Without an entry with `rented`, renting is switched off.
- **`lease set` writes `most`, `day`, `month`, `empty_minutes`, `person` and `gives.shared`** in the same way (part 15).
- **Money never rises by itself.** When a version before 0.18 set a number while this file said another one, the lower one holds. `lease status` names the difference, whichever of the two is lower, until somebody writes another number there or sets it with `lease rent`.

**A mistake harms one field.** It counts as if it was not there, and the rest of the file holds. Of a mistake in `most` the last number holds. The same goes for a field that could be meant for it, such as `mots` or `max`, and for a `rented` that is no object. `lease status` and `lease check` name its line:

```
computers.json line 9: "computers.Kettle.person" has a wrong value, so it counts as if it were not there
```

With a mistake in `inside`, `only_for` or `takes`, or in the name of one of them, the computer could get what it must not get. So nothing begins there until somebody has mended it. What runs goes on, and so do all other computers:

```
computers.json line 8: "computers.Gable.only_for" has a wrong value, so nothing begins on Gable until that is mended
```

The same holds for the rented ones when one of the three stands in their entry, because they are all alike: none is rented, and those that are there get no new job. With a mistake in `cores` the computer gives no cores to jobs. When `computers` itself has a wrong name, or a block beside it has one of the three or `cores` somewhere inside, nothing begins anywhere. Any other block, such as `notes`, is named and stops nothing. Two wrong letters count as a misspelling of `inside` and `only_for`, and for the short `takes` one, or two that have changed places:

```
computers.json line 6: "computers.Anvil.only" is no field that Engine Room knows. "only_for" may be meant, so nothing begins on Anvil until that is mended
computers.json line 9: "computers.Gable.cores" has a wrong value, so 0 holds until that is mended
computers.json line 3: "Computers" is no field that Engine Room knows. "computers" may be meant, so nothing begins on any computer until that is mended
```

`lease status` also names an entry, or an `inside`, whose name is that of no computer in the queue. Capital letters count:

```
computers.json line 5: "computers.anvil" names a computer that the queue does not know. Look whether the name is right
computers.json line 10: "computers.Rented.rented.day" says more than was set last without this file, so 1 holds until somebody writes another number there or sets it with lease rent
computers.json line 11: "computers.Rented.rented.month" says less than the 60 that was set last without this file, so 40 holds until somebody writes another number there or sets it with lease rent
```

When nobody can read the file, such as after a comma too many, what it said before holds, also after a new start of the queue. So it does when somebody deletes the file. If it never said anything, nothing begins anywhere.

**`lease check` says what holds for each computer,** where the queue is kept:

```
lease: what computers.json says of each computer, and the line where its entry begins:
lease: every computer: gives cores by what is really used, and never ends a job for its memory
lease: Anvil, line 5: counts as one where nobody ever is
lease: Skiff, line 7: runs inside Heron and shares its cores
lease: Mill has no entry: the defaults hold
```

Of the rented ones it shows the numbers that hold. Where the file says a higher one, the line about it follows, as in `lease status`. While the queue does not answer it shows those in the file.

Limits that say nothing, because `"room": "by-use"` holds wherever they stand, are named in one more line.

**The first start of 0.18 makes this file** of what was said before: of `tuning.json`, of the `group` and `last` in the `computer.json` of each computer that the queue knows, and of what was set for renting. Every job is decided as before. Only what differs from the defaults is written. The old files stay as they are and count no more. When nobody can write into the folder, the old files hold on, and `lease status` says so. Nothing is made of a `tuning.json` that nobody can read. `lease status` names it, the defaults hold as in 0.15, and the new file is made once somebody has mended it. For a day `lease check` says each line that was written and each that was left out:

```
lease: the first start made computers.json:
lease: wrote "computers.Skiff.inside", from the computer.json of that computer
lease: left out "ahead" of tuning.json: it has no meaning any more
```

These fields have no meaning any more and are left out: `leaveMemoryGb`, `cardSpareGb`, `guessMemoryGb`, `guessCardMemoryGb`, `calmMinutes`, `memoryBrake`, `brakeMemoryOnceGb`, `brakeMemoryGb`, `brakeMemoryMinutes`, `brakeMemoryMostMinutes`, `easeMemoryGb`, `easeMemorySeconds`, `brakeLoad`, `brakeSeconds`, `easeLoad`, `easeMinutes`, `easeCoreSeconds` and `ahead`.

**The way back** to 0.15.1 needs nothing: it reads the old files. It knows nothing of what was changed in `computers.json` since, apart from the limits of money and the number of rented ones, which the queue also keeps itself. `lease check` names those changes, so ask it before you go back:

```
lease: changed in computers.json since it was made, and unknown to a version before 0.18: "computers.Anvil.person"
```

When 0.18 comes back later, `computers.json` counts as it lies there, without what was said in the old files meanwhile. Only of the money and the number of rented ones the lower number holds. To have it made anew, move it and `computers.made.json` away before that start.

A computer that has room, and gets no more only because `computers.json` gives it so many `jobs` or `cores`, says that in place of free cores: `job 485 of Heron since 14:12, waits for a place (Anvil is held to 1 job at once by computers.json)`. With both in the way it names both: `is held to 1 job at once and to 4 cores for jobs by computers.json`. The command that waits says it too:

```
lease: job 485 waits: Anvil may run no more than 1 job at once, and it does now. When it begins is not known. Go on with other work; this command ends with the result
```

When cores are idle and jobs may still not have them, because of `computer.json`, `computers.json` or your own work, the command says so: `waits: Anvil has 5 free cores, but jobs may use no more than 6 there, and they do now.`

---

## 15. For another program

Engine Room needs none of these.

**Front Desk** is a page that shows a person the computers and can pause one. It gets a key, once:

```
$ lease key "Front Desk" --sees "Own work" --may steer
This is the key. It is shown once:  erk_4GQ7-ZT1M-90XB-KD2E
Front Desk sees Own work by name, counts the rest, and may pause computers and switch renting on and off.
Take it back: lease key "Front Desk" --away
[0]
```

The program keeps the key in a file that only its account can read, and names that file: `lease out "Anvil" --key <file> --json`. It gets the new state back, or a refusal with the exit code 1:

```json
{ "form": 1, "refused": "may-not-steer" }
```

That is the answer to a key made with `--may look`. The other refusals are `connection-ended`, when the key was taken away, and `unknown-group`.

`lease pause`, `lease go on`, `lease full`, `lease shared`, `lease first --project` and `lease avoid` (part 9) answer with `--json` in the same way. What cannot be told apart by these codes comes as the nearest one: `unknown-group` for a computer that gives no cores, and `connection-ended` when the queue does not answer or could not keep the word. The queue may also have kept it and only its answer came too late. Then the pause or the mode holds all the same, so after `connection-ended` a program asks for the state again before it says anything of the pause.

When `lease avoid` would leave no other computer, the refusal says too what can be done. With `--anyway` the same command holds all the same:

```json
{ "form": 1, "refused": "no-other-computer", "can": "anyway" }
```

No other refusal has the field `can`.

**What is changed from day to day** is one list, `lease settings`, and one command changes any of it, `lease set <id> <value>`. A page draws whatever `lease settings --json` gives, so a setting that comes later needs no new page. All of it stands in one table of the program: the bounds, the steps, the defaults, what is refused, and the words.

```
$ lease settings
Rented computers
  Rent computers: on (rent.on)
  Rented computers at once: 3, 3 used (rent.most)
  Money for rented computers in a day: $6.00, $4.65 used (rent.day)
  Money for rented computers in a month: $40.00, $21.40 used (rent.month)
  Keep an empty rented computer: off (rent.stays)
Anvil
  Takes new jobs: on (in_queue)
  Share of cores while you work there: 70 % (gives.shared), cannot be changed here
  Nobody is there after: 10 min (person)
Own work
  May use rented computers: on (rented), cannot be changed here
Change one with: lease set <id> <value>, and --of "<name>" for one of a computer
```

With `--json` each entry has all that a page needs:

```json
{ "form": 1, "at": "2027-04-14T12:10:00Z", "hidden": 0, "hidden_of": { "rented": 0, "computer": 0, "area": 0 }, "settings": [
  { "id": "rent.month", "of": { "kind": "rented", "name": null }, "label": "Money for rented computers in a month", "says": "No other computer is rented once this is used up, until the month of the bill ends.",
    "value": 40, "default": null, "kind": "number", "min": 0, "max": 1000, "step": 0.5, "unit": "money", "currency": "USD", "decimals": 2, "used": 21.4,
    "spends": true, "daily": true, "can": true, "why_not": null, "why_says": null,
    "set": { "by": "person", "on": "Anvil", "since": "2027-04-12T07:30:00Z", "from": "page" }, "until": null, "then": null } ] }
```

| `id` | `of.kind` | What | Bounds | Where it stands |
|---|---|---|---|---|
| `rent.on` | `rented` | whether any is rented | on, off | the state of the queue |
| `rent.most` | `rented` | how many at once; `used` is how many are there | 0 to 100, default 3 | `most` in `computers.json` |
| `rent.day`, `rent.month` | `rented` | dollars; `used` is what is spent | 0 to 1,000, no default | `day`, `month` there |
| `rent.stays` | `rented` | whether an empty one stays until somebody needs its place or its money | on, off, default off | `empty_minutes` there: on is 0, and off takes the field away |
| `in_queue` | `computer` | whether new jobs begin there | on, off, default on | the state of the queue, as with `lease out` and `lease in` |
| `gives.shared` | `computer` | % of the cores for jobs while somebody works there | 10 to 100, default 70 | `gives` there |
| `person` | `computer` | after so many minutes nobody is there; 0: nobody ever is | 0 to 1,440, default 10 | `person` there, where 0 is `never` |
| `rented` | `area` | whether its work may go to a rented one | only shown | the card of the area |

- **Order and groups.** The rented ones come first, then each computer, then each area. `of` makes the groups. `daily` is `false` for `rent.stays`, `person` and `rented`.
- **`step`** is only the stride of a button. `lease set` takes each whole number between the bounds, and of money each sum to the cent, such as 2.90.
- **`then`** is the value that comes back at `until`, and `null` without an `until`. Of money it is the limit that will really hold.
- **`max` is never under `value`.** `lease rent limit` takes more than 1,000 dollars, so a limit that stands higher is its own highest.
- **`spends`** means that more of it raises the most that can be spent: `rent.day` and `rent.month` alone.
- **`can: false`** comes with `why_not`, and with `why_says` where the code is not enough. `may-not-steer`: this reader decides only about the computer where it types, and of that only `in_queue`. `card-says-no`: the card of the area does not allow it. `no-effect-now`: it would change nothing, as `gives.shared` where the queue counts cores by fixed numbers or the computer runs inside another one, each of the rented ones before the first `lease rent limit`, and `rented` of an area that may already. No `why_says` names a file, because whoever reads it may hold a phone. For `gives.shared` it says which of the two it is: `It has no effect yet: this queue still counts cores by fixed numbers.`, or `It has no effect here: this computer runs inside another one, and the share of that one counts.` Of a queue before 0.20.0, which does not say the cause, it is `It has no effect there now.`
- **`set`** says who changed it last, on which computer, when, and in `from` the word behind `--from`. That word gives no right to anything. All but `since` is `null` when somebody wrote it into the file, because a file does not say who did. `on` and `from` are `null` beside `person` when this reader may not see that computer. `set` is `null` when nobody has changed it since 0.18.0.
- **`hidden`** counts what this reader may not see, and `hidden_of` counts the same for each `of.kind`, so that a page can say where something is missing. A queue before 0.20.0 does not say `hidden_of`. Money is for whoever may see it in `lease status`, a computer for whoever may see it, and an area for whoever works for it. An area whose card keeps its jobs on the computer where they are typed has its name only on the computers that work for it. Everywhere else it is only counted here, also on the computer that keeps the queue.
- **The words** of each setting come from the command. For an `id` that an older command does not know, `label` is the `id`, and `says` is empty.

**`lease set <id> <value>`** answers with the setting as it stands then, in the field `setting`. A switch takes `on` and `off`.

**A `choice`** is the third kind of setting, for one of a few words. None of them is there yet. Its entry has `choices`, such as `[{ "value": "fast", "label": "As fast as it can" }]`, and `lease set` takes one `value` out of them. A value is a word of its own, never a number or one of those for a switch, such as `on`. Any other is `out-of-bounds`. Like all words, the `label` comes from the command, and a command that does not know it says the `value`.

| Option | What it does |
|---|---|
| `--of "<name>"` | the computer; without it the one where it is typed |
| `--until <when>` | an hour, a day of the week, or a full moment with its zone. Then the earlier value comes back |
| `--was <value>` | changes it only while this value holds |
| `--was-until <moment\|never>` | goes with `--was`: and only while that value ends at this moment, or `never` by itself. The moment is the `until` of the list, with its zone |
| `--default` | in place of the value: what holds when nobody says anything |
| `--try` | changes nothing at all, and says what would follow |
| `--from <word>` | kept beside who did it, as `page` |

```
$ lease set rent.month 60 --until saturday --json
{ "form": 1, "at": "2027-04-14T12:10:00Z", "setting": { "id": "rent.month", "value": 60, "until": "2027-04-16T22:00:00Z", "then": 40, … } }
$ lease set rent.month 60 --try --json
{ "form": 1, "at": "2027-04-14T12:10:00Z", "ends_at": "2027-04-14T12:58:00Z", "costs_at_most": 60, "until": "2027-04-27T09:00:00Z", "currency": "USD", "then": null }
$ lease set rent.month 60 --was 30 --json
{ "form": 1, "refused": "changed-meanwhile", "setting": { "id": "rent.month", "value": 40, … } }
[1]
```

**Several at once** go only with `--try`, and count as one change: `lease set rent.day 4 rent.month 20 --try --json`. For money that is often more than each of them alone says, because the lower of two limits holds back what the other one would allow. There is one answer, of the same form. `--was` stands either not at all or once for each, in the same order, and so does `--was-until`. `--until` and `--of` stand once and hold for all of them, and `--default` goes only with one. `then` is `null`, because each has its own. The first that is refused refuses all of them, and `setting` says which one it is. The same `id` twice is no command.

Without `--try` each is a change of its own. Some stand in `computers.json`, some in the state of the queue and some in that of renting, and no single write reaches all of them. So several could not be kept all or none when the queue stops halfway. A page that raises two limits sends one after the other, each with its `--was` and `--was-until`. Until the second one is there, the lower one still holds.

**`--try`** is refused like the change itself. `costs_at_most` is the most that the month of the bill can cost then, with what is spent already and with what comes back at each `--until`: the limit of the month, or less when the limits of its days that are left come to less, and never less than what is spent and set aside already. `until` is when that month ends. `then` is the value that would come back at the end of the order, and `null` when it has no `--until`. `ends_at` is the first moment at which the money of a day or of the month ends if as many work then as jobs need now, also on a later day of this month. Each is `null` when nobody knows it, and for a setting that has nothing to do with money.

| `refused` | When |
|---|---|
| `out-of-bounds` | another kind of value, outside the bounds, an `--until` that is over, or `--default` where there is none |
| `changed-meanwhile` | `--was` names another value than the one that holds, or `--was-until` another end. So a limit that somebody has set until the evening is not made lasting by a page that did not see the end |
| `may-not-steer`, `card-says-no`, `no-effect-now` | as in `why_not` |
| `unknown-setting` | there is none of that `id` and name, or this reader may not see it |
| `not-kept` | the disk is full, or `computers.json` is not there, cannot be read or cannot be written, or somebody has changed it by hand while this was being written. What held holds, and the file says it |
| `may-still-hold` | the disk took one part of the change and not the other, and what was written could not be taken back. It may hold now or later. Make room, and read the list again |
| `too-old` | the queue, or the receiver of this computer, is from before 0.18.0, or from before 0.20.0 when several are tried at once, the value is a word of a `choice`, or `--was-until` is typed |
| `connection-ended` | no answer came. Read the list again before you try once more |

`setting` stands beside a refusal when this reader may see it.

- **One place for each, and the last word wins.** A change from the page is written into `computers.json` itself, as `lease rent limit` does. So the file and the page cannot differ, and a number that somebody writes there by hand later holds from then on. `rent.on` and `in_queue` stand in the state of the queue, and no file says them. So an update, a restart, another program and a card that is laid again change none of them.
- **When `--until` comes, what stood there before comes back.** The queue keeps that beside the line from the moment of the change. A change is there whole or not at all: when the queue stops halfway, or the disk takes only a part of it, the next start holds either what was before or what is after, each with its value, its end and what comes back. When somebody has written a third number into the file before that start, the lowest of the sums that were said for good holds. It comes back only while the value of the change still holds: whoever has said another one meanwhile, in any way, has the last word. So does a command that says the same value: `lease rent limit`, `lease rent size`, `lease rent on`, `lease rent off`, `lease out` and `lease in` are for good, unless they name an end of their own. A computer that was out already is out again after `in_queue off --until`, for as long as it was meant to be. Once the entry of the rented ones is taken out of `computers.json`, nothing of them comes back. A second change with an end before that of the first one goes back to the first one, and with a later end it takes its place. When the queue was not running at that moment, it puts the value back at its next start, before it rents anything. The same value without `--until` stays for good. When the file with the state of the queue is damaged, the ends are lost with it, and the values that `computers.json` says stay without an end. The queue looks at the file every five seconds, so a number that somebody writes there and puts back before the next look changes nothing.
- **Money never rises by itself.** The one higher limit that comes back at an end is the one that somebody had set, and that a lower one took the place of for a while. An update changes no limit. `--default` never touches `rent.day` and `rent.month`, because they have none.
- **Nothing ends a running job.** Fewer rented computers, less money or `rent.on` with `off` let those that are there finish, also at the end of `--until`. (`lease rent on --until` is another order: it ends them at its hour, as part 13 says.)
- **The way back to 0.15.1.** It reads the old files and not `computers.json`, so `person`, `gives.shared` and `rent.stays` are again what those files say. Renting on or off, the limits of money, the number of rented ones and `in_queue` stay as they are, also those set with `--until`, because 0.15.1 does not know the ends. So set such a limit of money back before you go back.

**`mends`, in `rented` of the status,** names the settings that keep the next computer away while a job needs one, the nearest first: `[{ "id": "rent.month", "why": "money-of-the-month", "at_least": 23.5 }]`. With several each of them is needed. `why` is `off`, `most-at-once`, `money-of-the-day` or `money-of-the-month`. `at_least` is the lowest value that does, in steps of the setting, and `null` for `rent.on`. It is empty when no job needs one, when one comes anyway, and when no setting would help, as while the renting service does not answer.

`lease status --json` prints the state: with `--key <file>` what the key may see, and without it what this computer may see. When the queue does not answer, the command ends with 1. This is the answer at 14:10, without Heron and Skiff, which look like these two:

```json
{ "form": 1, "at": "2027-04-14T12:10:00Z", "may_steer": true,
  "groups": [
    { "name": "Anvil", "cores": 8, "given": 6, "held": [], "limits": [], "only_own_jobs": false,
      "processors": 12, "used_cores": 11.1, "used_by_jobs": 2.6, "ceiling": 8, "used_at": "2027-04-14T12:09:50Z",
      "mode": { "is": "shared", "by": "seen", "since": null, "until": null, "cores": { "full": 11, "shared": 8 } },
      "computers": [{ "name": "Anvil", "state": "works", "since": null, "load_percent": 71, "disk_free_mb": 210000, "memory_free_mb": 9200 }],
      "runs": [{ "number": 478, "on": "Anvil", "project": "brook/tidebook", "title": "Tides page", "since": "2027-04-14T12:06:05Z", "usual_seconds": 360, "expected_seconds": 360, "fewer_cores": false, "state": "runs" },
               { "number": 469, "on": "Anvil", "project": "brook/harbour", "title": "Harbour waves", "since": "2027-04-14T11:50:05Z", "usual_seconds": null, "expected_seconds": null, "fewer_cores": false, "state": "runs" }],
      "hidden": { "jobs": 0, "cores": 0, "computers": 0 } },
    { "name": "Gable", "cores": 4, "given": 2, "held": [], "limits": [], "only_own_jobs": false,
      "processors": 8, "used_cores": null, "used_by_jobs": null, "ceiling": 4, "used_at": null,
      "mode": { "is": "shared", "by": "seen", "since": null, "until": null, "cores": { "full": 7, "shared": 4 } },
      "computers": [], "runs": [], "hidden": { "jobs": 1, "cores": 2, "computers": 1 } }
  ],
  "waiting": [
    { "number": 481, "project": "brook/tidebook", "title": "Timetable import", "since": "2027-04-14T12:08:00Z", "why": "no-free-cores", "on": null, "ahead": 0, "not_rented": "project-says-no", "starts_about": null,
      "reasons": [{ "on": "Anvil", "why": "cores", "program": null, "needs_cores": 4, "free_cores": 2 }, { "on": "Heron", "why": "system", "program": null, "needs_cores": null, "free_cores": null }] },
    { "number": 483, "project": "brook/harbour", "title": "Harbour waves", "since": "2027-04-14T12:09:00Z", "why": "no-free-cores", "on": null, "ahead": 1, "not_rented": "too-large", "starts_about": null,
      "reasons": [{ "on": "Anvil", "why": "cores", "program": null, "needs_cores": 6, "free_cores": 2 }, { "on": "Heron", "why": "system", "program": null, "needs_cores": null, "free_cores": null }] }
  ],
  "waiting_hidden": 1,
  "rented": { "on": true, "works": 3, "spent_today": 4.65, "limit_day": 6.00, "spent_month": 21.40, "limit_month": 40.00, "currency": "USD", "ends_at": "2027-04-14T12:58:00Z", "why_not_more": "money-set-aside", "wanted": 3, "computers": 3, "hours_month": 12.5,
    "renews_at": "2027-04-27T09:00:00Z", "price_hour": 0.39, "switched": { "on": true, "by": "person", "since": "2027-04-12T07:30:00Z" }, "mends": [],
    "runs": [{ "number": 472, "on": "Rented 1", "project": "brook/harbour", "title": "Harbour waves", "since": "2027-04-14T12:03:00Z", "usual_seconds": 540, "expected_seconds": 540, "fewer_cores": false, "state": "runs" },
             { "number": 473, "on": "Rented 2", "project": "brook/harbour", "title": "Harbour waves", "since": "2027-04-14T12:03:00Z", "usual_seconds": 540, "expected_seconds": 540, "fewer_cores": false, "state": "runs" },
             { "number": 475, "on": "Rented 3", "project": "brook/harbour", "title": "Harbour waves", "since": "2027-04-14T12:04:00Z", "usual_seconds": 540, "expected_seconds": 540, "fewer_cores": false, "state": "runs" }],
    "hidden": { "jobs": 0 } },
  "unusual": [{ "what": "money-ends", "computer": null, "since": "2027-04-14T12:09:00Z", "ends": "by-itself", "who": null, "why": null }],
  "standing": [
    { "project": "brook/tidebook", "count": 1, "why": "cores", "since": "2027-04-14T12:08:00Z", "ends_by": "by-itself", "on": "Anvil", "needs_cores": 4, "free_cores": 2, "ceiling": null },
    { "project": "brook/harbour", "count": 1, "why": "cores", "since": "2027-04-14T12:09:00Z", "ends_by": "by-itself", "on": "Anvil", "needs_cores": 6, "free_cores": 2, "ceiling": null }
  ],
  "standing_hidden": 1,
  "state": { "is": "well", "why": null, "since": null, "likely_done_at": null, "ends_by": null, "waiting_since": "2027-04-14T12:07:00Z" },
  "today": { "since": "2027-04-13T22:00:00Z", "jobs": 63, "by_project": [{ "project": "brook/harbour", "jobs": 31 }, { "project": "brook/tidebook", "jobs": 27 }], "hidden": 5, "usual_by_now": 52 },
  "pause": { "on": false, "reaches": { "computers": 4, "hidden": 2 } },
  "first": null, "avoids": [], "avoids_hidden": 0 }
```

A group is one computer, or several that share a processor (part 11). `only_own_jobs` is `true` while its disk is getting full (part 17). With a key, `out` and `in` take the name of a group and mean all of it. When only some of a group are out, `on` in `held` names them, and the line of `lease status` does too: `Desk cpu: Mill out of the queue`. `null` means the whole group. Computers that this key may not see are left out, so the list can be empty. Gable works only for an area that this key may not see, so the computer is only counted. Its group still has a name, because this key may take it out. For a key made with `--may look`, and on a computer that may not steer, the `name`, `held`, `limits` and `only_own_jobs` of such a group are `null`, and so is `computer` in `unusual`. Without `--json` its lines say `a computer of another area`. The `on` of a job that this key may see is `null` when it may not see the computer on which it runs. A computer that works for several areas is named to whoever may see one of them, and the jobs of the others are counted under `hidden`. Work that may not leave its computer is counted whatever the key, because Kettle does not know its name. `starts_about` is a guess. So is `ends_at`, when the money sets it; with `--until` it is that hour, if it comes first. `"rented": null` means that there is no renting, and any other `null` that something is not known or does not apply.

**How much of its processor is in use** stands in five fields of each group:

| Field | What it says |
|---|---|
| `processors` | the cores of the processor |
| `used_cores` | how many of them everything there uses, jobs included, with one decimal |
| `used_by_jobs` | how many of those jobs use, also jobs of areas that the reader may not see. A job on the graphics card counts with what it uses of the processor |
| `ceiling` | the cores that jobs may have there when nothing else is in the way: the lowest of what the computers, their group, `computers.json` and the processor allow |
| `used_at` | when it was measured |

`used_cores` is what was in use since the computer spoke last, mostly for 5 to 20 seconds, and no average over minutes. Of computers that share a processor it is what the one around the virtual machines measures, because their work is in its numbers already. `load_percent` of a computer is something else: only the work beside the jobs. `used_cores`, `used_by_jobs` and `used_at` are `null` together when nobody can say it for the whole: the computer that measures it is silent, or a machine that has jobs is silent or does not say what they use. They never say a part. They are `null` too when the reader may not see the computer that measured it. An older queue does not have these five fields.

**What a page shows first** stands in fields that came with 0.11.0. An older queue has none of them. `null` always means that it is not known.

| Field | What it says |
|---|---|
| `state` | how all of it is, in `is`: `broken`, `paused`, `slow` or `well`, the most serious first. `why` is a code of `unusual` with `broken`, one of `standing` with `slow`, and `paused` with `paused`. `since` says from when on, and `ends_by` who ends it. With `well` these three are `null` |
| `likely_done_at`, in `state` | when all the work that waits now is likely to be over; only with `slow`, and `null` as soon as this cannot be foreseen for one of the jobs |
| `waiting_since`, in `state` | since when the oldest job waits, also one that this reader may not see |
| `paused`, in `state` | while all work is paused, whatever `is` says: `{ "until": "2027-04-14T16:00:00Z" }`, or `null` as `until` when no end was said. Everybody gets it. At any other time it is not there |
| `standing` | the jobs that wait, put together by project, reason and computer, the largest group first. `since` and the numbers of cores are those of the job that waits longest. `on` is `null` when it is no single computer, when the reader may not see it, and for a rented one. `standing_hidden` is the same number as `waiting_hidden` |
| `other_system` | only while jobs wait for a system of which no computer is on and a computer of the other system is free for them (part 3), since 0.18.0: `[{ "needs": "linux", "has": "macos", "count": 3, "since": "2027-04-14T06:12:00Z", "on": ["Heron"] }]`. At most one entry for each system. `count` is how many of the jobs that this reader may see by name would begin there, each judged alone, `since` is when the oldest of them began to wait, and `on` names the free computers that the reader may see. At any other time it is not there |
| `today` | the jobs that were typed since midnight, by the clock of the computer that keeps the queue. `usual_by_now` is the middle of what the last seven days had by this hour, and `null` with fewer than four days that had jobs. `hidden` counts jobs without a name |
| `pause` | only for whoever may pause. `on`; then also `by`, `since`, `until` and `running`, how many jobs still run. `reaches` says how many computers a pause stops, and how many of these the reader may not see. One that gives no cores by its own settings and has no graphics card for jobs is not counted |
| `first` | the project that goes first (part 9), since 0.14.0: `{ "project": "brook/harbour", "by": "person", "typed_on": "Heron", "since": "2027-04-14T08:12:00Z", "until": "2027-04-14T16:00:00Z" }`, and `null` while none does. `project` and `typed_on` are `null` when the reader may not see them |
| `avoids` | the projects that keep off a computer (part 9), since 0.14.0: `[{ "project": "brook/harbour", "on": "Heron", "by": "person", "typed_on": "Anvil", "since": "2027-04-14T08:12:00Z", "until": "2027-04-15T06:00:00Z", "why": "harbour release" }]`. `avoids_hidden` counts those of which the reader may not see the project or the computer |
| `faults` | only for whoever may pause, and only while there are any, since 0.20.0: faults of Engine Room itself that the queue met (part 17), as `[{ "at": "line/domain/bars.ts:424", "job": 418, "since": "2027-04-14T09:40:00Z", "does": "set-aside" }]`. `at` is the place in the program, or `null`. `job` is `null` when no job is the cause. `does` is `set-aside`, `nothing-begins`, `not-shown` (that job is missing in `lease status`) or `passed-over` (what was said was kept in its plainest form, or what follows from it was left out) |
| `in_itself` | for everybody, and only while it is so, since 0.20.0: `{ "nothing_begins": "2027-04-14T09:40:00Z", "list_incomplete": null }`. Engine Room has a fault in itself (part 17): since then no job gets a place, or something is missing in this list. While `nothing_begins` has a time, `state` is `broken` with `null` as `why`. It is no code of `unusual`, because the programs that read those know them one by one |
| `no_cores`, of a computer | only while `computers.json` gives jobs no cores there: `{ "until": "2027-04-14T10:00:00Z" }`, or `null` as `until` when it has no end. `ceiling` of its group is 0 then, unless others that share the processor give some. A computer whose `computer.json` names no `cores` never has it: it still runs one job at a time |
| `mode`, of a group | what holds for that processor (part 9). `by` is `seen` when nobody has said a word, and then `since` and `until` are `null`. `cores` says how many cores jobs may have in each mode when nothing else is in the way. `null` for a group whose computers the reader may not see |
| `expected_seconds`, `fewer_cores`, of a run | how long this run will probably take on the cores that it got, and whether they are fewer than it usually takes. `usual_seconds` stays the time on its usual cores |
| `on_system`, of a run and of each of `running` in `shares` | `linux` or `macos`, the system of `on`, since 0.19.0. Only for a job with [a way for each system](#one-command-and-another-way-on-each-system), not when the reader may not see `on`, and not for a job that stays at home, because the queue hears nothing of its ways. `system` says what the job needs, and is `any` then also while it runs. Each run in the record has the same field |
| `shares`, of a run or a job that waits | only for a job in shares, since 0.15.0: how they stand. The job has one entry, under the computer of the first share that runs, or among those that wait while none runs. See below |
| `renews_at`, in `rented` | the moment from which the money of the month counts anew, as `lease rent` says it in words, since 0.14.0. It is the end of the month that the renting service bills. `null` while the service has not said what was spent, and when it names no end: nobody knows it then, whether renting is on or off |
| `mends`, in `rented` | the settings that would let another computer come, since 0.18.0. See above |
| `price_hour`, in `rented` | what all rented computers that are there cost in an hour together, 0 without any |
| `switched`, in `rented` | who switched renting on or off last, and when; `null` when that was before 0.11.0 |

**A job in shares** is one entry, and one job for `today` and for the record. `on`, `run` and `given_at` are those of the first share that runs, `began_at` is when the first of all began, and `cores` are those of all that run, on all computers together:

```json
"shares": { "of": 8, "done": 3, "red": 1, "did_not_run": 0, "waits": 3, "running": [
  { "share": 4, "on": "Anvil", "cores": 2, "since": "2027-04-14T12:06:05Z", "run": "r418s4" },
  { "share": 6, "on": null, "cores": 2, "since": "2027-04-14T12:06:40Z", "run": "r418s6" } ] }
```

`of` is into how many the work was cut, `done` how many are over, `red` how many of these were red, and `did_not_run` how many ended without a result. After `lease --red` fewer than `of` run. `on` is `null` for a computer that the reader may not see. The other computers have no entry of their own for the job, so a page that draws what runs on each goes by `running`.

It is `slow` when a job that could run on a computer that is on has waited longer than nine of ten jobs did in the last seven days, and ten minutes at least. With fewer than four days in the record that is half an hour. Time in which all work was paused counts neither for the job nor for those of the seven days. It is `broken` when something under `unusual` needs a person. A computer that is only away is neither. `ends_at` in `rented` says when the money ends if the computers that are there now stay, also when no other one can be paid any more. With nothing left it is when the time that is paid already ends. It is `null` when there is none, and when a new day and a new month come before the money ends.

During a pause each group also has an entry in `held`, with `null` as `why` for whoever may not end it, and each waiting job has the reason `out`, so an older page shows all of it as closed.

**A group on which the brake would hold jobs back** (part 14) has the field `brake`, such as `{ "trial": true, "since": "2027-04-14T12:05:00Z", "load": 41, "processors": 10, "cores": null }`. `trial` says that it holds none back yet. `cores` is `null` while no new job would start, and then says how many cores all jobs there might have together, until that is the usual number. At any other time there is no `brake`. Nor is there one when this key may not see the computer whose numbers these are, the one that the group names as `alone`, and then `lease status` has no line about it either.

**One on which the brake for memory holds** has the field `memory_brake` beside it. `trial` is `false`, because it lets no new job start. A queue before 0.12.0 could say `true`: there it only said that it would hold. An example is `{ "trial": false, "since": "2027-04-14T12:10:00Z", "free_mb": 4710 }`, with what is free now. A job that it holds back has `short-memory` among its `reasons`, with `brake` beside it, such as `{ "since": "2027-04-14T12:10:00Z", "free_mb": 4710 }`. The same holds for when it is missing.

**One on which a job was ended as a last resort** within a day has the field `last_resort`, such as `{ "at": "2027-04-14T12:05:00Z", "memory_free_mb": 2210, "disk_free_mb": 11400, "held_mb": 53700 }`: what was free, and what the job held. Of several it is the last one. It is missing for whoever may not see that computer.

These are all codes of this form:

| Field | Codes |
|---|---|
| `state` | of a computer `works`, `free`, `silent`, `asleep`; of a job `starts`, `runs`, `drags` |
| `by`, in `held`, with `why`, `until` and `on` | `person`, `program` |
| `limits` | `short-memory`, `short-disk`, `on-battery`, `hot`, `only-landings`, `one-at-a-time` |
| `why` of a job that waits | `no-free-cores`, `no-free-memory` (`on` names the computer when it is only one), `no-free-mac`, `one-computer-only` (`on` names it), `after-other-work`, `needs-quiet`, `starts-now`, `nobody-takes-work` |
| `not_rented` | `needs-a-mac`, `project-says-no` (its settings say `"rent": false`: it cannot work there; from a queue before 0.9.5: they do not name it), `too-large` |
| `never_rented`, only when `not_rented` has no code for the reason; a new one may come | `card-says-no`, `own-folder`, `gpu`, `needs-quiet` (typed with `--alone` or `--pair`), `lacks-there` (a program), `not-prepared-there`, `lost-there` (two runs without a result), `no-docker-there` (on three computers), `came-in-vain` (two that could not run it), `queue-card-says-no` (no card on the queue's computer allows it), `older-version` (from before 0.9.5, where it was typed), `settings-unknown` (its `origin` is a folder), `brings-packages` (some that stand in no commit), `client-file` (a client has a file or a commit of it), `not-compared` (nobody could look for one) |
| `why_not_more` | `starts-of-the-day`, `money-set-aside`, `money-of-the-day`, `money-of-the-month`, `most-at-once`; also, since 0.18.0, `over-the-limit` (the next job could cost more than the limit of a day or a month), `unknown-money` (the service has not said what is spent) and `service-pauses` (the last one did not come up or could run nothing, or the service starts no more for now). `null` also while renting is off or has stopped, as `on` and `unusual` say |
| `what`, in `unusual` (part 14) | `computer-silent` (only one that has to be on, part 14; that any other is away says its `state`), `held-without-need`, `money-ends`, `renting-stopped` |
| `ends` | `by-itself`, `needs-a-person` |
| `is`, in `state` | `well`, `slow`, `paused`, `broken` |
| `ends_by`, in `state` and `standing` | `by-itself`, `person`, `project` (its settings) |
| `why`, in `standing` | the codes of `reasons` below; `ceiling` (cores are free, but jobs have all that they may have there), `reserved` (cores are not in use just now, but running jobs have them), `paused`, `money-used-up`, and the codes of `never_rented`; also `t3-late` (part 3). `null` when no computer gives a reason |
| `is`, in `mode` | `full`, `shared` |
| `by`, in `mode` | `seen`, `person`, `program` |

**A job that is set aside** (part 17) has `"set_aside": true`, since 0.20.0. Its `why` is then `null` and its `reasons` are empty. At any other time the field is not there.

**Why a job waits, computer by computer,** stands in its `reasons`: one entry for each computer that the reader may see and that does not take it now. An empty list means that this is not known, or not for this reader. For `cores` and `busy-beside`, `needs_cores` and `free_cores` say how many it needs there and how many are free; elsewhere they are `null`. Where `computers.json` alone keeps the job waiting, `tuned` says to what it holds that computer, such as `{ "jobs": 1, "cores": null }`. Both numbers stand there when both limits are in the way, and raising one alone would not help. Elsewhere there is no `tuned`. For `short-memory`, `kept_mb` says how much memory is kept for the person's own work there, when the job would have room without that; elsewhere it is not there. For a job on the graphics card, `memory` says beside it what it needs, such as `{ "needs_mb": 12288, "free_mb": 10240, "spare_mb": 8192, "guess": true }`: `spare_mb` has to stay free as well, and `guess` says that nobody has measured the job. For `needs-quiet` and `kept-for-another`, `alone` names the job that wants nothing beside it, such as `{ "on": "Anvil", "number": 495, "project": "brook/harbour", "since": "2027-04-14T12:03:00Z" }`. `on` is the computer where it runs or that is kept for it: this one, or another one that shares its processor, and `null` when the reader may not see that one. `since` is `null` while it is only kept, and `number` and `project` are `null` when this reader may not see the job. When no such job is in the way, or an older queue does not say it, there is no `alone`. The codes of `why` there come in three groups.

**Why no rented computer takes the work** stands in `standing` only when none of the own computers that are on could ever take the job, so that a rented one would be the only way. That goes for `card-says-no` (`ends_by` is `person`), for `project-says-no` and the other codes of `never_rented` (`project`), and for `money-used-up` (`person`). When own computers are only full, the reason is theirs. While renting is off, and for a job that needs a Mac, none of these codes comes. A job that a rented computer will take has `cores` and `by-itself`, also while that one is still coming up.

For this job it stays so:

- `system`: another system than the job needs
- `lacks`: a program is missing or too old, and `program` names it
- `chip`: another kind of processor than the job needs
- `memory`: too little memory, however little runs there
- `gpu`: no graphics card for jobs
- `may-not-go`: the card of this job's area does not name it, or this code may not leave
- `no-jobs`: it gives no cores to jobs. When only `computers.json` says so, `tuned` is `{ "jobs": null, "cores": 0 }` and `until` says when that ends, or `null`. In `standing` it ends `by-itself` when there is an hour, and by a `person` otherwise
- `takes-no-others`: it runs only what was typed on it
- `lost-twice`: it has lost this job twice, by a restart or a crash, because the code did not get there, or because its disk had no room for the copy
- `rented-in-vain`: it was the second rented computer that came for this job and could not run it
- `over-the-limit`: a rented computer would cost more for this job than the limit allows
- `not-prepared`: the copy could not be prepared there

Until somebody or something changes it:

- `out`: it was taken out of the queue
- `kept-off`: its project keeps off this computer for a time, until `until` and for the reason `because`
- `silent`: it does not answer
- `just-back`: it was silent and has answered again for less than two minutes
- `docker`: it has no Docker that works
- `no-tools`: it lacks Apple's command line tools (`xcode-select --install` there brings them)
- `old-version`: its Engine Room is too old for jobs of others
- `on-battery`: it runs on battery
- `hot`: it is too hot
- `short-disk`: its disk is nearly full
- `only-own-jobs`: its disk is getting full, so it takes no jobs of others
- `group-waits`: it waits for the silent computer that goes on for its group, and the answer names that one

Until something else is over:

- `cores`: too few free cores
- `one-at-a-time`: it runs one job at a time
- `gpu-busy`: another job has the graphics card
- `looks-for-card`: it still looks whether it has a graphics card. A job for the card ends as impossible once no computer has said for three minutes that it has one
- `short-memory`: less memory is free than this job needs
- `enough-of-others`: as many jobs of other computers as it takes
- `enough-copies`: as many jobs of this project as it takes while another project waits, or while its disk has little room
- `only-landings`: it takes only landings
- `others-can`: it computes last, and another computer can take the job, now or once what keeps that one back has passed
- `went-silent`: it went silent twice with this job, and another computer can take it
- `needs-quiet`: this job, or one that runs there, wants nothing beside it
- `kept-for-another`: its cores are kept for a job that waits longer
- `copy-in-use`: another job has the only copy of this folder, and there is too little free disk for a second one
- `busy-beside`: work outside the queue leaves too few cores
- `looks-for-program`: it still looks whether it has a program
- `code-on-its-way`: the code is not in the queue yet
- `queue-full`: the disk of the queue has no room to hand out the code
- `with-its-pair`: the other measurement of the pair ran on another computer
- `not-heard-yet`: the queue has just started and has not heard from it

The answer of the queue never holds a command, the folder of a job or an output.

**The jobs that were typed on this computer** and have not ended stand beside it, under `own`. The command adds them itself, and only without `--key`. They never go over the queue. This is the field at 14:10 on Heron:

```json
{ "own": [
    { "number": "470", "state": "runs", "folder": "/Users/alice/tidebook", "command": "npm run build:mac", "run": "11111111a7b44e1b35d0", "session": "22222222-7a02-4d8e-9f61-c2a4e0b7d915", "title": "Tides page" },
    { "number": "478", "state": "runs", "folder": "/Users/alice/tidebook", "command": "npm run e2e", "run": "33333333c4d2418f9c6a", "session": null, "title": "Tides page" }
] }
```

Each job has these fields too:

- `run`: the id that its programs have in `LEASE_RUN`, and `null` while it waits. Each line of `runs` in a group has it as well, unless the queue is older than this field. A job that is only counted shows nothing of it.
- `session`: the agent's session that typed it, and `null` when no agent did. It never leaves this computer, so it stands under `own` alone.
- `title`: whose job it is, as `--as`, `LEASE_WHO` or `who` said it, and `null` when nobody did. It stands here also when the queue shows none, because it hears only numbers of the job.

`state` is `waits`, `starts` or `runs`. `number` is a text here, because a job of Heron's own line is called `Heron-1`. Both are `null` for the moment before the queue has told of the job. `command` is `null` when something in it looks like a password, or when it does not fit on a line. Two kinds of commands are missing: one whose code is still being copied, and one that runs in place because the receiver could not be started. So an empty list means only that no job typed here is under way. When the queue does not answer, nothing is printed, so a program that finds no `own` knows nothing of these jobs.

`starts_about` of a job that waits is the hour of part 3, and `null` when the queue cannot foresee it.

`lease report --json --since 2027-04-14T00:00:00Z` prints one line for each job that ended since then, for whoever measures the queue. New fields may come, and a field that is there keeps its meaning.

**Each run** under `runs` has `run`, the id that its programs had in `LEASE_RUN` and that `lease status --json` showed while it ran. So a program that kept the id finds its own job in the record. A run that a queue from before 0.11.0 wrote down has `null`.

**A job in shares** (part 9) is one line. Its `runs` are those of all shares, each with `share`, the number of the share. Beside them stands `"shares": { "of": 8, "ran": [1, 2, 3, 4, 5, 6, 8], "red": [3, 5], "did_not_run": [7] }`. `cores_set_aside` is the most that they had at once, and `cpu_seconds` is what all used together.

**What held a job while it waited** stands there under `held_by`, also for a job that ended without having begun:

```json
"held_by": [
  { "why": "cores", "on": "Anvil", "from_at": "2027-04-14T12:08:00Z", "seconds": 412, "free_cores": 2, "needs_cores": 4, "ceiling": 6, "ceiling_by": "computer", "free_memory_mb": 9200, "needs_memory_mb": 1800 },
  { "why": "kept-for-another", "on": "Anvil", "from_at": "2027-04-14T12:14:52Z", "seconds": 95, "free_cores": 2, "needs_cores": 4, "ceiling": 6, "ceiling_by": "computer", "free_memory_mb": 9100, "needs_memory_mb": 1800 }
]
```

Each entry is the reason of the computer whose reason ends first, as in part 3. Only computers to which the job may go count, so none of another area is named or measured. `rented-only`, with `null` as `on`, says that none of those can ever run it and that it waits for a rented one. A new entry begins when the reason or the computer is another one. The numbers are those of the moment when it began, and `free_cores` are those that jobs could still get. `ceiling` is how many cores jobs may have there at most, and `ceiling_by` says who set it: `computer` (its own `computer.json`), `tuning`, or `group` (what a group that shares a processor may use together). There are at most 20 for a job. When more come, the two neighbours that lasted the shortest become one, with the reason of the longer, and `joined` says how many entries it was. A job that got its place at once has no such field, and neither has one from an older queue.

**When a job would have begun by the other rule for cores** (`by-use`, part 14) stands there under `by_use`, as long as the limits of the settings decide: `{ "at": "2027-04-14T12:08:10Z", "on": "Anvil", "cores": 4 }`. With `null` in all three the limits began it sooner. A job that neither rule let begin has no such field.

**What the brake would have done** (part 14) lies in files, one for each day (UTC), such as `2027-04-14.brake.ndjson`: with a queue in `~/.oma/engine-room/data/queue/record/` on the computer that keeps it, and on a computer that decides alone in `~/.oma/engine-room/data/record/`. They stay for 90 days, like the lines about jobs. There is one line for each time that it would have held or let go:

```json
{ "form": 1, "what": "brake", "group": "Desk", "at": "2027-04-14T12:10:00Z", "load_per_processor": 4.1, "processors": 10, "cores_given": 6, "cores_jobs_use": 3.2, "cores_others_use": 6.6, "jobs_waiting": 4 }
```

`what` is `brake` or `let-go`. The two numbers of cores in use are the averages with which the queue reckons (`outsideMinutes`), and `null` when nobody has said them. `jobs_waiting` counts the jobs that waited and could have run there. A `let-go` with `null` as `load_per_processor` came because nobody said the load any more. Two `brake` in a row mean that the queue began anew between them, or that the load rose again while the cores came back. No line names a project, a program or a job.

**The brake for memory** writes into the same files, with `memory` as `what`:

```json
{ "form": 1, "what": "memory", "does": "hold", "group": "Desk", "at": "2027-04-14T12:10:00Z", "memory_free_mb": 4710, "memory_jobs_hold_mb": 14200, "memory_others_hold_mb": 13858, "jobs_waiting": 4, "acts": true }
{ "form": 1, "what": "memory", "does": "let-go", "group": "Desk", "at": "2027-04-14T12:14:20Z", "memory_free_mb": 12300, "memory_jobs_hold_mb": 6100, "memory_others_hold_mb": 14368, "jobs_waiting": 2, "acts": true, "lowest_free_mb": 3120, "held_seconds": 260 }
{ "form": 1, "what": "memory", "does": "lowest-of-hour", "group": "Desk", "at": "2027-04-14T12:11:40Z", "lowest_free_mb": 3120 }
{ "form": 1, "what": "memory", "does": "free", "at": "2027-04-14T12:12:00Z", "computers": [{ "on": "Anvil", "memory_mb": 65536, "free_mb": 20480, "jobs_mb": 6100, "reckoned_mb": 7000, "over_mb": 0, "cores": { "of": 12, "others": 2.1, "jobs": 5.4, "given": 6 }, "mode": "shared", "mode_by": "seen", "t3": [{ "on": "Anvil", "ms": 240, "late": false }] }] }
```

These are numbers of one moment and no averages, and `null` when nobody has said them. `hold` and `let-go` have `"acts": true`. In a line without it, from before 0.12.0, the brake was on trial, and jobs still started. `lowest_free_mb` at a `let-go` is the least that was free while it held. A `let-go` with `null` as `memory_free_mb` came because nobody said it any more. `lowest-of-hour` comes once for each hour, whether the brake would hold or not, so that whoever looks more often can compare the dips. Its `at` is the moment of that look and not the end of the hour, so it can be earlier than that of the line before it. An hour in which the computer said nothing has no such line. When the queue begins anew, what it saw in that hour until then is lost.

`free` comes once a minute, with every computer that says what is free: how much memory it has, what is free, what its jobs hold (`jobs_mb`), what was reckoned for them (`reckoned_mb`), and what some of them hold beyond that (`over_mb`). It names each computer and not the group. `cores` says how many the computer has, how many other work and jobs used in the last minute, and how many its jobs were given. `mode` is `full` or `shared` for the whole processor, and `mode_by` says whether that was `seen` or `said` by hand. Both are there only when somebody has set the mode by hand, or while a job waits for cores of that processor. In every other minute they are left out, because minute by minute they would tell when somebody sat at the computer. `t3` has how long each T3 Code there took to answer, and `null` when nobody asks it. By these lines somebody can judge later whether the rules for memory and for cores let too much or too little start.

**A job that was ended as a last resort** (part 5) leaves a line there too, and this one tells what was done and not what would have been:

```json
{ "form": 1, "what": "last-resort", "group": "Desk", "at": "2027-04-14T12:05:00Z", "memory_free_mb": 2210, "disk_free_mb": 11400, "held_mb": 53700 }
```

**Each word that was said by hand, and each number that somebody has set,** leaves a line there too:

```json
{ "form": 1, "what": "pause", "of": null, "from": "works", "to": "paused", "by": "person", "at": "2027-04-14T11:18:00Z", "until": "2027-04-14T13:00:00Z" }
{ "form": 1, "what": "mode", "of": "Desk", "from": null, "to": "full", "by": "person", "at": "2027-04-14T18:02:00Z", "until": "2027-04-15T06:02:00Z" }
{ "form": 1, "what": "out", "of": "Heron", "from": "in", "to": "out", "by": "program", "at": "2027-04-14T18:05:00Z", "until": "2027-04-14T18:35:00Z" }
{ "form": 1, "what": "first", "of": "brook/harbour", "from": null, "to": "first", "by": "person", "at": "2027-04-14T18:06:00Z", "until": "2027-04-14T20:06:00Z", "typed_on": "Heron" }
{ "form": 1, "what": "avoid", "of": "Heron", "project": "brook/harbour", "from": null, "to": "avoids", "by": "person", "at": "2027-04-14T18:07:00Z", "until": "2027-04-15T06:00:00Z", "typed_on": "Anvil" }
{ "form": 1, "what": "setting", "setting": "computers.Anvil.cores", "from": 6, "to": null, "by": null, "at": "2027-04-14T18:10:00Z", "until": null, "typed_on": null, "through": null }
```

`to` holds from `at` on, until `until`. A word that ends at its hour has a line of its own, with `program` as `by`. For `out` a line says what is different for the computer: when it was out already and stays out for longer, `from` and `to` are both `out`, and when nothing is different there is no line. `of` is `null` for all computers, and with `first` it is the project. When a second project takes the place of the first one, both have a line. `typed_on` is there only for `first` and `avoid`, and `null` when it ends. A `setting` is a number of `computers.json`, a limit or the number of rented computers (`rent.limit.day`, in dollars, `rent.size`), or how many cores a computer or a group gives (`gives.Anvil`). `null` means that nobody has set it. `rent.on` and `computers.Anvil.in_queue` are `true` or `false`. Since 0.18.0 `by` is `person` or `program` for what a command has changed or an end has put back, `typed_on` says on which computer, and `through` is the word behind `--from`. All three are `null` for a change by hand in the file, because a file does not say who made it. The queue compares them every few seconds with what it saw last, so a change that was made while it was off is written down when it is back. Other fields of `computer.json`, such as those for memory, leave no line. Only the queue writes settings; a computer that decides alone does not.

**A job that starts several processes** finds in `LEASE_CORES` how many. A test runner that asks the system instead hears all the cores of the computer, and its processes then wait for each other. Without a queue the variable is not there, and the system is asked.

**A program that runs checks,** such as a script of yours, types `lease cpu -- npm test` and takes the exit code. Two variables are there for it:

- `LEASE_TIED=yes`: the job ends with the command that handed it in, instead of going on.
- `LEASE_RESULT=<file>`: at the end that file says how it ended and on which code, apart from the output.

```json
{ "form": 1, "job": "412", "how": "ran", "exit": 0, "computer": "Anvil", "result_of": null,
  "commit": "3f9c21d8a04b7e6c95d1f0823ab46ce7715d9e02", "uncommitted": 2,
  "tree": "5e0b7c41d9a2f6637b08cc1495ed20a7f1836be4" }
```

`how` is `ran`, `too-long`, `hung`, `short-disk` (a disk was almost full, or the job was ended as a last resort, part 5), `did-not-run`, `withdrawn`, `replaced`, `refused` or `not-now`. After a result from memory, `result_of` names the job that ran. After a last resort there is also `last_resort`, with `memory_free_mb`, `disk_free_mb` and `held_mb`. A line of `lease report --json` has the same field. After a job in shares there is `shares`, such as `{ "of": 8, "red": [3, 5], "did_not_run": [] }`.

## 16. Before you trust it

**A job can do whatever you can.** It runs in your account. It can read your keys, use your sign-ins, change your files, end your programs and reach your network, like every command that you type. Engine Room decides when a command runs and where. It does not look at what the command does. So hand in only what you would also run in your own terminal.

`lease help trust` says so on every computer:

```
$ lease help trust
What a job can do on this computer
  Whatever you can. It runs in your account, with your programs, keys and sign-ins. A package that a job installs can read them.
  All jobs on a computer share that account. While a client's job runs, another job there could read its copy.
  It works on a copy of your code and gets few of your variables. Neither would stop a program that means harm.
  When a computer has less than 3 GB of memory and less than 15 GB of its disk free at the same time, Engine Room ends the job there that holds the most memory. It ends no program of yours for that.
What leaves this computer
  With one computer Engine Room sends nothing. It has no server of its own, no account, and tells nobody that you use it. Only when somebody types lease help does it ask the public repository for the number of the newest version, and it says nothing about this computer.
  A job has your network, and could send away whatever you can read.
  In a queue: the files of your project, uncommitted ones too, and the history of that commit. They go to the computer that keeps the queue and to the one that runs the job; to a rented one when the card of the area has "rented": true, and then every command of its projects may go there. The code of an area whose card is a client's never goes to a rented one.
  Never: a repository that no card names, one that a card keeps at home, or a folder in no repository when nobody can tell whose it is. Of their jobs others get a number, cores and times.
What stays there
  the output of a job and the files it brought, with the queue      24 hours, files 3 GB together
  the same, once your computer has fetched the files,
    and the queue's disk has less than 40 GB free                   10 minutes
  the same where it ran, once the queue has the files               10 minutes, or 1 with less than 40 GB free
  files that came back, on your computer                            3 days, 3 GB together
  one line about each job: command, tree, exit code, when, where    90 days
  the copy with what was installed in it, where it ran              24 hours after its last job, or less
  packages that came from your folder, where it ran                 a week at most
  the files of the project in the queue's store                     3 days after its last job
  images that a job has built, in the Docker where it ran           until somebody removes them
  what a client's job printed and brought, with the queue           24 hours after the last job that got it
  the same, once your computer has fetched all of it,
    or was heard again after it slept                               2 minutes
  of a client's code, on any other computer                         the line and the images
  on a rented computer                                              nothing; its disk is deleted when it goes
[0]
```

**In a queue this holds for every computer in it.** A job that was typed on Heron runs on Anvil with the keys and sign-ins of the account there. Whoever may type jobs for a computer can do there what that account can. So let only computers and people into a queue whom you would also give a terminal on yours.

**What it sees to:**

- Code goes only where a card allows it (part 12). What is about to leave is searched for passwords, and the search can miss one.
- On another computer a client's code goes as soon as the job is over, and what the job printed and brought soon after your computer has it (part 12).
- A rented computer holds none of your keys. It works for one project. When no job of that project has come for 15 minutes, or 30 when few starts are left, it goes with its disk. With `empty_minutes` in `computers.json` it stays for longer, or until the money ends, and its disk with the code of that project stays as long.
- When a job ends, what it started ends too (part 6). Your own programs and containers stay.
- The exit code and the output come from the run, and not from the agent that wrote the code.

**What it does not do:**

- It does not notice a file of a repository that a card keeps at home, once somebody has committed it into another project. Such files leave with that project, as long as they are less than a quarter of it (part 12).
- It does not keep the jobs of two areas apart while they run on one computer, such as those of two clients. The card decides which computers they may share.
- It does not hold back a bad package. Such a package can read your keys, send them away, and report a false result.
- It does not guard its own settings. An agent of your account can change the cards and `lease.json`, and so what may leave and where to. On the computer that keeps the queue, an agent or a job can also raise the limit of money, read the key of the renting service and make a key for Front Desk.
- Whoever is administrator of a computer can read what is on it, the company that you rent from too.
- Whoever can publish a release of Engine Room decides what runs on your computers once you install it.

You can try it yourself, as Alice does the next morning on Anvil:

```
$ lease cpu --system any --what "can a job see my keys" -- bash -c 'ls ~/.ssh'
id_ed25519
id_ed25519.pub
lease: job 530 ran on Anvil
[0]
```

## 17. Commands, exit codes, rare messages

A computer alone does not print the lines with a star. The star is added for this page.

```
$ lease help
lease: heavy commands take turns
  lease cpu -- <command>      wait for a place, run it on a copy of your code, give back output and exit code
  lease gpu -- <command>      the same for the graphics card
*     --system <kind> any (it runs the same everywhere), linux or macos; not needed for a command that lease.json names
      --minutes <n>   it may run this long; without it 30 minutes, or what lease.json says
      --short         it takes less than a minute (then it is ended)
      --what "<...>"  what a script of your own checks; such a job needs it
*     --need <what>   arm, memory (over 7 GB); several with commas
      --landing       the check a finished batch waits for: before all others
      --alone         nothing else runs beside it: only to measure time
*     --pair "<name>" with --alone: measurements to compare run on the same computer
      --here          in this folder: to repeat what has just failed, or because it cannot be a job
      --again         run it, although it has passed on exactly this code
      --clean         begin without the build products that an earlier job has left in the copy; it runs anew, as with --again
      --now           do not wait: when no place is free, say so and exit 75
      --as "<name>"   whose job it is; the variable LEASE_WHO does the same
  lease wait <number> [--max 10m]   its output and exit code when it ends; after --max say where it stands (exit 75)
  lease cancel <number>             withdraw a job that waits, or end one of yours that runs
  lease --red <number>              run once more what was red in that job, on your files as they are now
  lease first <number>              put a waiting job before the other jobs of its project
  lease status [--all|--json]       your jobs and how many others there are; --all: every job and computer
  lease check [--json]              whether the installation here is whole; starts and changes nothing
  lease report [--days 7] [--project "<name>"]   who waited for what, how long and why
  lease report --json --since <moment>   one line for each ended job, for a program
  lease project try -- <command>    what would happen to this command; nothing runs
  lease project format              every field of lease.json
  lease guard [on|off]              end heavy work beside the queue on this computer
                                    what you type with ! in the window of an agent counts as its own
* lease out ["<computer>"] [--for 30m --because "<why>" [--as <name>]]   no new job there; lease in ends that, and lease in --as <name> only what that name began
  lease pause [--until <hour>] [--because "<why>"]   no new job on any computer; lease go on ends that. What runs goes on
  lease full|shared "<computer>" [--until <hour or weekday>|--end]   full: jobs may use all its cores but the spare; shared: what the settings say. 12 hours when no end is said
  lease first --project "<project>" [--until <hour or weekday>|--end]   its jobs have their turn before those of all other projects; 2 hours when no end is said
  lease avoid "<computer>" --project "<project>" --until <hour or weekday> --because "<why>"   no job of that project begins there until then; --end in place of both ends it
*     --key <file>    for a program: with out, in, rent, status and report, as the key in this file; out, in and rent then print the new state with --json, or why not
* lease rent [on [--until <hour>]|off [--now]]   the rented computers
* lease rent size <n>               how many there may be, 0 to 100
* lease rent limit <day> <month>    how much they may cost
  lease settings [--json]           what can be set here, and what holds
  lease set <id> <value> [--of "<computer>"] [--until <hour or weekday>] [--try]   changes one of them, and with --try says what several <id> <value> would do together; --default in place of the value puts back what holds without a word
* lease key "<program>" ...         a key for a program that shows or steers the queue; with the name of a computer of the queue: whether it may steer the others
  lease share [--cores <n>] [--last] this computer keeps a queue for several; --last: it runs a job only when nobody else can
  lease join <address> <word>       this computer goes into a queue; lease join --cores <n>: so many cores for jobs
* lease leave ["<computer>"]        this computer goes out of the queue for good; on the one that keeps it, with a name: one that is silent for good
What a job can do, and what leaves this computer: lease help trust
When Engine Room itself does something wrong: lease help fault
For the file that your agents read first: lease help agents
This is Engine Room 1.0.0, and 1.1.0 is out. The first command of the installation, typed again, brings it
[0]
```

**Whose job it is,** when neither `--as` nor `LEASE_WHO` says it, `lease` asks the program under `who` in `computer.json` (part 9), and the first line that it prints is the name. It runs in your folder with your variables, and is ended after a second or when it has printed too much. When it fails, the job goes without a name, and nothing is said.

The last line comes only when a newer version is out, and `lease help` does not wait for the answer.

The exit codes stand in part 2. Three things are left: 1, when `cancel`, `first`, `out`, `in`, `pause`, `go on`, `full`, `shared`, `rent`, `report` or `status` could not do it; 127 and 137, which are the command's own; and 129, 130 or 143, when this command was cut and the job goes on.

**The job goes back into the queue by itself** after `Anvil did not take the job in time`, `the run on Anvil was ended from outside, without a result`, `Anvil lacks node 24 or newer (it has 20.1)`, or `Anvil could not prepare the copy ("npm ci" ended with 1; what it printed stands above)`. When a second computer cannot prepare it either, the job ends with 76. It also ends with 76 when the only computer that can run it has lost it twice. A computer that did not get the code twice, or had no room for the copy twice, has lost the job in the same way, so it goes to another one or waits for it. When no other one can ever run it, the last line says why: `lease: job 418 was started 4 times, and each time its code did not get to the computer. No other computer can run it. Type it again, or run it in your own folder: lease --here cpu -- <command>`, or `there was no room for its copy`. For a job in your own folder a program waits there for its place, also after its command was cut. When that program is gone, the line says it: `lease: job 451 can never run: the program that waited in your folder for its place is gone. It was ended from outside, or the computer was started anew. The command did not run. Hand it in again`. When it is there and does not answer, its place is free after 5 minutes at most, and after the second time the line says: `lease: job 451 can never run: the program that waited in your folder for its place did not answer. The command did not run. Hand it in again`. A command that had begun in your own folder, with `--here`, is not repeated: `lease: the run was ended from outside, without a result. It worked in your own folder, so it does not start again by itself: look what it changed, then hand it in again`. Nor does a job start again whose worker broke the rules of the passage: `lease: what came back from the run on Anvil cannot be believed, so job 451 ends without a result`.

**When the queue itself cannot give the code,** because its disk is full or it cannot read the code for a moment, that counts against no job and no computer. The job keeps its place and begins again after 5 seconds, then after 10, 20 and so on, with 5 minutes between two tries at most. Code that was gone is brought again, and only when that did not help does the job pause. The computer where it was typed has the code, so it can take the job meanwhile. While the disk is full the waiting sentence says it: `lease: job 418 waits until the disk of the queue has room to hand out its code. When it begins is not known. Go on with other work; this command ends with the result`.

**When the queue cannot reckon with a job,** Engine Room has a fault of its own, and only that job pays for it. The queue sets the job aside and goes on with all others. Whoever typed it reads at once:

```
lease: job 418 is set aside: Engine Room has a fault in itself that this job meets, so it gets no place. All other jobs go on. It is tried again from time to time, and when the queue gets another version or its computers change. Until then withdraw it: lease cancel 418. Somebody has to report the fault: lease check, on the computer that keeps the queue, says where it is
```

- **What was said in that moment holds all the same:** a job that was handed in, a run that began or ended, a word of a computer, a job that was withdrawn, code that came or was refused. Nothing of it has to be said again. When a computer comes back from a silence and tells what it ran meanwhile, each of those jobs is taken by itself, so one with which the queue cannot reckon shuts out neither the others nor the computer. What it has run is not run again by anybody.
- **It is no end.** The job keeps its number and its place. It is tried again after 10 minutes, after 20 more and then each hour, because a fault can pass by itself. It is also tried again when the queue has another version, and when a computer of the queue comes, goes, or has another system, processor, graphics card, memory, Docker or version of a program; a rented one does not count. It is not tried at each move, and a restart alone changes nothing.
- **One that runs goes on,** and its result comes home. Nobody is told to end a run because its job, or any other one, is set aside. Its cores stay taken until it is over, and a rented computer stays for as long as such a run may last. When its computer says nothing any more, the run counts as lost after the same time as any other, and the command hears that the job waits again. A queue that begins anew waits for nobody because of such a run. Jobs that wait for the same run wait with it, because they are the same work. A job in shares is one job here too.
- **Of two jobs that only together bring the fault,** the one that runs already is set aside, because that costs it nothing. Of two that wait it is the younger one, or the one that was set aside before. Of a job that runs and another that waits for its run, only the one that brings the fault is set aside, when that is the one that waits. When a second one would be set aside, the queue looks whether one and the same other job is the cause for both. It then sets that one aside, and the two go on. One that is over and brings the fault beside a job that waits is left out first, because nobody waits for it.
- **When three jobs or more wait and not one of them could get a place even if it were the only job,** no single job is the cause, and none is set aside. A computer can have said something that the queue cannot reckon with. While only one or two wait, nobody can tell that apart from a fault of the jobs, and they are set aside.
- **When no job is the cause,** nobody gets a place until it has passed, and the queue goes on hearing everything. A run on a computer that says nothing any more still counts as lost after its time, and its job waits again. Each move tries anew. `lease status` says so to everybody: `unusual: no job gets a place since 11:40, because the queue has a fault in itself. Jobs that run go on, and nothing is lost. Somebody has to report it: lease check, on the computer that keeps the queue, says where it is`.
- **On a computer that goes on by itself** while the queue is silent the same holds for its own line. Once the queue answers again, only what the queue says counts: a job that was set aside there is handed in like any other, and its command reads what the queue says of it.
- **`lease set --try` sets no job aside.** It reckons with limits that do not hold.
- **When only `lease status` cannot show a job,** that job is missing there and waits and runs like any other. Everybody reads that: `unusual: something is missing in this list since 11:40, because the queue has a fault in itself. Jobs run and wait as before. Somebody has to report it: lease check, on the computer that keeps the queue, says where it is`. When only its line in the record cannot be made, `lease report` lacks that job.
- **Where the fault is** stands in the log of the queue, `queue.log`, once for each job and place, in `lease check` there, and as `faults` in `lease status --json` for whoever may pause: the place in the program, the number of the job and since when. No command, no project and no area stands there, and not what the program said of the fault, because that could hold such a name.
- **Money stays within its limits.** A fault in what renting reads of a job sets that job aside, and with any other one nothing new is rented (part 13). What is there ends at the hour that the renting service was told when it was rented.

**Some faults still end the queue,** and its service begins it again after 3 seconds: when it cannot write its state or cannot make the text of it, because going on would mean to say what nobody has kept; when it cannot read its state at the start, or cannot make its first move; and when something outside of the decision fails, which is the files of its settings and keys, a change of a setting or of money that is under way, and the code, the output and the files of jobs. There only a new start finds out what holds, and for a change of money it takes what is safe.

A computer alone, and one whose queue is silent, goes by the same rules for its own line. Its `lease check` names the faults of its own line, and its log is `receiver.log`.

**Nothing ran:**

```
lease: "git push" acts on the outside, and that never goes through the queue: run it without lease. Nothing ran
lease: this command cannot go to another computer: the container it works in stands only on this computer. Hand it in with --here: it then waits for this computer alone, so what repeats belongs into a command of the project, which runs anywhere. Nothing ran
lease: this command is too long: one word of it may have 120 KB, and all of them together 900 KB. Put what is long into a file that the command reads. Nothing ran
lease: job 450 can never run: it needs swift 7 or newer, and no computer has it. Withdrawn
```

All end with 2, the last one with 76. On a laptop alone, no line speaks of another computer: `this command cannot be a job: the container it works in is yours. Hand it in with --here: it then runs in your folder. Nothing ran`.

**When `computer.json` says something that cannot be,** no job begins there, because nobody knows which queue is meant:

```
lease: "server" in ~/.oma/engine-room/config/computer.json has to be like { "address": "kettle.example.com:4600", "key_file": "~/.oma/engine-room/config/key" }. Until somebody mends that, nobody knows which queue this computer asks, and it begins no job. Nothing ran
```

**When the line of a computer cannot be read,** its file is set aside and a new one begins, and waiting commands hand their jobs in again. Only when that fails too, jobs run at once:

```
lease: !!! THE LINE IS BROKEN: its file cannot be read: running WITHOUT A QUEUE, perhaps beside another heavy run (delete ~/.oma/engine-room/data/line to mend it) !!!
```

**"Nothing ran" stands only where that is certain.** When the receiver of a computer falls silent in the middle, the command says what it knows:

```
lease: the part of Engine Room that keeps the jobs of this computer does not answer. The job keeps its place: lease status shows it
lease: the part of Engine Room that keeps the jobs of this computer does not answer, so nobody can say whether it has the job. Look with: lease status
lease: the part of Engine Room that keeps the jobs of this computer does not answer, so nobody can say whether that was done. Look with: lease status
lease: the disk is full, so the job could not be kept. Nobody can say whether it ran before. Look with: lease status
```

They end with 75, 75, 1 and 76. The third one is for an order, such as `lease cancel`. A command that has handed its job in and got no answer never runs it by itself beside that: the same work twice in one folder is worse than none.

**What else is settled:**

- **A job asks for input:** there is none. It reads the end of the input at once.
- **Two different jobs at once from one folder:** two copies, each prepared and kept by itself. With less than 30 GB free there is no second copy, and the jobs run one after the other.
- **What a job printed and brought** goes 24 hours after the job. For a client's job part 12 says when. When it brought files, it goes sooner. From the computer where the job ran, output and files go 10 minutes after the queue has all of them, or 1 minute while less than 40 GB of its disk are free. With the queue they have come home once every computer where such a job was typed has heard the end of the job, and was then heard for 10 minutes without a gap of more than a minute and asked for nothing of it. A computer that lacks something asks again sooner than that. After such a gap, as when it slept, and after a restart of the queue, the 10 minutes begin anew. Files that have come home take 3 GB together at most: above that the oldest go first, with their output. While less than 40 GB of its disk are free, all of them go. When a job ran on the computer where it was typed, its files lie there twice, packed and in the folder of results. The packed ones go after 10 minutes, but those of a green result that may be given again stay for 24 hours, because they are what is given. `lease wait` goes on giving a result for 24 hours, because it reads what lies on your computer. When the queue has lost its state and a job is still open whose files are gone where it ran, the job runs again.
- **Very much output:** it is passed on whole; from a rented computer 200 MB.
- **Copies** go when a job ends, and every six hours without one. A copy goes 24 hours after its last job. While less than 40 GB of the disk are free, it goes 6 hours after its last job. All copies of an account together take at most 6 GB, and above that the one unused longest goes first. A copy that a job has never goes for that, nor the one used last, nor the one on which a job has just ended, even when they take more. What a copy takes is measured when a job there ends; ten copies that have no size yet are measured each time. It counts the room on the disk, a file with several names in one copy once, and a file that is also linked from outside the copy whole. What Docker keeps is not counted.
- **The disk is almost full,** with less than 2 GB free: nothing new starts there, and a job that still prints is ended (part 5). A result that is there already waits for room.
- **Hardly any memory and hardly any disk:** the largest job there is ended as a last resort (part 5). On a computer whose disk always has less than 15 GB free, the memory alone decides.
- **The disk is getting full,** with less than 30 GB free: that computer runs only what was typed there, because each new copy needs room. `lease status` says so behind its name, `takes only its own jobs: 21 GB are free`, and a job that waits says `waits: the disk of Heron is nearly full. Somebody has to make room there.`
- **The laptop sleeps, or the clock jumps:** neither counts towards a limit or as hanging.
- **The queue comes back with an older state:** the computers tell it the highest number they have seen, and it goes on above that.
- **Two people work on the same project:** each computer goes by its own cards.
