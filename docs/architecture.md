# Engine Room: architecture

Engine Room lets heavy commands take turns on one computer or several.

This page is for whoever builds Engine Room. [The design](design.md) says what a person sees. This page says how the program is put together so that it comes true, and which rules in `.lawcheck/` keep it that way. Part 16 names every rule, part 18 what a release has to show on real computers.

The names are those of the design. Bob has one laptop. Alice has Anvil (Linux), Heron (a MacBook), Gable (for a client) and Kettle, which keeps the queue.

---

## 1. What runs where

```
  lease ----> receiver ----five calls----> worker --> the job
                 |
                 v
               queue   (on the computer that keeps it)
                 |
                 v
          rented computers
```

| Piece | How long it lives |
|---|---|
| **The command** `lease` | until the result is there, or somebody cuts it |
| **The receiver** | On a laptop alone the first command starts it, and it ends when nothing waits or runs. In a queue, or while the guard is on, it does not end by itself, unless its folder is gone (part 7). |
| **The worker** | one job |
| **The queue,** only on the computer that keeps it | always |

**All of them run in the person's account, and so does every job.** It works on a copy of the code, with that person's programs, keys and sign-ins, and can do whatever they can. Part 16 of the design says so to everybody who installs this.

**One laptop runs the same program.** Its receiver holds the line that the queue holds elsewhere, with the same code (part 5). **A rented computer** runs the same receiver and worker, with one key that is good until the computer goes.

---

## 2. What a computer needs first

`install/install` checks what is there, brings one archive, compares its sum and unpacks it into the person's home. Run again, it brings the newer version (part 7), and with `--from` whatever version lies at another address or in a folder. The archive holds the installer too, so that taking it off needs no download. In a release, the address that it fetches from names that release's number. It never asks for a password.

- **Linux:** `sh`, `curl`, `tar`, `git`, systemd, glibc 2.28 or newer. Jobs have Docker where the person's account may use it.
- **macOS:** 13.5 or newer with Apple's command line tools, which bring `git` and `python3`. A Mac without them takes no job. One that only this Mac can run waits and says so (`no-tools`).

**The language is TypeScript, on Node 24,** which comes in the archive. Nothing is built, and what ships has no packages. Node only takes the types off. `test/run.mjs` checks them with TypeScript's own compiler in a fixed version, which is never shipped. `package-lock.json` fixes what that brings along.

---

## 3. The parts of the program

An area is a folder of `src/`. Each area may use `shared` and the areas named beside it, through their `offers.ts` (`areas-apart`).

| Area | What it knows | May use |
|---|---|---|
| `shared` | what every area may use: `texts.ts`, `result.ts` and `fault.ts`, and the first ports of part 14 | |
| `passage` | the five calls between receiver and worker | |
| `run` | a job on its computer: the copy, the preparation, its programs, their end; and the watch of a run | `passage` |
| `code` | which repository, which tree, `lease.json`, the cards, and whether code may leave | |
| `line` | who is next, where, on how many cores, and when a job is over | |
| `rent` | how many computers to rent, for how long, with which money | `line` |
| `talk` | what computers say to each other, their keys, joining | `passage`, `line` |
| `telling` | status, report, record, what is unusual, and who may see what | `line`, `rent` |
| `guard` | heavy work beside the queue | |
| `words` | every sentence that a person or an agent reads | all but `run` |

**The worker is built from `passage` and `run` alone.** It holds no key, no card, no sentence and no way to another computer. The queue takes `passage` too, but only for the end of a connection, through which `talk` speaks.

**One program starts another by its name.** The command starts the receiver, and the receiver the worker. For a job in the person's own folder the command starts the worker too (part 6). Each writes `new URL('worker.ts', import.meta.url)` with the plain name in its place, so that the law can read it. No program imports another, or names one that it does not start (`areas-apart`).

**`run` has two sides.** `acts/work.ts` is the worker's: one job, from its first call to its last file. `acts/watch.ts` is the receiver's. It opens the door of a run, keeps what the worker says, and has the run ended when nobody waits for it any more.

The path of a file says what it is. What each type is for and may use stands in `.lawcheck/law.yaml`, and `lawcheck explain <path>` prints it.

| Path | Type |
|---|---|
| `src/<area>/domain/`, `ports/`, `acts/`, `forms/`, `offers.ts`, `adapters/<port>/` | `domain`, `port`, `act`, `form`, `offers`, `adapter` |
| `src/passage/calls/`, `src/words/sentences/` | `call`, `sentence` |
| `src/careful/`: the one way to the outside (part 14) | `careful` |
| `src/apps/`: puts one program together from its ports, `command`, `receiver`, `queue` or `worker` | `app` |
| `src/programs/`: starts one of the four, with the real adapters of this system | `program` |
| `rented/`: builds the image of a rented computer | `rented-script` |
| `plugin/`, with a manifest for each harness and `hooks/`, and `.claude-plugin/marketplace.json`, which points there: tells an agent at the start of a session (part 10) | `plugin` |
| `install/install`; what surrounds the code, such as `README.md`, `lease.json`, `.github/workflows/` | `installer`, `root-file` |

**What decides stands apart from what acts.** `domain` reaches nothing, gets the moment as a number and gives back what should happen. An `act` asks the ports, calls `domain` and does it.

---

## 4. One command, from start to end

1. **The command** reads the words and the folder. `code` says whose repository it is, which settings hold, and where the code may go. It takes the picture of the folder. A refusal ends here, before anything ran.
2. The command gives the job to **the receiver** on the same computer, through a file that only the person's account can open. The receiver keeps the job, whole, before it answers. From now on the job has a mark of its own that never changes.
3. The receiver puts it into a **line**: that of the queue, or its own.
4. The line gives it a place on a computer. The receiver there keeps that and starts **a worker**.
5. The worker lays the copy, prepares it and asks whether to begin. Then it runs the command and reports what the command prints.
6. When the programs of the job are gone, the place is free. The receiver keeps output and result until the queue has them.

**What Git keeps elsewhere goes as Git stores it:** a submodule as the number of its commit, a file of LFS as its pointer, each with a note that the command prints. A submodule with changes is refused, because the job would not see them. A history that is not whole here is sent as far as it goes.

**A look at more than 4 MB, and the packing of packages, run in a helper of their own,** which `code/folder` starts with `nice` behind all other work. So neither the command nor the queue stands still meanwhile. A lock lets one of them run on a computer at a time. The command notes every 8 MB up to which commits nothing was found, only for whole commits, and the next look with the same rules begins there. The queue looks for itself, by its own cards, before it hands the code to anybody. **When it refuses the code** (`code-refused`), the line keeps that with the job and leaves only the computer where it was typed among those that may run it. That computer has the code. The store never takes it, `codeDown` gives it to nobody else, and a queue that begins again, also in an older version, reads the same from the job. Why it was refused travels in a field of its own, `stays`, beside the `because` that older versions know.

**The card goes with the job.** `code` reads it where the command was typed, and the job carries its answers: which computers may run it (`heavy_on`), whether a rented one may, and whether the code is a client's (`kind`), so that none of it stays elsewhere afterwards. Whether a rented one may have the code says the card alone, and `readCard` reads `rented` as no on every card that is not `own`. `rent` in `lease.json` says only whether the command can work there, and `namedBy` finds its entry as for everything else. `whose` asks for `main` of a repository as for its `top`, and for the folders of whatever lies around either (`outside`). Before a picture may go to a rented computer, `ofClients` compares it and its history with every repository that `clientsOf` finds here, one after the other, and with the files that `loose` finds in the folders of `placesOfClients`. `repositories` says what it could not see (`missed`), and `clientsHere` takes that for a doubt only in the folders of `placesOfClients` and in a client's repository. When the look had too many folders, `clientsHere` looks once more with the client's repositories among the folders `closely`, so that each has a count of its own, and again only while that finds another one. Git's numbers of an unchanged repository are kept in the cache, under `counted`. `metIn` decides what counts: the names that excuse a file, the licences by their letters and the starters by the table that `test/starters.mjs` writes. What it meets stands as `to_rented` in the picture and counts before that of `Found`. The line gives a job only to a computer that is named there. A job that may not leave, or whose card names none, runs where it was typed. When a command takes along code of a second area, only what both cards allow holds, and the job names that area under `also`, so that the queue asks its card too. What a computer says of its own areas decides what it may see and never what it runs.

**Behind a clone of a folder** the address of the one other remote names the settings on this computer (`settingsAddress`), and nothing else. `whose` still asks only the remote that counts first, and a folder there keeps the code at home.

**Code that lies in no repository** belongs to the only card on the computer. It may go to the computers under that card's `heavy_on`. It goes to a rented one only when `recognise` names the folder, and so does what a command of a project takes along from such a folder. With two cards or none it stays, and also when the card keeps a repository that does not lie here to be compared with. The look for passwords comes first each time.

**A copy of a kept repository** is known by what it holds and not by its name. A repository stays when a quarter of its files of now are also in a kept one, or any commit that would leave. Files of at most 200 bytes, licences and fonts do not count on either side. Of the kept one every version of a file counts, old ones too. What lies in no repository, or is taken along, stays for one such file. The queue looks at code that comes up by the same rule. Whether the work lies in a repository or in none it takes from the computer where the job was typed, as it takes the project and the area, and it still looks by itself, by its own cards, for kept projects, files and commits, for passwords and for cards that nobody can read. A repository without an address stays there too when a kept one does not lie on the queue's computer to be compared with, or when it says a word of another area as far as the cards there know any.

**Where a sentence comes from.** No area but `words` holds one. The others give back a code with numbers and names, such as `waits-for-cores, Anvil, 4, job 415`. The command prints what `words` makes of it. Two rules hold that: `sentences-in-one-place`, and `texts-are-named` for everything that is sent.

**When a job that waits is spoken of again.** `words/domain/holds.ts` makes one key of what a job waits for and what somebody can do about it. All reasons of a turn at the cores have one key, and so have all of a computer that is away. `words/domain/hears.ts` says a sentence when that key is another one, or the hour that was said is, and a timer of the command asks it once when that hour has passed.

**What only the job knows is shown as its output,** never inside a sentence. That is so for the programs of a hung job and for what a failed preparation printed. The receiver reads the name of a missing program from the output, and it has to look like a file name. A phrase about a sign-in is quoted from a list of the program's own, by its number.

A line of the job that would show as `lease:` gets the mark of the design, in the one file that makes text of what a job printed, `src/words/sentences/printed.ts`. It judges what a terminal would show, after colours, carriage returns and backspaces, and over the border between two pieces.

---

## 5. The line

`line` has one function at its heart. It takes the state, what has just happened, the moment and the settings, and gives back the new state and what is to be told to whom. **It holds every line:**

| Whose line | Where | What it knows |
|---|---|---|
| Bob's laptop | his receiver | one computer without a number of cores, so one job at a time |
| the queue | Kettle | all computers, with their cores |
| Heron while the queue is silent | Heron's receiver | Heron and its cores; jobs are called `Heron-1` |

**What a person says by hand for a while** is part of that state: `pause`, `modes`, `first` and `avoids`, in `line/domain/by-hand.ts`. All hold moments of the wall clock, and each move looks first whether one has passed, so a restart or a sleep changes nothing about their end. The pause is one reason of its own for every computer (`out`) and stands before all others, so the rest of the decision does not know of it. A mode changes the settings and not the decision: `withModes` lays the ceilings of a full processor (`raised`) over them before anybody looks at the line. While nobody has said a word, both hand back the very same objects, and every decision is as before. `pauses` keeps the pauses of nine days that are over, the last 200 at most, only for `state` and what counts as slow (`waitedIn`); no decision reads them. `first` is read only by `inOrder` in `line/domain/order.ts`, which puts the jobs of that project behind those that have waited too long. It keeps the area of the project as it was known when the word was said, because its last job may be forgotten before the word ends. `avoids` gives `closed` one more reason, `kept-off`, before it looks whether the computer is there at all: its coming back would not help that job. `leavesNone` in `step.ts` answers whether a new word would leave a job without any computer, and only when such a word is said. An earlier version passes over all of these fields.

### A job with which the line cannot reckon

`step` is pure: whatever it throws, the state before it is whole, and nothing was told. So `hold` may catch every fault of it, and only there is it caught. `reckoned` in `line/domain/spare.ts` runs the move, and a move that does not throw takes the way it always took: one `try` more, and one look, kept for the same list of jobs (`onceFor`), whether any is set aside.

**When it throws:**

1. What was said is taken by itself (`moved`). When that is what throws, `plainly` takes the same in its plainest form, without looking at any other job: a job that is handed in, withdrawn or over, a run that is there, has begun or is gone, a word of a computer, code that is here or refused, a computer that leaves, the silence of the queue (`fallen`) and its answer (`toldPlainly`). Wherever a word is about several jobs, `searched` finds those with which it throws, and it counts in full for all others. Of `meanwhile` each job is taken by itself, and the run of one that throws is still taken (`ranMeanwhile`), or somebody else would begin it once more. Only when that throws too is the job left out. Each such job is named with its number as `passed-over`. Of any other kind the move is refused with `not-reckoned`, and nothing has changed: a word of a person is typed again, and the output of a share is gathered again with the next look at the time.
2. What follows (`follows`) is tried with no job at all. When that throws too, no job is the cause. The state then is what was said and what time alone changes (`passed`, with all that wait left out), so a run on a silent computer still counts as lost, and nobody gets a place. Each computer hears of its waiting jobs that they wait (`standingStill`), or it would hand them in again at each look. The next move tries again.
3. Otherwise the jobs are put into a row: those that are over, those that wait or have shares that wait, those of both that were set aside before (`asides`), those that run, the oldest first. Whoever waits for the run of another job stands right behind that one, because leaving out a job leaves those out too, and it would pay for them. Halving finds the shortest beginning of the row that throws, and its last job is the one. So a run is taken before a job that only waits beside it: a run that is set aside loses nothing. It is set aside, and the rest is tried again. Eight are found in one move at most. When it still throws then, this move gives no place, and the next one goes on from there. When the one that was found waits, two questions come first. Does it go well beside the others without some that are over (`ended`)? Then those are set aside in its place, eight at most. Do two or more that wait pay, and does it go well with them and without one other (`other`)? Halving finds that one, it is set aside, and those that paid are free (`freed`). After the third that waits, each of the others that wait is tried with no other job beside it, not even one that runs, until one goes well. When none does, no job is the cause, as in step 2, and nobody stays set aside for it.

**A job set aside** has `aside` in its row of the state: since when, where the fault was, `again`, the time of the line from which it is tried again, and `tried`, the version of the program and the computers that are not rented, each with what it lastingly is and the programs that it has. Another `tried` at a later move takes the mark away. So does `again`, for one job in each move, so that many of them do not hold up a move. `asides` beside it counts how often that went wrong: 10 minutes, 20, then each hour. `spared` gives the line without it, without its shares and without those that wait with it, and that is what `follows` reads. Its runs stand there as runs of somebody else, so their cores stay taken, each for as long as its own limits say (`lasts`), which renting reads too. **A line from which jobs were left out knows it:** only `without` in `line/domain/among.ts` makes one, and it notes their marks and runs in `left_out`. Such a line cannot say whose a run is, so `isOfLeftOut` is asked wherever it would take one for a stranger's: `sayings` tells nobody to end it, a queue that listens after a start counts it as known, and `atRented` still sees that a run began on a rented computer. `rejoined` takes the note away, and it is never kept. `withoutLost` judges them by the same rule as `passed` (`lostOn`). Afterwards `rejoined` puts the jobs back at their places. One that waits for the run of a job that has ended meanwhile without one waits for a place of its own again. What is told of it is made by `asideSayings`, from its own row alone. In a line whose queue answers, the marks count for nothing: `told` and `begins` take them off, and `asideSayings` hands the job in and passes on what the queue says. An earlier version passes over `aside`.

**Whoever only looks at the line** goes through `looks` of `Holding`: the answer to a computer, what renting reads (`toRent`, `atRented`), and the status. It runs the look the same way, and a job that makes it throw is set aside with the next move, or for the status only left out of it, and tried again after a minute. Whoever asks for something that does not hold, as `--try` does with other limits, looks with `supposes`, and then nobody is set aside.

**Where the fault was** is read from its stack by `placeOf`: the first place below `src/`, without the path before it. Its message is never kept or said, because it can hold a name.

**What is not caught** ends the program as before (design 17): `keeper` and the rows that go to it, the first move, and all that the programs around the line do. Renting has its own border (part 11), behind which a fault rents nothing. The limits of money are not read by any of this: `holdRent` alone keeps them.

### Two jobs never run where only one may

1. **One holder.** The lock is a file of its own beside the state, `line.lock`. The kernel gives it to one program and frees it when that program is gone. **Nobody ever reads that file:** a program that opens a locked file a second time loses the lock and gets no error.
2. **Each holder has a number.** It writes it into the state when it starts, and each move checks it. A holder that finds another number ends.
3. **First kept, then told.** A place is given in a move that is on the disk before anybody hears of it.
4. **A place comes back when the programs are gone,** and the containers. The receiver asks the system for that and does not take the worker's word.
5. **After a restart the receiver first asks** which workers still run. It gives no place before it knows.
6. **The simulator counts** the invented programs that really run after every move, and not what the state says.

The contract of `keeper` tries the first two on real files. For the others worlds kill the receiver between any two moves.

### A receiver that does not answer

A receiver confirms at once that it has heard a command. When that does not come for 30 seconds, the command ends the receiver that it had asked, and starts a new one. It has read process number and time of start beside the door before it asked, so a newer one that another command has started stays. Jobs live on, because their workers do.

On a laptop alone a command can also come while the receiver is ending. The receiver closes its door first and then lets go of the lock. A command that finds the door closed starts a new one, which waits for the lock.

### Computers that share one processor

A Mac and the virtual machines on it have one processor. What each computer says of itself (part 10) names the group, how many cores all its jobs get together, and the one member that works while the queue is silent. Where two members name different numbers, the smaller one holds. Memory, disk and battery are the same for all of them too, so a shortage that one reports counts for each, unless that one is away.

- **The queue is silent:** the named member goes on with its own line, and the others wait. It leaves free what others of the group ran when the silence began, until the limits of those jobs have passed.
- **The queue is back:** the end of a job that a computer ran alone stays in its line until the queue has heard it, 90 days at most. So the queue gives no such job out again.
- **A member is away** (`isAway`) when it is silent and does nothing any more. The member around it sees that: the one that says `inside_memory_mb` and has more memory than each of the others. It has to have spoken for three minutes without a silence since the silent one was last heard (`steady_since`; longer when `outsideMinutes` is), and in all of them it saw less than half a core at work inside beside what the others of the group say that they use (`inside_worked`). Then the silent one holds nothing: no cores, no memory, no quiet, no graphics card and no turn. A single look is not enough, because a job can rest, and after a silence of all the first one to speak is only sooner.
- **Any other silent member** keeps the places of its runs until their limits have passed, counted from its last word, also when a new holder has never heard it (`stillOn`). What it uses after that is work beside the queue.
- **Only the named member is silent, and not away** (`mayGoOnAlone`): it may be working on its own, so the queue gives nothing to the group. Where the member around it sees something work inside, that ends with the limits of its runs, and not before the minutes that a job may take without a limit of its own. Where nobody sees that, it ends when the silent one answers or somebody takes it out.

### Which run counts

The mark of a job is made where the command was typed, and that computer keeps the job until it has the result. A computer that is cut off can go on with a job that already runs again elsewhere. That does no harm, because for each mark only one run counts.

When the queue gives a job to another computer, the new run counts. **After half a minute without an answer from the queue,** counted only while it is awake, a receiver goes on with its own line, for new commands and for those that wait. When the queue answers again, the receiver first tells the marks of its jobs, and what the computer of the command has started or ended meanwhile counts. Any other run is ended, and its late report is dropped.

**A run whose worker is gone** ends without a result as soon as the system shows none of its programs, before `begin` or after it. The passage never gives one run out twice. The line puts the job back in its place, and it starts from the beginning as a new run, with a new name, on the same picture of the code. A loss counts when the computer says that it had the run and that nothing of it is left. A new receiver says so after a crash or a restart. Silence alone, as of a laptop that sleeps, only puts other computers first. A computer that has lost it twice does not get it again, and when no other can run it, the job ends with 76. **What runs in the person's own folder is not started again once it has begun,** because there it may have changed something. It ends with 76, and the line says so.

### Whether somebody is there

**A receiver says only whether nobody has been at its computer for long enough** (`untouched_minutes`): the minutes that count there once they have passed, 0 until then, and `null` when it cannot tell. How long it really is never leaves the computer. The queue says the minutes in its answer to each look (`nobody_after`, from `person` in `computers.json`, and 0 for a computer at which nobody sits, which then always says 0). Without that word they are ten. What each source says is judged in `shared/domain/presence.ts`: a locked screen, and a system on which nobody can sit, count as a day; a program that keeps the screen on, as for a film, counts as somebody.

- **Caretaker goes first,** when it answers on this computer. The receiver asks it every ten seconds at most, at the port in its own settings, over `askedHere` in `src/careful/wires.ts`, which goes to this computer alone and says nothing about whoever asks. A word that is older than a minute is none. On a Linux Caretaker says nothing of a person, and then the system does.
- **A Mac** says since when nothing was touched, whether the screen is locked and whether a program keeps it on. The helper of the port `shared/machine` reads that from the registers of IOKit that every program may read, so the system never asks the person for a permission. While somebody else's session is on the screen it cannot tell.
- **A Linux** keeps a file for each session. Only one with a screen of its own, or at the keys of the computer, is somebody; whoever comes over SSH sits elsewhere. Where there is none, nobody can be there, and no program is started. For each other one `loginctl` says since when it rests.

**Whatever nobody can tell counts as somebody** (`personAt` in `line/domain/room.ts`): an older receiver, a silent one, an old answer. So a fault makes jobs leave more free than they had to, and never less. Of several computers with one processor the one that the group names as `alone` speaks for all, because nobody sits at a system inside it. `person` in `computers.json` says after how many minutes nobody is there, or `"never"` for a computer at which nobody sits.

**The mode of a processor** (`modeOn`) is what a person has said with `lease full` or `lease shared`, for as long as that holds, and else what is seen: `full` when nobody is there, `shared` otherwise. It ends and slows no job that runs.

**How T3 answers** comes from Caretaker too, for its own computer and the systems inside it (`t3`). It is late when an answer did not come at all, or when two in a row took two seconds or more. One that is gone or that refuses is not late. Without Caretaker nobody asks T3.

**While it is late, no new job begins on that processor** (`isT3Late` in `line/domain/bars.ts`), where `room` is `by-use`. It holds jobs for the graphics card too, since the first late word (`t3_late` of a computer) and for 30 minutes at most, and not again before a good answer has come. A job that has waited for an hour passes it over. The reason is `busy-beside` with `late`: which computer's T3 that is, and until when at the latest. An older version passes `late` over and says that too few cores are free. The name of a system that is no computer of the queue is never told. No job that runs is ended or slowed.

None of this is kept on the disk: each receiver says it anew. An older queue passes over both fields. The record keeps the mode of a minute only when somebody has said it, or when a job waits for cores of that processor (`modeToKeep` in `line/domain/shortage.ts`), for only then does a later look at the rule need it. In each minute it would tell when a person sat there.

### How many cores, and how much memory

Two numbers of cores, and neither is made from the other:

- **How many the line sets aside** for a job is measured: the most that the last three runs of the command used, two for an unknown one. A run that is held to its cores cannot show that it wants more. So when the last one used up what it had, the next one gets twice as many. When that one uses no more than before, the number goes back. More is only a guess, so the job waits for no more cores than it had, and gets what is free up to the double. Of a job that stays at home the queue knows no name. There the computer where it was typed remembers the runs, works the number out by the same rule, and hands it in with memory and time, both in steps.
- **A command whose words have not run yet** counts with what its entry in `lease.json` has shown, when that ends with `*`. Each run is kept twice, under its words and under the text of the entry (`entry` of the job), in rows of one form (`Known`) with one age limit, so an older version reads both. Of an entry ten runs count and not three, because different commands stand behind it. The line takes the number that eight of ten runs fit into: the most would be that of one large command for ten runs, and the middle would leave half of them short. For the time it takes the middle. The last run alone doubles nothing here. A run that used up its cores counts as twice what it had, until three of the ten had more than it, and the number follows only when more than two of ten say so. The text of an entry goes where the words of the command go and no further: a job that stays at home has none for the queue, and an entry that names a file by a place which the words do not show stays out. An older version on either side does not say or pass over the field, and then only the words count. All of it is a guess about this command: it may choose a computer and set cores and memory aside, but it never keeps a job from starting for good, never gives a reason that counts as `never`, and never ends the weighing. A job that stays at home says so with `guess` beside its numbers.
- **How many processes a job is told to start** (`LEASE_CORES`) is what it gets, as long as the command has no measure or still grows. Once it is measured, that is a fixed number of the computer, from `computers.json`, but at most twice the cores that are set aside. More processes on so few cores would stretch single tests until a time limit cuts them. A job that gets fewer cores than it usually uses is told those.

If the second always came from the first, a test runner that obeys it would get less each time, and one that waits a lot would end with one process and never come back up. Where `computers.json` names a number for a command, both are that number.

**Memory** is set aside from the start of a job: the most that its last ten runs held, or what it holds now when that is more. `Known` keeps those ten in `by_cores`, each with its cores and its computer, beside the three of `memory_mb`. The larger of both counts, because ten runs on few cores would hide what the command holds on all of them, and a row that an older version wrote has only the three. An older version passes that field over, so the way back works. A run on fewer cores than the command takes is kept there too, although nobody learns its time and cores. Of a command that never ran on all of its cores the row holds nothing but that (`NEVER_WHOLE`), and its entry goes on suggesting the rest. A run that was cut off (`cutOff` in `line/domain/life.ts`) is kept only when it held more than all others and the command is known, and never when somebody withdrew it. For words that have not run it is what eight of the last ten runs under their entry fit into, and with neither 2 GB (`GUESS_MB`). Both hold a job back only beside others and before `agedMinutes`. They hold back no job with `--now`, and no computer is kept for them.

**On a rented computer** the number goes by cores (`runsThere`, `mostWith`): the most of the runs on no more cores than the job gets there, or else a share of those on more, and never less than the least of them. Only the last three runs, on all of their cores, may close a computer of a person for good (`memory`), or one large run would do that for a long time. A command that ran out of memory on a rented computer goes to none for 14 days, until `tooLargeThere` finds a later run there on no more cores that came to its end with another exit than 137.

**What is free for one more job** (`memoryLeft` in `line/domain/view.ts`) is the lower of the last two words of the computer (`free_before`), less what its runs have still to take, less a tenth of the memory. In a group the same is asked of the machine itself and, for all of them, of the one that the group names as `alone`, and the smaller answer counts. It is asked by its name, because a machine inside may say as much memory. When it does not speak, the sum of the group counts (`memoryBeside`). The two speak at different moments. So what a run inside took after the last look of the computer around it still counts as to come (`seenBy`, `there_before`), or a job would start into memory that is already going. One that does not say what is free is reckoned from all that it has, less the average of everything else.

**After `agedMinutes`, and at once in a group where no job runs, a job may begin by either of two counts** (`countsFor`). `now` is the one above. `late` is the rule from before 0.12.0: the last three runs, the last word alone, the average beside it, and a spare of 1 GB. Without it a job whose command once held a lot would wait for hours on a computer that is always rather full.

**The ceiling of a full processor** is all its cores without `leaveCores`, for each computer of it and for all of them together, and never less than the settings give. A computer that gives no cores keeps running one job at a time. `wholeOf` says the ceiling for the status in both modes, with the same settings that decide.

**What a run may take of which nobody knows it** is a guess, and stands apart from all that: `guessesFor` gives it for the runs that have just begun, by what their entry suggests or by 2 GB, until `hasShown` says that the run was measured for a minute. That is the moment at which its cores are weighed too. `memoryLeft` takes it off only for whoever asks with it, and only `lacksBesideGuesses` does, as the last question of `lacksRoom`. So it never hides another reason, and what keeps a computer or rents one reckons without it. `waitsForGuess` says that nothing else is in the way: then no computer is rented for the job, and it goes to no rented one if it could start at home. A run on a silent computer has no guess. One that is on its way to its beginning for longer than a minute has none either until it begins. Runs that begin after a job has waited for a minute do not count against it, unless both are unknown and that run's job is the older one. So nobody waits for ever behind new ones.

**A job for the graphics card** has a rule of its own, `cardFor` in `line/domain/view.ts`: what it takes (its own words, what its computer has said, else a guess) and what has to stay free beside it, a tenth of the memory as for all. What an entry suggests is a guess too: here the middle of its runs and not what eight of ten fit into, because one high run of a few would keep all new commands waiting, and none of them could lower it. Each guess is cut to a quarter of the memory, so that the job can start and be measured. A measured number is never cut to what the computer has, because then a job that filled it once would seem to fit. The tenth is taken off in `memoryLeft`, and only `late` has a spare of its own for the card, which `memoryAwaited` adds. It holds with `--now`, on an empty computer and after `agedMinutes`, where the other guesses end. While it runs, `memoryOf` sets its own number aside, as for any run. A guess stands in `guessesFor`, for five minutes instead of one, because a model is loaded in parts. So whoever waits only for that rents nothing and keeps no place. Such a run counts from its place on, also for a job with `--now`, and only a job that had waited for `agedMinutes` when the run began passes it over. For an aged job that waits for the card a computer is kept also for its own guess, or smaller jobs would go before it for ever.

**The end of a run is told before what is free since then.** Until the computer has spoken again (`isStale`), it stays kept for the job that waits for that memory, or a small one would take the place each time. What the jobs of a whole group hold counts there, also those in a machine inside that computer.

The reason stays `short-memory`, with `card` beside it: what stays free, all memory of the computer when the job can never fit there (`has_mb`, else `null`), and whether it is a guess. An older version passes over `card` and says the older sentence: what is free and what is needed, or, when only the room beside it is missing, that there is too little free memory. `not-now` carries such reasons too, and those of the brake for memory.

**A run that was withdrawn or ended for its time teaches its entry nothing about memory.** One high number under an entry would keep commands that never ran waiting for 14 days, and none of them could lower it. Of its own words one that was ended for its time counts when it held more than all others, because the whole run would have held no less. One that somebody withdrew does not: it may have gone wrong, and that is why. A run that ended red within a minute teaches nothing for the graphics card, because it may not have loaded anything. A receiver that is replaced while a run goes on takes over what the run held at most (`there.memory_mb`), so the run neither counts as empty nor ends without a number.

**What a computer has for jobs** is the smaller of two numbers: the cores that it gives to jobs, and all its cores less what everything outside the jobs uses there. The receiver says what that was since its last word, and the line makes an average of some minutes from it. What counts is that average, or the most of the last two minutes where that is less (`lately` of a computer, `usedBeside` in `line/domain/view.ts`). The average itself goes on untouched: so the cores come free two minutes after such work has ended, and when it comes back after a pause it counts at once as if there had been none. The words of the two minutes are compared before any average, in a group less what its other members said that they use. So what a machine used before it was first heard does not stay with the computer around it. A job that begins in a machine is seen from around it some seconds before the machine tells of it, so each word is judged once more when another member of the group speaks (`settled` in `line/domain/step.ts`), and the lower number stays. All members of a group have the `outsideMinutes` of the one that it names as `alone`, because averages of different length would count the same jobs twice (`minutesOf`). How long a silent member has to be quiet before it is away goes by the same number. The memory has the plain average, because what is free counts beside it at once. Where anything is used, a little more stays free. The average and the spare core are `outsideMinutes` and `leaveCores` in `computers.json`. The spare of the memory is a tenth and stands in the code. Nothing that runs is ended when the room shrinks.

**Room by what is really used** is the other rule for cores, and `room` in `computers.json` says for each processor which of the two decides: `by-limits`, the one above, or `by-use`. `withRooms` in `line/domain/room.ts` puts the room of each computer with the second one into the settings of a look (`rooms`), and what follows holds only for those. A rented computer keeps its limits, and so does a computer without a queue, because only a queue has a tuning.

- **What is free** is all cores of the processor, less one for every ten and at least one, but never the only one, less other work, less what each job counts with, in whole cores. A virtual machine also has no more than its own.
- **All jobs together** count for no more than the share of the mode, `gives`: 70 % while somebody is there, all while nobody is. A job that only this keeps waiting has the reason `cores` with a `ceiling`, by the group or by the computer, so an older version reads it.
- **A job counts** (`countOf`) with the most of three: what it uses now, what its command usually uses, and half a core. Of a job that stays at home the second is what its own computer has measured (`measured`), when that is no guess. In its first minute, and for good when it began on fewer cores than it takes, what it was given stands for the second. A command that nobody has measured gets two cores, or what its entry suggests, and after that minute counts with what it uses. So a row of quiet ones that all begin to work later can want more than there is. To count each of them with a whole core made the jobs of four recorded days wait up to 15 hours longer in all, 173 for 158.
- **What it usually uses** is the middle of its last ten runs, `uses` in `Known`. A run that used up what it was given, while others had more, is left out there, or a command that once got fewer would be given fewer for good. An older version passes the field over and forgets it. Then the three of `cores` stand for it.
- **Now** is the last minute (`minute` of a computer): for a run what it has used between two of its words, for other work the average over one minute, or the most of the last two minutes where that is less. It is never kept on the disk. A computer that does not say what other work uses is taken to do what it did before, and no less than a quarter of its cores.
- **When the system does not answer the receiver,** that says its last numbers once more, with the mark `blind` in `facts` and in each run of `there`. A single run that the system does not show has the mark alone. An earlier queue passes over the mark and goes on with the last numbers, so to nobody does such a computer look idle, also not to a queue that has just begun. Where what is used decides, other work then counts with its last number and at least a quarter, a run with the larger of what it was given and its last known use (`last` in `minute`), and the minute line says `null`. By the limits of the settings the last numbers go on as they did before. The mark is not kept on the disk.
- **One job may always begin** on a processor where none runs, on whatever is left there, when that is a whole core. On a computer with a single core half of it is enough, because other work always uses a little.
- **The graphics card counts for itself.** A job for it is given no cores, whatever the computer says of its own, and what it uses comes off. It begins also where `computers.json` gives no cores (`cores` 0), on a copy too.
- **What a project asks for** in its `lease.json` (`cores`, in `limits` of the job) goes before what was measured. It takes the place of `setAside`, and an older queue passes it over.
- **Without effect there** are `cores` above 0, `jobs`, the cores of the group, `leaveCores`, `outsideMinutes`, `guessCores`, `briefSeconds`, `briefCores` and `setAside`. Memory, disk, `copies`, `of_others` and what closes a computer hold as before.
- **While the limits still decide, the other rule is on trial** (`line/domain/shadow.ts`). After each move of the queue it is worked out where each job would have begun by use, and the first answer stays with the job as `by_use`: when, on which computer, on how many cores. All `null` means that the limits began it sooner. Jobs that wait are looked at every 30 seconds at most, because that is a second whole look at the line. It is one step ahead and no more: what runs is what the limits have begun. No place is given by it, nobody is told of it, and it stands in the record as `by_use`. When `by-use` decides everywhere, nothing is worked out. This file goes with the limits.

**The limit for one project** (`copies`, reason `enough-copies`) is judged when a job asks to start (`holdsCopies` in `line/domain/bars.ts`). Beyond it only a job begins whose own earlier runs show that it is over within ten minutes there, because a project that comes later waits for it, and only on cores that were free during all of the last two minutes (`freeThroughout`). The limit also holds while the disk has too little room: `guestDiskGb` has to stay free beside 5 GB for the new copy and for each one in the group whose run began less than five minutes ago, because no copy says how large it gets. And it holds while a job of another project waits that could begin there if every run in the group were over. That other one does not count when it wants quiet, when it is a landing that waits for the first one of its project, or when its own project has reached the limit there too, or both would keep cores empty for each other. The last place that the limit leaves for a job with the next turn is kept for it in any case.

**Code that does not arrive** ends a run with `no-code`, and two of these bar the computer for the job, as `no-room` does (`LOST` in `line/domain/bars.ts`). `at_queue` beside it, `full` or `gone`, says that the queue could not give the code. Only the queue sets it, because a receiver of an older version cannot say it. What it could not give it keeps in memory alone, so after a new start each `no-code` of a run from before counts as `gone`. Such an end bars nobody: `restsFor` holds the job back, for 5 seconds first and twice as long each time. `full` leaves `code_here` as it is. After `gone` whoever typed the job brings the code again, and the pauses begin with the second one in a row. `inVain` in `life.ts` names the reason at the end when all runs had the same one.

**A job in shares** (`line/domain/shares.ts`, design 9) is cut by the queue alone, in `give`, when its first place is free. The job itself then has `split` and never a `run`. Each share is a job of its own behind it in the line, with `share` (`of`, `k`, `n`), the number of the whole and a mark that nobody typed. So every rule about places holds for a share without knowing of it, and a computer of any version runs one. `numberFor` tries how many shares would get a place now (`free`), and how many if every run in the line were over (`empty`). Of work that no run has shown `howMany` takes as many shares as are `free`. `workOf` reads the seconds of green runs, and those of red ones (`red_seconds`) where no run was green. Of measured work no number above `empty` counts, and none with which the whole would take more than `atMost` of its time in one piece if only one place took what waits. Among the others `howMany` takes the number that is over first by the places that are free or known to come free, and then goes up to the largest one that ends at `atMost` of that. All this is worked out only in the move that cuts the job. `heirs` names the jobs whose last running share has come to its end while others wait. `give` serves these before all others, on the computer where that share ran. The line keeps nothing for it: the runs of the shares say it. `isBesideOthers` says whether another share of the job has a place. While one has, no computer is kept for a share, and a share under five minutes rents none (`isLeftToOthers` in `rents.ts`). `leastOfShare` in `view.ts` reckons a share with what one of the same job holds. What is over but not yet put together has `over` in its share and is missing in `split.got`. The job ends with `gathered`, when all are in `got`. When a share is missing in the state, `wholeOver` says `torn` and the job begins anew. So it does when its code was refused and a share still waits for a place (`gathered`), because nobody gets that code any more: the whole then runs where it was typed. A job whose code was refused before it was cut is never cut. A job with a share that did not run carries `gathered`, the run under which the output and files of the others lie. An older queue passes `split` and `share` over. It ends the shares, because the computer that typed the job does not name them as open, and runs the whole.

**The output of shares stands together in the queue** under a run of its own (`split.run`), which no computer has. `gathers` in `apps/queue.ts` adds what a share has printed when that is over, under a line of `noted.ts` (`share`). Its files stay where they are, and only a row for each goes to the run of the whole. When a share has left its own behind, `behind` says so beside the number of the others. While the disk is almost full nothing is added, and the queue clears up as for any output. How far that is certain is kept in the same move that puts the share into `got`. After a crash in between, the queue cuts off what stands behind it and adds it again. The receiver that typed the job pulls this run as any other, also when shares ran on that very computer.

**When a part of one work begins or ends, the next turn of this work counts from then** (`hadTurn` sets `turn`). The place that the shares of one job keep (`heirs`) goes before all turns. `areParts` takes for parts the shares of one job, or jobs of one project on one tree whose commands are equal but for the `k` of exactly one `k/n`, which stands alone or behind a `=`. Only `order.ts` reads `turn`. Among those that have waited too long, a part comes behind every job that waits since before its turn, also one of its own project (`inTurns`). Among landings none comes sooner than one of its project that stands before it, or a second landing would come between the parts of the first (`landingsInTurns`). `turnOf` puts no part further back than `agedMinutes` behind its own `since`. Without that limit several works in parts on one computer took turns until the oldest ended almost as late as the newest: on random days with more work than cores the longest waiting of a part was up to 58 % longer, and with it 15 %. What a job has waited still counts from `since`: when it is too long, when a computer is kept for it, and when one is rented. Without that, the age of ten jobs that were handed in together puts all ten before the next project, because whoever has waited for half an hour goes by age alone. The same for every project, without regard to parts, was tried on random days: it changed 5 to 22 of 100 places on full days and made the longest waiting up to twice as long.

**In a group the same holds once more for all of them.** Each member tells only of itself, the line adds that up, and the spare is taken off once. All cores of the group are the most that one member reports, because a virtual machine may see only a part of them. A job needs room in both, on its computer and in the group.

**When too few cores are left,** the reason is `busy-beside`, with what is free, what the job needs, what work outside the queue uses, and all cores. A job may start with half of the cores that it usually uses. Beside other jobs it does so when it would be over sooner than on all of them (`isSoonerOn` in `line/domain/view.ts`): its usual time, stretched by the cores that it lacks, against the time until enough runs there have ended, and its usual time after that. A run that is late counts for as long again as it is late, at least ten seconds and at most `fillSeconds`. The cores are those that work outside the jobs left free during all of the last two minutes (`freeThroughout`: the highest word of that time in place of the average), or such jobs would take the cores of a person in each pause. That reckons with no job that takes those cores first, so it waits rather too long than too short. When nobody ever measured one of these times it does so after five minutes. It does not begin so where another computer that takes it has more of its cores now, or is known to have them so soon that it ends there first (`waitsForMore` in `line/domain/bars.ts`); the reason is then `cores`, with all that it takes. What only its entry suggests is no measure: such a command waits for all of its cores, so that its first run teaches. After `agedMinutes` the line keeps the computer for it, unless other work would leave it too few cores there even without any job, and it starts there alone with whatever is free, and on one core when none is. With fewer cores its limits grow by the same factor, and what such a run used is not remembered. The command hears both numbers of cores and both limits.

**Without the free memory that it needs no job starts,** however long it waits and also when it would be alone there. The reason is `short-memory`, with what is free and what the job needs. The line keeps a computer for a job that waits for memory only while other jobs hold it. What work outside the queue holds may not come free all day, so then others that need less go first. For a job that wants quiet (`--alone`) a computer is kept only when nothing would be in its way there once all jobs of the group are over, and until then every job may begin that is over sooner (design 9).

**For a program that the person has named** (`own_programs`, design 3) the receiver says in `kept_memory` what it will still take, `will_mb`, and what it holds, `held_mb`. The line takes `will_mb` off what is free, for the whole group. What the program holds is work outside the queue like any other, so nothing counts twice. Where nothing is left beside it, no job begins, also none without a number. The reason `short-memory` carries both together in `kept_mb` when the job would have room without them. The name of the program and the words in `with` stay on its computer: only the answer to a `lease status` that is typed there has them, as the setting says them. An older queue passes over `kept_memory`, and a receiver that does not send it keeps nothing.

**Which programs run** the receiver takes from the list of the guard (part 13), and only when `own_programs` names any. It uses the guard's last look when that is less than a second old. The file that a program runs is asked once for each program, and the memory only of those that are named and of their children. The words in `with` are compared with the arguments in that same list, so nothing more is asked, and what a program was started with is neither written down nor told. On a Mac the memory is the footprint that the system counts for a program (`ri_phys_footprint`), never the resident size. When the system does not say it for a program, that program counts as ended, and a child of it as holding nothing. When the system does not answer, what it said last still holds.

**The computer that is last** (`last`, design 9) leaves a job from elsewhere to another one also while that one is closed only by what passes by itself. The line asks the same question about that computer once more, as if its disk, battery, heat, first minutes back and pause with an end were no hindrance. What else closes it still counts, so nothing waits for a computer that is silent or could never run the job. Only the last one asks this, and never about another last one or a rented one, so no two wait for each other.

**The brake for the load only writes down** (design 14). The receiver says the load of its computer in `load`, the system's average of one minute: `/proc/loadavg` on Linux, `getloadavg` on a Mac. It is `null` where the system does not say it, and on a Linux that may use only some of its processors, because the load counts the programs on all of them. An older queue passes over the field, and an older receiver does not send it, which is unknown and holds nothing. `line/domain/brake.ts` judges each group by the member that it names as `alone`, and rented computers not at all. Only a new word of that member moves it on, so one high number does not last by itself. A receiver speaks every 20 seconds or so, and so the brake would hold at the first word after the 30 seconds. Its state is `brakes` in the line. It is not kept on the disk, because the load is said again at once after a restart. A line that follows a queue judges nothing.

**The brake for memory** (design 14) is judged the same way, in `line/domain/shortage.ts`, from `memory_free_mb` of the same member. Its state is `shortages` in the line, one for each group whose free memory is known, also while it holds nothing, because it keeps the least of the hour as well. That it let go after its longest time (`spent`) outlasts a silence, and only enough free memory for a minute without a gap ends it. What jobs hold is the sum of what each run holds now, and the rest of what is in use counts as others'. In the status both brakes carry the name of that member (`of`), and `statusFor` leaves them out for whoever may not see it.

Its three lines are shares of the memory of that member (`PART`): a tenth, a sixth and a fifth. Nothing in `computers.json` changes them.

**While it holds,** `isBraked` in `line/domain/bars.ts` reads `shortages`, as the last question of `lacksRoom` but one. So a job that also lacks cores hears of those first. One that lacks the memory too hears of the brake, but only whoever lacks nothing else (`waitsShortly`) is a job for which nobody rents. Nobody is let past it. The way out is `HOLDS_MINUTES`, so nothing here needs `agedMinutes`. No computer is kept for a job that waits for it. The reason is `short-memory` with `brake`, since when it holds and for how many minutes at most, which an older version passes over: it says that there is too little free memory. An older `lease status` calls the brake on trial, whatever `trial` says. That it holds, since when, and that it has let go lie in the row of the line (`lacks_memory`), so a new start of the queue does not hold a full computer for another half an hour. Until a computer was heard again nothing of that changes. The rest of `shortages` begins anew with its next word. An older version passes over the field.

Its lines are constants there, and nothing in `computers.json` changes them. In `lease status --json` the field `brake` stays for programs, with `trial`, and no line for people says it.

**Nothing that gives a place reads `brakes`,** only `shortages`. Both are judged in `step` before anything is given.

**When the system itself says that memory is short,** nothing begins beside other jobs for as long as it says so. On an empty group a job may begin, so a computer that is always a little short still works. When the system says that memory is spent (`memory_spent`), nothing begins at all. Once it says so no more, jobs begin beside each other at once. A Mac with much of its memory in use is short for some seconds again and again, and a quiet after each of them would close it for good.

**What is in use of a whole processor** (`wholeOf`, design 15) is for people and pages, and no place is given by it. It takes the last word of each computer and not the average. The member that sees systems inside it (`inside_cores` is a number) and has more memory than each of the others measures the whole. What jobs use is `used_cores` less `outside_cores`, added up over the members, and never more than the whole. Work of a virtual machine stands in `outside_cores` of the computer around it, so its jobs count only on the machine. A member that is away counts with nothing. One that is silent and may still have jobs, or has jobs and does not measure them, makes all of it unknown. Under a Linux host nobody sees the systems inside, so there it stays unknown.

**The receiver measures.** It reads from the system what the job's group uses and what its containers use, which stand outside that group. Both count as the job's, and all the rest as work outside the queue. Files that the system only keeps at hand are free memory, and no job is said to hold them. On Linux it asks the group of the whole system and not `/proc`, which on a virtual machine can count the work of its neighbours. The worker only says the number of a container. The receiver alone says that a job hangs.

**On Linux the system holds a job to its cores.** The group of a run gets a quota (`CPUQuota`), and the door to Docker gives no container more than that. A job with two busy containers can still use more than it was given; the next run then has more set aside. macOS has no such quota.

---

## 6. A job on its computer

### How a worker is started

The receiver starts one worker for each run, in a group of processes of its own that the system keeps under the name of that run. On Linux it asks the person's own systemd (`systemd-run --user --scope`), and a group is a control group. On a Mac the person's launchd starts the worker, and a group is a coalition. The worker has one end of a new connection as its input, and the receiver keeps the other. So a worker lives on when its receiver goes, and nobody stands in its group beside the job.

**Jobs step back behind the person's programs.** On Linux the group above all runs weighs a tenth of a neighbour (`CPUWeight=10`). On a Mac the worker, which stays as quick as the receiver, starts each program of a job with `taskpolicy -c utility`. That is a ceiling: whatever the program starts later stands below it too, also in a session of its own, and also when it asks for a higher class. What a job hands to launchd stands outside. Measured on a Mac with 4 fast and 6 slow cores (macOS 27.2) with loops that only hash, one for each core on both sides:

| The job begins with | Priority in `ps` | What an ordinary program and the job get | One or two loops of priority 20 keep, of what they do alone | The job alone, all cores | The job alone, one core |
|---|---|---|---|---|---|
| nothing | 31 | not measured in this run; in another one a program beside ten loops got a third of what it does alone | 3 to 11 % | 100 % | 100 % |
| `nice -n 12`, `15`, `19` | 31 | half each | not measured; beside ten such loops 2 to 4 % of the whole | 89 to 100 % | 103 to 105 % |
| `taskpolicy -c utility` | 20 | 98 % and 2 % | 83 to 87 % for two, 46 and 100 % for one | 77 to 104 %, in one of four runs 46 to 82 % | 63 to 104 % |
| the same with `nice -n 15` or `19` | 20 | 98 % and 2 % (`15`) | 60 % for two, 32 and 66 % for one (`19`) | 46 to 80 % | 60 to 103 % |
| `taskpolicy -c background` | 4 | not measured | not measured | 16 % | 23 to 26 % |

So `nice` changes the number that the system shows and nothing else, because each thread there has a class, and the class decides. `utility` is the only one that gives way without stopping the job. It has two limits. It costs time under a load that lasts: nothing is lost in the first seconds, and in a run of 50 seconds it came down to 82 % on all cores and 63 % on one, although each loop had all of its processor time and the system told of no heat. That is more than the 10 % that were meant to be the most. So a job with `--alone` begins its command without it. And a program that stands in `utility` itself, as the one that carries virtual machines may, shares with the jobs and does not go before them.

**The volumes that jobs share** travel among the variables of a job, and a computer that gets such a job has to know them. So an older one never gets it.

**One job for either system** (`on` in `lease.json`) stays one job with one mark and one picture. What differs goes beside it, in a field `on` with one part for each system that may run it. `code` makes them, because only it has the file and the folder:

| Where | What `on` holds for a system |
|---|---|
| `Found`, from the command to its receiver | the programs, Docker, the mark of the copy and the `job` of the passage: command, preparation, `keep`, variables, `bring` |
| `Handed`, in a line | the programs and Docker, by which a computer is judged, and for Linux what holds of rented computers (`to_rented`) |
| `Work`, for the computer that runs it | the `job` and the mark of the copy |

- **One rule takes a way.** `asksOn` in `line/domain/ways.ts` gives for a job and a system what the job asks there: the same object without `on`, and a copy with the needs of that way and its name (`way`) otherwise. It makes that copy once for each job, because a `View` knows its answers by identity. Each function that is asked about a job on a computer asks it first. So no rule has a second form, and a job without `on` costs one look at a field that is not there. `way` is never sent or stored.
- **The name of a green result** (`exactly`) is a sum over the fields of `job` in their order. That order is the one of 0.18.0, and a test holds a fixed number against it.
- **What was learned** lies in the same rows (`Known`), with `system` in the rows of a job with `on`. On disk these rows are of a kind of their own, `known-on`, which an older queue does not know and passes over. `shownBy` looks first for the words on that system, and then, as a guess, for the entry on that system, for the words on the other one or from before there was an `on`, and for their entry. Where no computer is meant, for the order of the line and the usual time, the system counts whose row is the newest.
- **A program that a run found missing** is asked for again only of computers with that system.
- **The computer that runs it gets one way.** `work` of the queue, and the receiver for a job that was typed on its own computer, take that of the system and leave `on` out. So a worker never hears of two, and nothing of a first try can reach a second one on the other system. Each way has a copy of its own, whose mark is made of the system, the command, the preparation and `keep`.
- **The words behind the star** stay a list of arguments from the command line to `exec`. `code/domain/ways.ts` splits the command of a way at its blanks and at quotes alone, and refuses what a shell would read in any other way.
- **Nobody older gets such a job.** Two names of programs that nobody can have stand among what it needs, as for the volumes. The first stands in each way, and a computer that knows `on` says that it has it. The second stands where an older line looks, and nobody ever has it, so a queue that passes over `on` gives the job to nobody. A queue that knows `on` and gets that second name without it tells of a third one, because then the receiver of the typing computer is the older one. The command makes one sentence of each. Outside `on` the job says that no rented computer may take it, so an older queue rents none in vain. And among its variables there stands `LEASE_WAYS=gone`: a receiver that gets work with it, or work that still has `on`, does not begin it, because then a queue went back to an older version after it had given the run away.
- **Shares** are jobs of their own, so each takes its way as any job does. The result notes in `on` of `shares` which share ran on which system. By that `--red` narrows a share to its system: it has then only that part of `on`.

**Of an area whose card keeps its jobs on the computer where they are typed** the queue hears no name: not of the area, not of a program, and not the words of a pause typed there. How many jobs, their cores and when each was typed, began and ended is all that others see. A computer is asked for a program only when it may run the job that needs it. This computer makes a mark for each and keeps it, the queue only compares marks, and the person reads the names again. No answer shows a mark: the receiver puts the name in its place, an area that it cannot read is only counted, and any other field is `null`.

**It gets few variables:** `HOME`, `PATH`, `LANG` and the like, the name of the account, its shell, and where the person's systemd listens. Whatever else the receiver was started with may be a key. A job gets the same list, a `TMPDIR` of its own, `LEASE_CORES`, and what `lease.json` sets.

**A job uses the programs that the person has.** Its path is the person's.

**For `--here`, and for what a card names under `as_you`,** the command itself starts the worker, because only the command has the folder and the variables of the agent. Such a job works in that folder and gets all of these variables. On a Mac it stays in the session of whoever typed it, so it reaches the keychain too.

**That worker waits for the place of its job,** because the command can be cut before the place is free. The command starts it as soon as the receiver has the job. Its group bears the mark of the job, because the run has no name yet.

- **While it waits,** it listens at a door in `doors/` whose name follows from the mark. The variables stand in no file, and not in the words that started it. When the receiver goes, the worker waits for the next one.
- **When the place is free,** the receiver first sets the cores of the group, where the system can hold it to them, and then knocks. When it cannot set them, it does not knock. The worker asks for its job as any other does.
- **It is no child of the command.** The command starts a program that starts the worker and goes at once (`setsid` on Linux, and `macos-apart.ts` on a Mac, which needs only Node, because Apple's own tools may not be there). An agent that stops a command at a limit ends it with all its children, and a session or a group of its own does not save the worker from that.
- **When the system shows no program of it** and nobody has opened for 30 seconds, as after a restart of the computer, the run counts as lost (part 5). While the system shows one, or cannot say, the computer is only slow, and the receiver goes on knocking. On a Mac it finds a worker without a door by the last of its words.
- **When that worker has not opened after 5 minutes,** or after half the time of the job when that is less, the place is free. The run counts as lost, and the worker stays for the next one, which waits as long once more.
- **After the second loss** the computer where it was typed says what it knows, `no_worker` beside `lost-twice`: `gone`, or `silent` for a worker that was there and did not open.
- **When the job is withdrawn,** or a receiver that starts does not know it, the receiver ends that worker.

**Before it starts anything, a worker looks who is in its group.** The `sh` that was put in front of it to start it belongs there. With anybody else in it the group is not its own but that of the agent or the shell that started it, and to end that group would end the agent. Then the worker ends only what it has started itself (`ends-only-its-own`).

### How a job ends

A job is ended by ending its group, when that is the worker's own. Four things can stand outside it.

- **Containers,** because Docker starts them, and it is the person's Docker with the person's containers in it. The worker stands between the job and that Docker with a door of its own. It writes every request anew, gives all that the job makes three labels, the run, the copy and the folder of the runs, and removes at the end what surely is the job's. **In doubt it stays,** and a name alone proves nothing. For a job on a copy the door hangs beside that copy, `copies/<copy>.docker`, because a development container holds it from job to job. **It refuses only what reaches somebody else's containers,** and a container that asks for Docker's own socket gets the door in its place. A container with all rights of the computer is refused where Docker has them (`whole-computer`), because it could reach everything there. A whole Linux with systemd runs without them, with a private control group that it may write (`--security-opt writable-cgroups=true`). A job on a copy that does not name `docker` gets the door as well when its account reaches a Docker, because nobody can clear up what was made past it. For such a job the door is the one of the person's own folder, in the next sentence. **For a command in the person's own folder, and for a job that does not name `docker`, the door only notes what the command makes, and refuses and hides nothing:** at the end the containers go that it made, and no volume with a name. **A development container is only stopped.** It stays with the copy and goes with it.
- **Programs that the job started through the system's own services.** On a Mac the worker ends a service whose file the job has brought. It judges by the file and never by the name. On Linux such a service lives on, unless it carries the mark of the job: the folder in which a program works proves nothing, because an agent may be looking at the copy of its red test.
- **Programs that were let go at once, on a Mac without a group of the worker's own.** Whoever started them can be gone before any look. On Linux the mark of the job in their limits still shows them. A Mac has no such mark, and hides the variables of its own programs and of many others. So two signs together make such a program the job's: its own words name the temporary folder of the run, and it has a file there open for writing. The worker asks for the files only when the words name the folder, and only of a program that is younger than the worker, in its coalition, at no terminal, without a temporary folder in variables that it can read, and whose own starter has gone. The system goes on to give the number of that starter, or names itself in its place. **To look into a folder takes only reading,** so a command that names it is not enough, and the swap file of Vim does not count. **Somebody else's program can write there:** a test of the job can tell a browser of the person to save a file, so a file is not enough either. Words that nobody can read name nothing. A program that has only just begun has no file open yet, so the last look waits for one, for a second at most and once for each program that lacks nothing else.
- **What the same signs leave open on a Mac.** A program without a terminal that only stands in a folder of the job, and whose starter has gone, counts as the job's. At a terminal that folder proves nothing, so a program of the job at a pseudo-terminal whose starters went before any look lives on.
- **After a worker that was killed on a Mac** nobody ends such a program, because the receiver does not know the temporary folder. `shows` still sees it, by its files alone, for that ends nobody. The folder of the run then stays and holds up no other tidying. The receiver looks again each minute and takes the folder away once the program has gone. When the receiver has ended too, the next one does it at its start, or the next worker when it tidies.
- **What gets past all of them:** a service on Linux, a line in cron, or on a Mac a program that copies itself without end, or that lets go of the job at once and does not both name its temporary folder and write into it. It lives on, as it would after the same command in a terminal.

**A job shares the account with everything else that the person runs.** A `pkill` in a job reaches the other jobs and the person's own programs.

**`TMPDIR` is a folder of the job,** closed to other accounts, with a path short enough for sockets. It goes with the job. A container that ran as another user can have left files there that this account cannot delete. Only then Docker gives them back, as it does for a copy, and only when the folder itself is still this account's and no link. While Docker does not answer or refuses, what is left of the run stays for the next tidying.

### The passage

It is one connection between a receiver and a worker, with five calls and no sixth (`five-calls`): a Unix socket, never a port, because any program may knock at a port. The area `passage` holds both ends, and of a job it knows only which files `bring` means. `run` uses both, the worker's end in `work` and the receiver's in `watch`, to which the app hands what `line` and `code` answer. The worker reads and writes on its own input, whoever has started it. What it says to its error output goes to a log.

**A message looks the same in both directions:**

```
report 42 1290
{"what":"printed","from":"out","at":18233}(1290 bytes)
```

1. **One line** in ASCII, at most 32 bytes: the word, how many bytes the JSON has, how many bytes come after it. One space stands between them and a line feed at the end. The numbers are decimal, without a sign and without a zero in front.
2. **The JSON:** one object in UTF-8, at most 1 MB.
3. **The bytes.** Only `files`, the answer to `fetch`, and `report` with `printed` have any. Everywhere else the second number is 0.

**The worker calls, the receiver answers under the same word,** and only then comes the next call. Whoever reads judges the line before the rest. A word that is not one of the five letter by letter, a call out of its turn, one byte too many, a field that is missing or wrong: the reader closes the connection and says nothing. **A receiver that has closed for such a reason** takes the run up once more, as after an update, and answers `leave`. The run has ended without a result, and the job ends with 76: it does not start again, because another computer would hear the same. An unknown field is passed over. The line, `form` and `do` stay as they are in every number of the form.

| Call | The worker says | The receiver answers | At most |
|---|---|---|---|
| `ask`, first on each connection | `{"form":2}`; when it is at work already `{"form":2,"run":"m4k2x8s1"}` | the job, below; `{"form":2,"do":"pass-on","run":"m4k2x8s1"}`; `{"form":2,"do":"go-on","at":18233}`; `{"form":2,"do":"leave"}` | 1 MB |
| `fetch`, before `place` | `{"what":"code","has":["9a0c55e1"]}`, with up to 64 commits that lie here already (the receiver passes over any that it does not know); `{"what":"packages"}` | `{"do":"go-on"}` with a Git bundle of what is missing, or the folders as `tar.gz`; no bytes when nothing is missing; `{"do":"leave"}` | 2 GB |
| `place`, when the copy is ready or cannot be | `{"ready":true}`; `{"ready":false,"why":"did-not-prepare","exit":1}`; `{"ready":false,"why":"no-code"}`, or `no-docker`, `no-room`. `no-room` may carry `"taken":true`: another job has the copy, and there is no room for a second one. The end `no-room` in the line then carries `behind`, the runs it waits for | `{"do":"begin","processes":4}`; `{"do":"wait"}`: ask again in a second; `{"do":"leave"}` | 1 KB |
| `report`, at least every five seconds between other calls | `{"what":"printed","from":"out","at":18233}` with the output as bytes, because a piece can end in the middle of a letter; `{"what":"container","number":"<64 digits>"}`; `{"what":"over","by":"itself"}` as soon as the command has ended, or `"cut"` when the worker ended it; `{"what":"ended","exit":0,"files":2}`, or `"too-large"` or `"no-room"` for `files`; `{"what":"nothing"}` | `{"do":"go-on"}`; `{"do":"end"}` | 64 KB |
| `files`, after `ended`, until all have come | `{"name":"report/1.html","length":5120,"runs":false}` with the file, packed with gzip; with `"also":[["report/2.html",812,false,350]]` more files whose bytes come behind it, each packed by itself: name, `length`, `runs`, and how many of the bytes are its own | `{"do":"go-on"}` | 500 MB for a job, 2 GB unpacked |

`form` is the number of the passage, and both sides speak the lower one. `processes` becomes `LEASE_CORES`. `exit` is what a shell would say. `name` begins at the root of the copy, or with `$TMPDIR/` for what `bring` names so, and the receiver keeps the two apart. Among the files that came back, one from `TMPDIR` lies without that word, and below `TMPDIR/` only when the copy has a file of the same name. When that place is taken too, it stays behind and `lease` names it; `length` is that of the unpacked file, and `runs` says whether it can be run. "At most" counts JSON and bytes of one message. **What is too large for `ask` is refused by the command,** before anything runs: `passage` offers the check. Code that is too large hears `leave`. A run names 10,000 containers at most, and one more is wrong. After `leave` the worker ends, and what it has started with it. This is a job, with short commit numbers:

```json
{ "form": 2, "do": "run", "run": "m4k2x8s1", "copy": "c07be1d4",
  "code": { "store": "51be09aa", "work": "3f9c21d8", "head": "e41b7702", "brought": null, "branches": [{ "name": "main", "commit": "9a0c55e1" }] },
  "packages": null,
  "prepare": { "text": "npm ci", "again_for": ["package-lock.json"] }, "keep": ["node_modules"],
  "command": ["npm", "run", "e2e"], "folder": "", "variables": ["CI=1"],
  "docker": true, "bring": ["report/*"], "seconds": 1200, "leaves_nothing": false }
```

- **`copy`** names the copy that may be used again, and `store` the folder with the history of this repository.
- **`leaves_nothing`** is `true` for a client's code on a computer where it was not typed. Then the history, the packages and the copy lie in the folder of the run, which nobody else uses, and go with it. A development container goes too, and is not only stopped.
- **`measures`** is `true` for a job with `--alone`, and otherwise it is not there. On a Mac its command does not step back (above). A worker of before 0.7.8 passes over it.
- **`number`** is what a person calls the job, and `null` when that is no mere number. The copy notes it beside itself (`.job`) when a preparation or a command gets it, and the next lay gives it back with the folders of `keep` that it found. No name goes this way, only a count. **`clean`** is `true` for a job with `--clean`, and otherwise it is not there: those folders go before the lay, and the note of the preparation with them. Every version passes over what it does not know of these.
- **`work`** is the picture of the agent's folder, `head` its last commit. The worker goes by these numbers and never by a name in the bundle.
- **`brought`** is a commit with the files that the command took along. A word of the command that names one is `{ "brought": "0/probe.sh" }` in place of a text, with `"before": "--config="` when something stands in front of it in the same word.
- **`packages`** is the sum of the packages' own files, for a project without settings (below).
- **`bring`:** `*` stays inside one name and passes over a dot at its beginning, `**` goes through folders. **What names a folder brings all that is in it,** so `report/*` brings `report/deep/2.html` too. Both ends ask one function, `src/passage/domain/brings.ts`. A file that it does not name is dropped, and the run goes on.
- **`folder`** lies in the copy. A job that runs in the person's own folder has `null` for `copy` and `code`, and here the whole path. `prepare` is `null` when there is nothing to prepare. **`keep`** names the folders that stay in the copy from job to job, also without a preparation. After a command that was cut or a preparation that failed, a job with a preparation is prepared again, and one without starts without those folders.

**One job, in its order:**

1. The worker asks. For a job with Docker it starts a small container before anything else.
2. It fetches, lays the copy, opens the door to Docker where there is one, and prepares the copy. What the preparation printed is reported before `place`. A job that names Docker is prepared and says `place` only when its door has just carried a word to Docker and back. After about ten seconds without one it says `no-docker`.
3. After `begin` it starts the command. Output goes into a file first and is reported from there. `at` counts all bytes before this piece, whatever their `from`: `out`, `err`, `prepare`, `programs`, or `files` for those that `bring` names and that stay behind.

   **What the worker notes of the job** comes among `programs` as a line of its own (`shared/domain/noted.ts`): `kept`, `clean` or `too-large`. The first two come before `place`, the last when the files were counted. A note needs no word of the queue, goes wherever the output goes, and an older command holds it back with the names of the programs. The command takes it out of the output and makes a sentence of it. When a job with `--clean` prints before it has noted `clean`, somebody on the way did not know that word.
4. When the command has ended, the worker says `over`, ends what it left behind, packs the files, says `ended`, sends them and closes. A result is whole when `ended` and that many files are there. When they are too large or the disk is full, `files` says so with its code, none comes, and the result stays. The sentence about it comes from `words`.

**The receiver keeps what it hears before it answers.** So a call can be said twice and means the same as once. Kept means that all of it is on the disk: a write that took a part is no write. How far a run has come is a form of `passage`, and it lies in the state of the line, which carries it and does not read it. The output lies in a file, written first. A receiver that comes back cuts that file to the length that the state names. When the file is shorter than that, output is lost, and the run ends without a result at once, as one whose worker is gone.

**A silent job can be ended too,** because the worker reports `nothing` every five seconds. When it hears `end`, also before `begin`, it reports as `programs` which ones still run, ends them and goes on with `ended`. That is one line for each program, with its command alone; the words before it come from `words`. A `place` that comes after `end` hears `leave`. When half a minute later, counted from the start of the receiver when that came after, the system still shows programs of the run, or no byte has come from a worker whose turn it is, the receiver has the system end all of the run's group.

**The limit of a job and a withdrawal never wait for the worker.** The receiver sets an alarm of its own for each run, and `end` is only the polite way to say it. A minute after the limit, or after a withdrawal that nobody obeyed, it ends the run in the same way, whatever the worker says, sends slowly, does not read or asks again, and it opens no door for that run any more. **A receiver that starts anew gives each run one minute from its own start,** also when the limit has passed, because the worker may hold a whole result. When the receiver cannot keep a result because the disk is full, the run gets ten minutes more, and no longer. No run begins after its limit or after a withdrawal: such a `place` hears `leave`. A run that has ended for its limit does not start again.

- **The time in which a job waits for its place is no part of its limit.** The receiver keeps on its disk that the job is waiting, so a new receiver knows it too.
- **The limit counts from the start of the command;** what comes before the line may take as long once more.
- **It ends with `over`.** A command that ended by itself keeps its own exit code, whatever the clock says by then. One that was cut for its limit is late, and so is a run without `over` a minute after its limit. After `over` the worker has ten minutes to tidy up and to send the files. When it is gone before the result is whole, the run is lost and not late.
- **A receiver that stood still counts as one that started anew:** it first reads what was said meanwhile, and all times count from the moment in which it came back.
- **Each run is watched from the moment in which it is given until it is over,** also while no connection can be opened.

**The last resort** (design 5) is the receiver's own. While a run is there that is not over, it asks `machine.room()` every two seconds for three numbers: all memory, what is free of it, and what is free of the disk. On Linux that reads one file, and on a Mac a small helper answers that has been there since the first run began, apart from the one that is asked for everything else and may take seconds. A look that has no answer within five seconds counts as none, but the helper goes on: whoever asks next gets that answer, and only after thirty seconds is the helper ended. Nothing else is asked at that moment: which run is the largest follows from the last measure of each, which comes every second. `run/domain/last-resort.ts` judges it, reaches nothing, and is asked with each look.

- **What it decides is a wish like the others,** and the worker is told to end as after any. But it has 10 seconds from the decision until its result is whole, whatever it says meanwhile, also when its disk refuses something, the receiver was away or somebody withdraws the job. Then the receiver has the system end the group. A withdrawal does not take its place, so the record still says why the job was ended.
- **That it has ended one is kept** beside the line in the row `last-resort`, with the moment and the numbers. So a receiver that starts anew ends no second one within the 30 minutes and still knows what to say.
- **Both ends say `full-disk`,** a code that older versions know, with the numbers beside it in `last_resort`. An older command, receiver or queue passes over that field and reads a job that was ended for want of disk. In the row `watched` it is `full-disk` too, with `last`.
- **When the disk has no room for that row,** it is tried again with each look until it stands, also when no run is left.
- **The 30 minutes** pass by `awake()`, so a wall clock that somebody sets changes nothing. Only a new receiver counts them from the moment in the row, by the wall clock. When that moment lies ahead, it waits 30 minutes from its own start.
- **On a Mac an answer that comes between two looks** serves the next one when it is no older than ten seconds. An older one is thrown away, and the helper is asked anew.
- **What it held** is learned under its own words although the run did not end by itself, but never more than a third of the memory of the computer where it ran, or the next one could wait for ever. It takes the place of what earlier runs of the same words held. Neither its time nor its cores are learned, and nothing under its entry.
- **The two lines** come with `start`, as `last_memory_gb` and `last_disk_gb`. An older queue does not say them, and then the defaults hold.

**A job outlives its receiver.** As soon as it has a job, a worker holds a door of its own, `runs/<run>/door` in the jobs' folder (part 9), and whoever comes there takes the place of the connection before. After an update the next receiver starts one more worker for that run, and it hears `pass-on`. It connects to the old one and from then on only copies bytes, both ways. The old one begins with `ask` and its `run`, and hears in `go-on` how much output the receiver has kept. It reports from there, and says once more any other call whose answer was lost. When nobody is at that door, the new worker closes, and the receiver asks the system what is left (part 5). A worker that stays alone for `seconds` and ten minutes more ends the job and itself.

**Small files go together,** up to 8 MB in one `files`, and a larger one goes alone. For each call the receiver writes to the disk and keeps the state once, and for thousands of files that takes longer than their bytes. Nobody has more of them in memory than the piece that is just on its way. The call counts and is kept as a whole, so one that breaks off is said again as it was. This is what number 2 of the form has added: with a receiver of number 1 each file has a call of its own.

**`test/saved/passage/passage/2.txt` holds one whole exchange,** and `1.txt` one of the number before it. The bytes after a JSON stand there in base64, on a line of their own. The test of each end plays the other from that file, so two people can write the two.

**What the receiver believes.** A job can do whatever its worker can, so the receiver treats every word as if the job had said it.

| What | Where it comes from | What a lie can do |
|---|---|---|
| load, memory, free disk, version, programs; whether a job is over, hangs or has passed its limit | the receiver asks the system and its own clock | nothing |
| what a job uses | the system, for the run's group and for each container that the worker names | a job can hide a container and look lighter than it is |
| output, exit code | the worker | a false result |
| whether Docker works | the worker. After a `no-docker` the computer gets no such job until a small container has started there again. | Docker jobs come and go red, or stay away |

The worker lays the copy, starts `git`, prepares and packs. For a link or a right the passage has no word. The receiver compares the name of a file with `bring`, and makes a new one.

### Links in the picture

**No link of which Git knows nothing leads out of a copy.** `staysInside` in `code/domain/paths.ts` is the one rule: a link says the way from where it lies, goes up no further than to the top of its folder, and never goes up behind a name. `folder.take` has its own index forget every other new link, in the work, in what Git ignores and the command names, and in what is taken along. `pack` leaves them out of the packages. `git add` alone does not do that: a line `node_modules/` in `.gitignore` means a folder, so Git takes a link of that name as a new file. What was left out comes as the note `link-out`, but not for a folder that the preparation makes or that goes along as packages. Nothing that lays, clears or tidies a copy follows a link. At each lay a link in the place of a folder that stays goes when it leads out of the copy or nowhere and the commit does not have it, whether an older version or a job has put it there. The note of what the copy was prepared with goes first, so the folder is made anew. The place of packages is looked at in the same way, and they are laid there again. The look comes once more after everything else that the last job made has gone, because a link can have led there. A link to packages of the same working copy is packed as a link when it stays inside, and never as the files behind it.

### Packages without settings

A project without `lease.json` runs "with the packages from your folder". The receiver sends that folder through `fetch` once, and the worker keeps it under the sum of its files: two folders can have one lock file and other packages. A Python environment cannot move, so it is made new from its lock file. No packages go to a rented computer. `made_there` in the work says how they are made instead, and `workThere` of the queue puts it in their place; without it the job has `packages` as its `to_rented`, and the queue gives the work to no rented computer. A picture that has a folder of packages in it, which no commit holds, says the same (`packagesOf`).

---

## 7. No administrator's rights

**Nothing asks for a password, and nothing starts under another account** (`never-as-administrator`). The programs, the lines, the copies, the keys and the queue lie in the person's home, and what runs is theirs.

**What has to run always is a service of the person's account:** the receiver in a queue, `engine-room.receiver`, and the queue, `engine-room.queue`. The person's login shell starts it, so jobs find the programs that the person finds. Without a queue there is no service: after a restart of the computer the guard is back with the first `lease`.

- **On Linux** it is a unit of the person's systemd. The installer asks that the account may run without a sign-in (`loginctl enable-linger`), which every account may ask for itself. So it begins with the computer.
- **On a Mac** it is an agent of the person's launchd, and begins when that person signs in. It needs `SessionCreate`, or windows of the system ask for a password in the middle of a job. So a job does not reach what lies in the keychain. It needs `AbandonProcessGroup`, or launchd ends the workers together with the receiver.

**A receiver that a command starts** outlives that command. Many agents end everything in their own group after each turn. So on Linux the person's systemd gives the receiver a group elsewhere, as it does with a worker (part 6).

Where the service is installed, a command starts none. It has systemd or launchd start the service, and goes on alone only when that does not come within 15 seconds or a person has switched it off. The service asks a receiver that a command has started to make way, and that one goes once nothing waits or runs. When its folder is deleted, or can no longer be read, it goes within seconds, also in a queue and with open jobs: no command finds it there any more. One that cannot begin on a laptop alone goes after a minute, and the next command starts another.

**A newer version** lies beside the one before, in a folder with its number and with its own Node. The link `current` says which holds, and changes in one move. Each program reads it once when it starts, so it never takes a part of another version. The installer starts the services anew, and is over when the receiver of the service has its door open, so that `lease check` right behind it finds everything. When that does not come within a minute, the installer says so and still ends with 0, because all is laid and the system goes on starting the service. It ends a receiver that a command had started, and the next command starts the newer one. Jobs live on, because their workers do. A version stays as long as a program from it runs, and at least a day. Of two installers at once the second waits. When the same version is there already, the installer starts only a service that does not run, that of the queue as well as that of the receiver.

**`lease check` only looks.** The port `words/installed` says what is laid, how the services of this home stand and which version a running receiver has, from the list of the system's programs, so the talk is as it was. A receiver is asked only when its door is already open, and its queue through the one question that always goes there, the record. No question starts or ends anything. The form holds codes, and the command puts the sentence of each beside it as `say`. Where the queue is kept it reads `computers.json` too, and says for people what holds for each computer and on which line that stands (`words/domain/computers.ts`), what is wrong there, and the limits that say nothing (`idleIn` in `line/domain/tuning.ts`), because every computer for which they stand has `room` `by-use`. The form has none of it, and the exit code stays: `lease status` is what tells a program of a mistake in that file, in `wrong_tuning`.

**The computer that keeps the queue goes first.** The installer stops the queue there, and lays a copy of its state aside with the number of its version (`before`). What people write, in `~/.oma/engine-room/config/`, is not in that copy. The newer queue is ready when it says in its log that it holds the state and its door is open. When it does not say so within two minutes, the one before starts again with that copy. A copy that still lies there tells the next installer that the last one broke off, and it goes back in the same way first.

**Its own key** the installer makes with `--queue`, before a service starts: 32 bytes of `/dev/urandom`. They lie whole as `keys/.new-key` first, then come to each side in one move, and only then does `.new-key` go. So the next run finishes what a cut left, and a key that lies there already is never replaced.

## 8. What computers say to each other

**A receiver asks, and the queue answers.** The queue never calls a computer. To a rented one it opens the way, and there too it only answers (part 11). An answer may wait up to 20 seconds for news, so a new job arrives at once.

**The files of a job that runs elsewhere come over the queue, and small ones together,** up to 8 MB in one message, because each question has a connection of its own and each answer waits for a disk. The first file goes up alone and says `several`. A queue that knows the word says it in its answer, and then the next files stand in `also`, with their name, `length`, `runs` and `size`, and their bytes come behind the first. Whoever fetches says `several` too, and gets as many as go together. An older version passes over the word, and sends and gets one file at a time. On the shelf the bytes of one message are one thing, and the row of each file says in `lies` which part of it is its own.

**Its output comes over the queue as well.** When it cannot come for about ten seconds, the receiver tells the command so with `{ "what": "output", "number": "706", "comes": false }`, and with `true` when it can again. While a question to the queue is still open that takes about 30 seconds, because an answer may take 20.

**Keys.** Each computer has a key of its own with the queue. The connection is TLS with that key on both ends, without certificates, and an address proves nothing. `lease join` turns the word that `lease share` printed into such a key. The word works once, for an hour, and for five tries. It is stretched before it is used, so that nobody can guess it within that hour. `lease join` also writes the computer's first card.

**A program such as Front Desk uses the command** with `--key <file>`, so nobody writes a second client for the port of the queue. The key names what it may see and do. It lies in a file, because every program may see the arguments of the others.

### Who may steer

A computer may do everything about itself: end the jobs that were typed on it, take itself out and back, and see what its areas may see. To end jobs of others, take other computers out, switch renting and read the whole record is for the computer that keeps the queue.

To pause all work and to say `full` or `shared` goes by the same rule as to take another computer out. These are orders of `talk` beside `out` and `in`, so a queue before 0.11.0 refuses them as unknown and nothing changes. When the queue is silent, the receiver keeps none of them for later, because a pause that arrives late would surprise somebody.

A project may also be let go first, or be kept off a computer, by each computer on which its code lies. The command compares the folder in which it is typed with the project and says so in `lies_here`. Without that the queue looks for a job of the project that was typed there. It trusts both as it trusts the project that a job names: whoever could lie about one could hand in jobs under that name anyhow. So a computer whose jobs the queue does not take, a rented one or one that has left, gives no such order: `may-not-steer`.

The computer that a group names as `alone` may also take the others of its group out and back. Each computer says itself who that is, so nobody gets power over others by naming itself.

Another computer may do that too once `lease key "<computer>" --may steer` was typed on the one that keeps the queue. The default is the narrow one, because whatever runs on that other computer may then steer too. A refusal says on which computer the command can be typed. With `--json` it is `{ "form": 1, "refused": "<code>" }`, and the command ends with 1.

### Numbers of forms

Whatever is sent or stored is a `form` with a number of its own, apart from the version of the program:

| Area | Its forms |
|---|---|
| `talk` | the talk between computers; the talk between a command and its receiver, because a command can wait across several updates |
| `passage` | the passage; how far a run has come |
| `run` | what a receiver keeps of a run beside that: its times, and why it was ended |
| `code` | `lease.json`; a card |
| `line` | the state of a line; `computers.json`, what the first start made it of, and `tuning.json` of before |
| `telling` | the status and the settings, for Front Desk and a watch; the record of ended jobs, whose fields keep their names and meanings; what the two brakes would do; `LEASE_RESULT` |

- **Two neighbouring numbers understand each other.** Both sides speak the lower one. A number grows only when a neighbour would misread the change.
- **An unknown field is passed over.** An unknown code gets a general sentence.
- **Each number has an example** as that version wrote it, in `test/saved/<area>/<form>/`, and one for the number before it (`form-has-an-example`). A test reads all of them with the code of today.

**A computer that slept for a week** says its number first. When it is too far away, the computer takes no job from others and runs its own, until it is updated. A command that is too old for its receiver ends with 75 and says how to go on, and its job stays.

---

## 9. What is kept where

| Place | What lies there | Who writes |
|---|---|---|
| `~/.oma/engine-room/data/line`, `line.lock` | this computer's line, the jobs typed here, those that run here; its lock | the receiver |
| `~/.oma/engine-room/data/output/` | the output of jobs, 24 hours; output and files of a run of another computer's job until 10 minutes after the queue has them (`FILES_STAY`), or 1 minute with less than 40 GB free | the receiver |
| `~/.oma/engine-room/data/here`, `here.json`, `doors/` | the door at which commands ask; who stands behind it; the doors of workers that are just starting, and of those that wait in the person's own folder | the receiver, a worker that waits |
| `~/.oma/engine-room/data/record/` | one line for each job that ended in this computer's own line, and in `<day>.brake.ndjson` what the two brakes would have done, 90 days | the receiver |
| `~/.oma/engine-room/data/receiver.log`, `queue.log` | what the two services say | the services |
| `~/.oma/engine-room/cache/results/` | files that came back, 3 days and at most 3 GB together (the oldest go first, none in its first hour, never the newest), in a folder with the number of the job. When something of another job lies there, the mark of the job stands behind the number. Until all of them are there, they lie in a folder beside it, `.` and the mark of the job, and come to their place in one move. | the receiver |
| `~/.oma/engine-room/cache/code/` | code on its way to a job, 3 days | the command, the receiver |
| `~/.oma/engine-room/cache/compiled/` | what Node has made of the files of the program, so that a command starts quickly, until the next version | the command |
| `~/.oma/engine-room/cache/jobs/`, the jobs' folder | copies, 24 hours after the last job and 6 hours while less than 40 GB are free, with at most 6 GB for all of them, and a second copy of a folder as soon as nobody works in it and less than 30 GB are free; packages that came with a job, a week; the history of a repository, a week without use; a folder for each run | workers |
| `~/.oma/engine-room/config/` | the key to the queue; `computer.json` (part 10); settings of projects that may not get a file; where the queue is kept, `computers.json` and `computers.made.json` (part 10), `keys/`, a file for each computer and program that may ask it, and `boat-key`, the key of the renting service | the person, `lease join`, `lease share`, `lease key`, `lease rent limit`, whoever tunes; the installer the key of the computer that keeps the queue |
| `~/.oma/engine-room/program/` | the program, a folder for each version; `current`; `start` and `lease`, which start what `current` names; `before` (part 7) | the installer |
| `~/.local/bin/lease` | a link to that `lease`. Another program of this name stays, and the installer says how to replace it. | the installer |
| `~/.oma/engine-room/data/queue/`, the queue's folder | the shared line, the record, 90 days, output, files, packages, code on its way, money | the queue |
| `~/.oma/engine-room/data/queue/here`, `here.json` | the door of the queue for its own computer, for renting, for what can be set, and for how all stands, and who stands behind it; only this account can open it | the queue |

Only the person's account can read these folders.

**Of a client's code none of this stays on another computer:**

- **Where it ran,** the folder of the run goes as soon as the system shows none of its programs. The worker deletes it. When the worker is gone before that, the receiver has it done, also after a restart, and does not wait for the next job. Output and files go as soon as the queue has them. A job that was typed there and gets the same result fetches it from the queue.
- **With the queue,** the code goes when the job is over, because until then another run may need it. Output and files go once every computer that typed a job of this run has them (`isWith`): it has heard the end, and was then heard for 2 minutes without a gap, asked for nothing of the run, and had nothing of it on its way. A receiver that lacks something asks again each second, so nobody has to know what has arrived. That holds after a restart of the queue too, for a file that a later job shares, for a disk without room, where the receiver never asks again, and for a run on the computer that typed the job. That a job has left the open ones says too little, because its files are fetched after that. Two minutes are enough: a nap of up to a minute shows in no look, a dead connection is given up after 30 seconds, and then the receiver asks again. 24 hours after the last job that got the result they go in any case.
- **Where it was typed,** the receiver fetches output and files when the job is over, also when no command waits for them any more. There they stay as long as those of any other job.

The queue gives a result from memory only while it has the output, so for such a job it soon has none to give.

**Of everybody else's work the files go early too,** because a day of them fills a disk, and the output goes with them. Output without files stays its day. Where the job ran, the receiver forgets the run as it does after a day: `taken` and `watched` go, and `ran` says how it ended and `let_go`. So an earlier version, which passes over that word, reads nothing new, and a job that was typed there gets this result from the queue like any other. A receiver lets go only after the queue has answered that it has all of the run, which every version of the queue does. When a queue with an older state asks for such a run once more, it hears that the run is lost, and the job runs again. The queue does not take the word of a receiver that a result is home, because a job leaves the open ones before its files are fetched. It goes by what a computer asks for (`asked`), as for a client's job, but waits for 10 minutes and not for 2. That holds for receivers of every version, and only in memory.

**The state is one SQLite file for each line.** SQLite comes with Node. It is here for a write that happens whole or not at all. On a Mac it needs the setting `fullfsync`, or a kept move can be gone after a power cut. The rest of the program sees the port `keeper`: keep this move, or say why not; have nothing that has gone stay readable in the file; and give me a copy. When the file cannot be written anew for that, the queue tries it again each hour and at each start.

| What goes wrong | What happens |
|---|---|
| The disk is full. | The move is refused, so no new place is given. The result of a command that is over waits in the receiver. |
| A disk is almost full, with less than 2 GB free: where the job runs, with the queue, or where it was typed. | No more output is taken. A command that still runs is ended, and its worker has 30 seconds to end what it started. What it still holds of the output is dropped, so that nothing of it needs room. |
| Less than 3 GB of the memory and less than 15 GB of the disk of a computer are free, in two looks in a row. | Its receiver ends the largest of its own jobs, whether the queue answers or not, and says so with the numbers. Its worker has 10 seconds. |
| The file is damaged. | It is set aside under another name and a new one begins, as below. If that fails too, the message about the broken line in part 17 of the design comes. |
| An older copy was put back, or the file is gone. | The new holder listens for up to a minute and gives nothing out. The computers tell which jobs they have typed and which run there. One that has heard a newer state than the holder has is asked which runs ended there within a day. Such a run counts, and its job does not run again. Of a client's job, and of one whose files have gone from there, nothing is left, so that one does run again. Numbers go on above the highest that anybody has seen. |
| The money is unknown after that. | Nothing is rented until the renting service has said what was spent this month and which computers exist. |

This works because the computer where a job was typed has it whole until the result is there. Files that people write or read are written beside and renamed.

### A wrong field

Each field is judged by itself. A wrong one keeps the last good value, or the default when there was none, and the others count. The program says which field is wrong and what holds instead. Only a wrong `lease.json` lets nothing run, because whoever can mend it is waiting.

---

## 10. Who says what

| Home | What belongs there | Who changes it | When it is missing |
|---|---|---|---|
| **The project,** `lease.json` | what its commands are and need, and which cannot work on a rented computer | the project | the command says its system; the rest is measured |
| **The cards,** `~/.oma/areas/` and `~/.config/areas/`: both are read as long as they are there. A name in both counts once when the two files are the same, and else as a card that cannot be read | whose work, which computers run it, what may leave | the person, `lease join` | the strictest reading: nothing leaves |
| **This computer,** `~/.oma/engine-room/config/computer.json` | its name, `server`: which queue it asks, `who`: the program that says who types a job, `secret_files`: files whose values may not leave. While `room` can be `by-limits` also the most cores that jobs may have and `of_others`. Where `computers.json` says nothing of it, also its group (part 5), `last` and `own_programs` (design 3). | the person, `lease join` | one job at a time |
| **Computers,** `~/.oma/engine-room/config/computers.json` where the queue is kept | all that is said of a computer, of rented ones and of all of them (design 14) | a person or a program, `lease rent limit`, `lease rent size` | the default, which stands in the code |
| **Measured** | cores, usual time, memory, programs, load | nobody | a cautious guess until the third run |
| **The queue's own state** | whether anything is rented, a copy of the limits of money for the version before, what each key may see and do, who is out | a command | no renting; the keys in `keys/` still let their computers in, and none of them may steer |

**`computers.json`** counts from the next look, about five seconds later, and nothing restarts. The queue sends each job with the numbers that hold for it. What a computer has to know while the queue is silent, its group and its own programs, comes with the answer to each look (`group` and `own_programs`, only when the file says it), and the receiver keeps it (`talk/forms/said-there.ts`). It goes on telling the queue what its own file says, and not what it has heard, or the queue would never notice that an entry is gone.

- **Reading.** `line/forms/computers.ts` turns the text into the same entries that `tuning.json` gave (`Tuned`), and `settingsAt` in `line/domain/tuning.ts` makes the settings of a moment from them. Everything that decides takes those settings, so two files with equal settings decide alike. `shared/domain/placed-json.ts` knows the line of each value, which fields stand twice, and how to change one value and leave the rest as it was written.
- **What is said of a computer as a whole** stands in `Places`: `inside`, `only_for`, and the computers that are shut because of a mistake. `placed` in `line/domain/places.ts` puts the group and `last` of the file over what a computer says of itself, before each step.
- **A file that nobody can read, or that is gone,** changes nothing. Its last good text lies beside the line (`beside computers`), for the next start.
- **Which number of renting holds:** `rentsAsSaid` in `apps/queue.ts` keeps what the file and the state said when it compared them last (`beside money`). The one that somebody has changed since holds. When the state was changed without the file, or nothing is kept because a version before 0.18 ran, the lower one holds. A higher one that lost stays there as `passed` until the file says another number or a command sets it, so that `lease status` can name it also after a new start.
- **The settings of a page** (design 15) are one table, `SETTINGS` in `telling/domain/settings.ts`. It holds for each `id` the kind, the bounds, the step, the unit, the default, and whether more of it raises the most that can be spent. `listed` makes the list from it and from what holds, `judged` the refusal of a change, and the types make `words/sentences/settings.ts` name each `id` of it. The words are not in the answer of the queue, because the queue makes no sentence (`sentences-in-one-place`): the command puts them in by the `id`.
- **One way to change each.** `sets` in `apps/queue.ts` takes each change in one turn, together with the orders of `lease rent`: first what stands in the file is read, then the change is judged against it, then it is written. For a number of renting that is the way of `lease rent` itself. `person` and `gives.shared` go through `withField` of `shared/domain/placed-json.ts`, `in_queue` is the move `out` or `in` of the line, `rent.on` the order `on` or `off` of `rent`.
- **Ends.** The row `ends` beside the line has for each setting a pile of `{ value, until, back }`: what was set, until when, and what stood there before, as it was written. At each tick, before anything is rented, the top of a pile whose value holds no more goes with the whole pile, and one whose hour has come puts `back` in its place by the same way as a change. `in_queue` with `off` has a pile too, for an `out` of before that lasts longer.
- **A value and its pile are kept together.** Renting on or off, and `out` and `in`, stand in the state, so their value and the row `ends` go into it in one move. A value in `computers.json` lies in another place. So the row `changes` is written first, with the value of before, the new one, and the new pile. Then comes the file, and the last move keeps the limits, the row `ends` and the end of `changes` at once. What is left of `changes` at a start, or after a write that failed, is settled by what holds: with the value of before the old piles stay, with the new one the new piles come. Nothing is settled while the file cannot be read.
- **Who changed it** is known only at that moment, so it is handed to the next look at the row `settings`, which follows at once. That row keeps it as `set` with each value, and the line of the record takes it from there.
- **Several with one `--try`** cross as another kind of order, `{ together, until }`, and not as one more field of the order of before: an older program passes over a field that it does not know, and would answer for the first setting alone. It closes the door at this one, and the command says `too-old`. The order has no way to ask for a change.
- **What `--try` and `mends` say** is worked out in `rent/domain/what-if.ts` from a state that is never kept: the same questions that decide about the next computer, asked with other limits.
- **Names of computers** are compared in `wrongsNow` of `apps/queue.ts`, because only the queue knows which ones there are. `lease check` does not know them all and does not judge them.
- **The first start** makes the file (`line/domain/made.ts`). It compares no values but what holds in each hour from now on, so a value with an end comes along with it. `computers.made.json` holds the text as it was made and what was written and left out, for `lease check`. It is written first, so that a start which is cut off leaves no file without its lines.
- **Every computer** stands in a job as `*` in `may_go.computers`, beside the one where it was typed. A queue before 0.18 takes that for the name of a computer that it does not know, so the job stays where it was typed. Such a job goes to a computer only when it says that it sees each of its areas. `areasHere` in `code/domain/whose.ts` leaves out an own card that names no computer where the card of a client names this one, or where a card cannot be read. In a job of a client `*` names nobody.
- **Goes with the switch `room`:** `LIMITS` in `line/domain/tuning.ts`, the fields `limits` and `room` of the file, and all that reads them.

**Which queue a computer asks** stands under `server`: `{ "address": "https://kettle.example.com:4600", "key_file": "~/.oma/engine-room/config/key" }`. The key lies in a file of its own that only this account may read. Without the file, without `server`, or with a `server` that has no `address` and no field that nobody knows, this computer has a line of its own, and jobs run one after the other. A `server` that is silent is something else: the command says so and does what part 11 of the design says. A field that nobody knows is a warning in `lease status` and no fault. A `form` that nobody knows makes it a wrong file, and a wrong file is never a missing one.

**What an agent is told at the start of a session** comes from the program, so it always fits the version and the computer. `lease hook <start|child> <claude|codex|copilot>` prints a few sentences, which end with `lease help agents`, in the envelope of that harness: `start` when a session begins, `child` when an agent starts another one. `failed` comes after a command of the agent that ended red (part 13), and prints `{}` when there is nothing to say. The one script in `plugin/hooks/` hands over what the program prints, and waits two seconds for it, of the ten that each harness allows. On a busy computer the program needs longer than that only to start. Then the script says the same sentences itself, without what the queue would add, and takes from `computer.json` only whether there is a `server`. A test holds its copy of the text to that of the program. The script has one sentence of its own, for a file that is there and a program that is not: heavy commands one after the other. When there is neither, it says nothing. After a failed command it says nothing either when the program is late, because it cannot know whether the guard has ended that command. It never stops a session, and it does not know where jobs go. Front Desk does the same with its own program and file.

**`computers.json` only narrows what the cards allow.** `only_for` takes areas away and never gives one, and `limits.cores` gives a computer fewer cores than its `computer.json` says and never more. When only that keeps a job waiting, the reason `cores` carries what the computer is held to, in `tuned`, which an older version leaves out. Which area may see what, and whether code may leave, stands on the cards alone.

---

## 11. Rented computers

`rent` decides in the same way as `line`, from the state, the moment and the money. The port `renting` has five words: what a new one begins from, rent one, list them, end one, what was spent. To rent one again under a name that is there gives it more time. The port `service-key` is the file with the key of the service. It is read before each word to the service, and what is read stays nowhere. Up to 0.7.7 the key lay in the state of the queue. A queue that finds it there writes the file when there is none, takes the key out of the state only after that, and has SQLite write the state anew without the old bytes.

- **The name comes first.** The queue makes up the name of a computer, keeps it, and then rents. If the answer is lost, the list of the service shows the name. A computer in that list that the queue does not know is ended.
- **A new one begins from the public release, or from a kept picture.** The adapter reads the name of the picture from a file before each renting. With one, the computer runs the copy of the release that lies in the picture, which `rented/picture` put there. A file that is wrong rents nothing, as `no-room`: the service was not asked, so no computer can be left behind.
- **Nothing is laid there while the home is a FUSE mount.** The service shows a kept picture through one, and takes it away when all is fetched; a program that runs across that keeps its folder and its files in the old one. `rented/begin` looks each second and goes on after three looks without it, or at once when there never was one. After five minutes it ends with an error in the log of the service, and the queue ends that computer when `COMES_UP_MS` is over. The time until its first job goes into what is set aside for the next ones.
- **The way to the queue is opened from the queue's side,** so a rented computer needs none into anybody's private network. The adapter of `renting` holds a connection to each rented computer. The receiver there speaks to an address of its own computer, and comes through that connection to the queue, with its key as every other receiver does. When the connection breaks, the queue is silent for that computer until the adapter has opened it again. It does so after a new start of the queue too.
- **Money is set aside before a job starts:** its limit and the way up, at the price of the size. The service's own number corrects the sum, and the higher of the two counts. Its number is as old as its answer (`billed.at`), so what the computers have cost since is added to it, also when no other answer comes.
- **A month is the one that the service bills,** when it says when that ends. Otherwise it is the calendar month, in the time of the computer that keeps the queue.
- **A rented computer that hears nothing goes away by itself** when the time set aside for it is over.
- **It works for one project,** so nothing has to be emptied between two.
- **While all work is paused** the queue hands `paused` to `rent`. Then nothing is rented, and `halted` lets each computer go that runs nothing, unless `rent.emptyMinutes` is set: then `staysUntil` decides as at any other time. The state of renting stays as it is, so the next move after the pause rents again when a job needs it.
- **Starts run out before the money does,** so an empty one stays for `STAYS_MS`, or `STAYS_LONG_MS` when fewer than `STARTS_FEW` starts of 24 hours are left. That number comes with the answer about the money, and without it the shorter time holds. `empty_minutes` in `computers.json` takes the place of both, and `staysUntil` is the only one that reads it for a decision; 0 is a moment that never comes. However long the stay, `stayed` sets aside no more than `PAID_AHEAD_MS` from now on, and adds to it when half of that is over. The stay is set aside after everything that jobs need, and `yields` ends the stay of as many as keep a job from its place or its money, before `shared` looks for one with a job. One that is `goes` counts as gone for `LEAVES_MS` after its end was first asked for (`ends_since`), and as there after that, as `whyNot` counts it. `passed_since` is another moment than `idle_since`: the two minutes for one that takes nothing count from when a job waits that it could take.
- **A refused start names its window** (`NoStarts`). The pages of the service do not give the form of `startWindowFull`, so the adapter takes the moment as a text or a number, and each part that it cannot read is as if nothing had been said. The pause ends at that moment, or after half an hour. It is `starts-of-the-day` only when the service names the window of 24 hours, and `pause` for a shorter one and for a refusal that names none, such as 402 or 429 to the start itself.
- **The queue asks its own cards too.** `Judge.letsRent` answers by project and area, and any doubt is no. The line hears it as `Rents.lets` before each move, from the cards as they were read last: at each limit and each code that comes up, and every ten minutes. Before the work or the code of a job goes down to a rented computer the cards alone are read anew (`letsRentNow`), and `letsRent` goes by them from then on. What a judge knows of the kept repositories may be a minute old, because reading that can mean to look through all of them. While they cannot be read, nothing goes.
- **`to_rented` carries the word of the project** beside the older field `rent`, for a job and on the wire. `rent` is `no` for whatever `lease.json` does not name, so a queue from before 0.9.5 goes by its own rule. A job without `to_rented` was typed by such a version, and without `"rent": true` it stays away. A value that nobody knows counts as `unknown` and keeps the job away.
- **What one lacks is a fact of what it began from.** `begins_from` of the port names the kept picture, or else the release of the queue, the best guess of the newest one. The state keeps each program that a computer from there did not have, for a day at most. `noneComes` asks it before a new one is rented, and `neverRented`, which also closes computers that are there, does not.
- **Projects share by count:** the next one is for the project with the fewest. When all that are wanted are there, one of a project with several becomes `empties` for a project that has none, as one above the wanted number does. Nothing of this is kept, because it follows from the state and the line. The numbers stand in `START` in `src/line/domain/rents.ts`.
- **A small job rents nothing at first:** one that is `short`, or that usually takes less than the minute in which a computer comes up. It may take a place on one that is there. After `START.waits_ms`, or when those of its project fill `START.busy_seconds`, one comes for them, and each computer counts as enough for so many seconds of small jobs.
- **The number a person has said is part of the queue's state** (`lease rent size`), beside the limits, and holds in place of `rent.most`. Those above either are chosen at each look: first those on their way, which go, then the empty ones, then the busy ones that would go first. A chosen one takes nothing new and goes when it runs nothing. With 0 no job steps aside for a rented computer.
- **The hour of `--until` is part of the queue's state.** At that moment the queue ends every rented computer, and the line puts their jobs back, as after `off --now`. From then on renting is off. A computer hears the hour when it is rented, so it goes then also when it hears nothing more. Before that the line gives it no job that usually takes longer than is left.

---

## 12. What is told

`telling` turns the state into four things: the status, the report, the record and the list of what is unusual. Each is made for one reader, and work that the reader may not see is only counted. A computer may see an area when the card of that area lies on it and names it under `heavy_on`, and there may be several. Of any other area it hears what `seen_outside` allows. When every computer of a group is hidden from the reader, the group has its name only for a reader who may steer. Of a job that stays at home the queue gets a number, cores and times.

**What only `--here` keeps at home has names beside that,** in `known_as`. To say whether the command could have been a job, `words` looks at it without `--here` to the end, with a picture that is dropped at once. That look finds every other reason to stay, so `knownAs` in `talk/domain/handed.ts` takes the names from it, and it costs nothing more. It gives none when that look was refused or not made, or when its job stays. One refusal gives the project, the area and `seen_outside` (`KnownBy`): `nobody-gets-it`, for a file in the home of the person that lies in no repository. `goesAlong` in `code/acts/along.ts` gives `isOurs` along with it, and only `Code.knownBy` asks that, so the refusal of a command without `--here` looks at nothing more. `isOurs` goes by the cards that are read already, by the name and the folder of the repository, and by the words of the command. It has a list of what is harmless (`isPlain` and `pathsOf` in `code/domain/paths.ts`), and all else is a doubt. A card of another area without `words` is none (`wordsSaid` in `code/acts/kept.ts`), because only the project leaves. `saysKept` in `code/domain/whose.ts` compares the name and the folder with each name in what the other cards keep. For a file from no repository that goes along, `wordsFor` still counts it as one. Only when nothing speaks against it does `Folder.staysIn` look where the names lead and whether the folders of the programs lie in no repository. It is one program for all of them, `code/adapters/folder/stays.ts`, because a look at a silent network folder inside of `lease` would keep `lease` itself from ending. It is killed after a second, and ends itself within two when `lease` was ended before. `isOurs` waits no longer than a second either, and every error means no name. The answer never stands in the refusal, so no line about it can say it. On the wire `known_as` stands beside `home`, and an older queue passes over it. Names that cannot be read are left out, and the job is taken all the same. `KnownBy` has no field for the command, so a version before 0.15.1 cannot read it and takes the job without a name. `toldOf` in `telling/domain/line.ts` is the only reader for the status and the record. The line asks for `known_as` only when a person has said a word about a project (`projectOf` in `line/domain/by-hand.ts`). For all its other decisions the project and the command of such a job are `null`, and its time, cores and memory come from the computer where it was typed, in `measured`. So its runs teach the queue nothing, and a run elsewhere says nothing about it.

**The record** has one line for each ended job: what it was, where it ran and how often it began again, how it ended, its cores and memory, and how long it waited for what. The reasons are codes, each with its seconds, and together they make up the whole wait.

**What held a job** is kept with the job, in `held`, because the line alone knows the numbers of that moment. `line/domain/soonest.ts` puts the reasons of all computers into one order, by how they end: busy, held back, unheard, away, to be mended, never. A computer whose cores only `computers.json` keeps from jobs (`isTunedOut`) stands before those that are away, because it is on. A job ends because nobody will ever take it only when every reason holds for good (`isForGood` there). `no-jobs` does, unless `computers.json` names an hour at which the cores come back. When the job could not run there afterwards either, `closed` gives that lasting reason instead of the hour. The record writes the first one of those to which the job may go, and `words` says the first one too. Beside it `words` says what holds the rented computers. What comes before every computer, such as the landing in front, goes with the `tell` as `comes_first`. When `tellFor` drops the reason of a computer that the reader may not see, or the queue is silent and a computer speaks for itself alone, `left_out` stands there, without a name or a number, and `words` says nothing of all computers. `line/domain/held.ts` adds a row only when the reason or its computer is another one, so a decision that changes nothing writes nothing. An older version passes over the field.

**When a job is likely to begin** is worked out in `line/domain/starts.ts`, and only for a job that lacks nothing but cores. It gives no hour to a landing behind another one of its project, and none when another job stands before it there, when anything else is in the way, or when one run on that processor cannot be foreseen.

**What the brake would do** comes from the line as a `tell` of its own, for the keeper of the record alone, once at each change. It lies beside the lines about jobs in a file of its own for each day, so whoever reads the jobs meets nothing else, and it goes with them after 90 days. When the disk is full the line is lost, because nobody waits for it. No command prints it: a program reads the file. The brake for memory has a `tell` and a form of its own (`memory`) and writes into the same file, at each change and once for each hour. `acts` is missing only in lines from before 0.12.0. Once a minute a line has what is free on each computer, beside what was reckoned for its jobs, the cores that other work and jobs used, the mode, whether somebody was there and how T3 answered (`noted` in `line/domain/shortage.ts`). That is about 1,440 lines a day in the same file.

**A job that was ended as a last resort** gives a `tell` of its own too, `last-resort`, once, when the line that decides hears of its end. It lies in the same file.

**A word that was said by hand** gives the `tell` `said`, for the record alone. `saidBetween` compares the state before and after a move, so also an end at its hour is written down, and no order writes by itself.

**A number that somebody has set** is compared by the queue at each tick (`changedIn`) with what it saw last. That lies in the row `settings` beside the line and is kept after the record has the change, so a stop between the two can write a change twice and never loses one. The first look writes nothing, because there is nothing to compare with.

**What a page shows first** (`standing`, `state`, `today`) is worked out when somebody asks for the status, from the same reasons that the command gets, and never at a decision. `whyOf` makes one code out of all reasons of a job, once for both `standing` and `state`, and drops the name and the numbers of a computer that the reader may not see. For `today` and for what counts as slow the queue reads the record of seven days, once an hour, and keeps only times and areas of it.

**That a computer of the other system is free** is worked out in `line/domain/other-system.ts`, only where the line says what a job waits for. That is in an answer to a computer, in the status, and at the end of a step for each job of which the step has news. By then the places are given, so no decision reads it. It first asks whether any computer with the right system is on that could take the job at all. Only then it asks `freeFor` in `give.ts`, which goes by the same questions as `give`, for the same job with the system `any`. Nothing of that job is kept. `tell.ts` drops the answer when `rentingOnceWaited` says that a rented computer comes, or that nothing stands in the way of one but the three minutes that a short job waits first. `renting` itself stays empty for these minutes, because other sentences go by it. The line of a single computer never says it, because it knows no other one. The names go as `other_system` with `waits`, and `tellFor` leaves out those that the reader may not see. Who has named the system knows only the computer where the job was typed (`system_by` of `Found`), so `stateOf` adds it there, and of a job that an older command has typed nothing is said. An older command or queue passes over both fields.

**What is unusual** is one list with one form, whoever reads it. An entry has a code, since when, how it ends and the computer. The queue writes to nobody. A person reads it in `lease status`, a program with `--json`. A silent computer is on it only when it has to be on (`mustBeOn`, design 14).

**The list of the settings** goes the way of `lease rent`, as the word `settings` of both talks, and its refusals stand in the form itself. An older queue or receiver closes the connection at a word that it does not know. The command then asks for the status: when that is answered, the other side is too old, and the command says so. What came with 0.20.0 is an order of another shape, and never one more field, because an older reader passes over a field that it does not know and would then do less than was asked: `together` for several, and `held` in place of `was` when an end goes with it. An older side refuses these and still answers with its list, and a list without `hidden_of` is one of before 0.20.0. Why a share has no effect (`idle_for`) is for the words of the command alone, and no program reads it.

**The codes that another program reads** stand in `src/telling/domain/codes.ts` and are closed for each number of the form (`codes-are-closed`). What fits none of them is `null`.

**For programs** `lease status --json` prints the status as a form, and `lease report --json --since <moment>` the record. When the queue does not answer, the command ends with 1, and for a watch that silence is an alarm. Beside the status the command puts `own`, the jobs that were typed on this computer, with their titles, folders and commands. The receiver has them, and the queue never gets them.

---

## 13. The guard

`guard` is part of the receiver, and has nothing to do with the line. The receiver hands in which commands the settings of a project name. Every few seconds it looks at the programs of this account: which stand below an agent, are a test run, a build or a check, and have used too much of the processor. It ends such a one as a tree, and only while it is still the same program. A program with a session of its own (`apart`), and all below it, counts in the time of the tree but is never ended with it. The list of a Mac does not say `apart`, so there it ends with the tree.

**A program is of a job** when `LEASE_RUN` stands in its environment, or when it stands below `lease` or a worker. A Mac hides the environment of its own programs (`hidden`). A variable goes on to every child, so when a whole tree hides it, the agent above speaks for the tree, or else the nearest program above the agent that shows its own. A worker carries no `LEASE_RUN` itself: when one comes first on that way, the tree is of its job.

On Linux the message goes into the output of the command that was ended. On a Mac nobody can write there from outside, so the command ends with 143 and `lease guard` prints the message.

**What could not be written into the output** the guard remembers for a minute, with the session that the environment of the ended programs names. An agent that another one has started hands on the name of that one too, so below another agent what the agent itself and everything above it name does not count. The plugin hands a failed command of Claude Code (`PostToolUseFailure`) or Copilot (`postToolUseFailure`) to `lease hook failed`, which reads the session from the input of the hook and asks the receiver with `guard-ended`. The answer has the form of `guard` and is given once. The command starts no receiver for that. An older receiver does not know the word and closes the door, and an older `lease` prints `{}`, so the plugin says nothing. For Copilot the script prints the plain lines and ends with 2, because Copilot appends the output of such a hook to the failure. Codex gets no such hook: its `PostToolUse` runs after every command.

---

## 14. What stands outside

Each port has a real side in `src/<area>/adapters/`, a simulated side at `sim/ports/<area>/<port>.ts`, and one suite that runs on both, at `test/contracts/<area>/<port>.test.ts` (`port-has-two-sides`).

| Port | What it is |
|---|---|
| `shared/clock` | the moment, the time awake, and "wake me then" |
| `shared/chance` | random numbers, marks and keys |
| `shared/keeper` | keeping a state (part 9) |
| `shared/shelf` | what is too large for a state and lies beside it: output, files, packages |
| `shared/store` | the history of repositories at the queue, so that only what is new travels |
| `shared/disk` | files at the place where a person or another program looks for them |
| `shared/machine` | load, memory, disk, battery, sleep, and for how long nobody was there |
| `shared/caretaker` | the program Caretaker of a person, on the same computer: whether somebody is there, and how T3 answers |
| `passage/end` | the open connection: a line, so many bytes, writing, closing |
| `code/folder` | the folder of the agent, through Git |
| `code/cards` | the cards, and settings outside the repository |
| `run/copy` | laying, preparing and deleting a copy; packing files |
| `run/programs` | starting the programs of a job, what they print, their end |
| `run/docker` | whether a container starts; whether the door of a job carries a word; what a job made there |
| `run/starts` | starting a worker in a group of its own; which runs still have programs, and what those use |
| `talk/wire` | from computer to computer |
| `talk/here` | from the command to the receiver; about renting also to the queue of the same account, when `computer.json` names no `server` |
| `talk/keys` | the files with keys |
| `talk/settings` | `computer.json`, `computers.json`, `computers.made.json` and `tuning.json`. `make` writes a file only where none lies |
| `talk/newest` | the number of the newest release |
| `rent/renting` | the renting service, and the way from each rented computer to the queue |
| `guard/heavy` | the programs of this account, which file each runs and what memory it holds, and ending one |
| `telling/record` | the lines about ended jobs, and those about the two brakes and the last resort |
| `words/terminal` | what is typed and printed |
| `words/runs` | a command that runs without a worker; what the program under `who` prints |
| `words/result` | the file of `LEASE_RESULT` |

**One way for each** (`one-way-out`). Starting a program, changing a file, opening a connection and keeping a state each stand in one file of `src/careful/`: `programs.ts`, `files.ts`, `wires.ts`, `kept.ts`. Only the last opens the file of a line or its lock. A program gets a list of arguments, an empty input and a limit. The one under `who` in `computer.json` belongs to the person, so it alone is asked with their variables; it stands in a group of its own, and the command ends that group after a second. No shell reads a text, but for the worker, which runs `prepare` of a project.

**Which system this is** is asked once, in `src/programs/`.

---

## 15. The simulator

`sim/` runs the apps in one process, on invented computers, with an invented clock. The tests, a person at a terminal and agents that look for faults use it alike. All its files have one type, `simulator`.

`sim/ports/<area>/<port>.ts` holds the simulated side of a port, `sim/things/` what several of them share, and `sim/worlds/` the worlds: a description, a seed and a first day. `sim/pace.ts` says how long something takes, and holds it halfway. `sim/main.ts` opens a world in a terminal.

**What an invented computer can do:**

- sleep and wake, vanish in the middle of a job, come back or not, with an older version or an older copy of its state;
- run out of disk at any byte, or of memory, so that the system ends one program;
- be used by a person beside the queue, for a moment or all day;
- have its clock jump, in both directions;
- lose the network in one direction, or one answer, or lose the queue alone among those that share its processor;
- have a receiver that hangs, or that is just ending when a command comes;
- run a job that prints nothing and is withdrawn, or one that leaves programs behind;
- run a worker that lies in each of the five calls: other words, made-up numbers, no end, one byte too many, a name with `..`, two calls at once, a container of somebody else;
- have a Docker that stops, and somebody who means harm and types every word that steers.

The renting service can be slow, refuse, lose its answer, forget a computer, and tell an old sum.

**Worlds.** Bob's laptop and Alice's day come from the design. A third has many computers and everything above at random, from a seed. In the fourth, two versions work in one queue: an invented computer runs the four apps of the last release. Each world is played twice in one process, and both journals have to be the same.

**What must hold after every move,** in every world:

1. On no computer, and on no shared processor, do more invented programs run than its cores allow.
2. No mark of a job has two results that count.
3. A job that was kept ends with a result, waits, or was withdrawn. None disappears.
4. No commit of a repository that stays at home, and no name of it, was ever on another computer. Only `--here` lets the names go when nothing else keeps the job.
5. When a job of a client's code is over and its output has come home, no other computer has anything of that code but the images that it has built.
6. No job on a copy got a variable of the person or of an agent that is not on the short list of part 6.
7. Nothing the queue rented costs more than was set aside, and none is left over.
8. When a place is free, nothing that surely is the job's still runs there, no container either.
9. No computer that steers only itself has changed anything of another, but for the one that a group names as `alone`: it takes the others of that group out and back.
10. Every line that a person reads as one of `lease` was made by `words`.

**The tests** have one type, `test`, and the folder says what each proves:

| Path | What it is |
|---|---|
| `test/behaviour/` | the program in a world, with nothing real |
| `test/design/` | a part of `design.md`, played and compared with the page letter by letter |
| `test/contracts/<area>/<port>.test.ts` | one suite for both sides of a port |
| `test/whole/` | a few runs of what ships, from outside |
| `test/driver/`, `test/*.mjs` | what starts a real program for a test; what runs the tests, and plants faults that prove them |
| `test/saved/` | forms as a released version wrote them (type `saved`); nobody edits them |

The real side of `run/docker` runs only where there is a Docker, and that of `run/starts` only where the account has a systemd or launchd of its own. A run says at its top which sides were real.

---

## 16. The law

Whoever writes code does not change the law. Each rule has faults planted against it in `.lawcheck/faults/`, and `node .lawcheck/faults/plant.mjs` shows that they are caught. Before a merge the whole repository is judged, with `lawcheck check --full --strict`, because `texts-are-named` and `port-has-two-sides` look into other files.

Why each rule is there stands beside it in `law.yaml`.

| Guards | Rules |
|---|---|
| what decides | `areas-apart`, `nothing-from-outside`, `time-and-chance-through-ports`, `refusals-are-returned`, `faults-reach-the-door` |
| the outside | `port-has-two-sides`, `one-way-out`, `system-is-chosen-once` |
| a job and its worker | `five-calls`, `texts-are-named`, `ends-only-its-own` |
| the computer of the person | `never-as-administrator` |
| what a person reads | `sentences-in-one-place`. What another program says may stand where it is only compared. |
| what another program reads | `codes-are-closed` |
| what is stored and shipped | `form-has-an-example`, `installer-runs-whole`, `old-code-only-shrinks` |
| the tests | `tests-never-wait` |
| what everybody can see | `english-only`, `nobody-real` |
| this page | `document-names-the-law`: it names every type and every rule |

The documents have types too: `law-document` for this page and the law, `design` for the rest of `docs/`.

### What the law cannot see

**A green law does not prove these.** Each was written as a builder in a hurry would, and the law let it pass. A test holds it:

| What was written | What catches it |
|---|---|
| a list kept in a module of the domain between two moves | each world played twice in one process |
| a line of `lease` put together from pieces | point 10 of what must hold |
| a failure answered with "free", or "could not ask" taken for "gone" | the contracts of `run/starts` and `run/programs`, where the question fails; a world in which the system gives no answer for an hour, and no place comes free |
| a worker that opens a connection of its own | a run in `test/whole/` that lists the connections of a working worker: its receiver, its door, Docker, and no other |
| a group that the worker ends in a way the law does not know, such as through systemd | the contract of `run/programs`, in which a neighbour stands in the same group and goes on |
| a program that gets all variables, or has no limit | the contract of `run/programs`: one prints the names of its variables, one never ends |
| a command that starts a worker for a job on a copy, past the receiver | a test in which such a job is handed in and its command starts none |
| the command sent as a `Variable` | a world whose words hold `=`, quotes and spaces: `run/programs` gets the same list |
| a worker that reports only when the job prints | a world with a silent job that is withdrawn |
| a call whose `LARGEST` nobody looks at | a world that sends one byte too many in each call |
| a receiver that ends programs of the person beside those of a run | the contract of `run/starts`, in which one of them goes on |
| a check that says yes to every text | a table of bad texts, tried on every check in `texts.ts` |
| a number of `computers.json` fixed in the domain | a test for each field of `computers.json`: a world ends otherwise when it changes |

Two more things need a person or a real computer:

- **A real name.** `nobody-real` knows shapes. The name of a person, a computer or a client is a word like any other, and a list of such words would publish them. So a person reads for that before a push.
- **Whether a real side was tried at all.** A release needs one run on each system with every side real.

---

## 17. Files that come from elsewhere

Some files are not written for this repository. They come into `today/` as they are, in one commit without their history, once no real name is left in them. Their type is `old-code`. They break most of this page, so only three rules hold for them: `english-only`, `nobody-real` and `old-code-only-shrinks`.

The list in `.lawcheck/rules/lib/today.mjs` names each such file with the most lines it may have, and each change of the law makes it shorter. Old code may use new code, and never the other way round. When the list is empty, `today/`, the type and the rule go.

---

## 18. What a release has to show

The simulator cannot show these. Each needs a real computer with that system before a release says that it works there:

- **Days of work,** and a restart in the middle. Nothing of a job is left that is not told in part 6, and no program of the person was ended.
- **A receiver and a queue that begin by themselves,** on Linux before anybody signs in.
- **A newer queue that is not ready,** and the way back to the one before.
- **The way back to the version before, while jobs run and wait.** The older one reads what the newer one wrote. From 0.7.6 to an older one this does not hold for files that lie together on the shelf: the older one does not find them, the queue waits for them, and the job never ends. So that way is only for when no job runs and none waits for its result. Nobody lays back an older copy of the state, because its jobs would run a second time.
- **A Mac:** its graphics card, sleep and a closed lid, Rosetta, a test that opens a window, an update of macOS. A worker started by launchd, whose errors go to a log and not into the passage. What a job gave to launchd. The keychain, which `--here` reaches and no other job.
- **SQLite under a Mac that sleeps in the middle of a move.**
- **Computers that share a processor, while the queue is silent.**
