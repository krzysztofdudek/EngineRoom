# Engine Room: architecture

Engine Room lets heavy commands take turns on one computer or several. (Not built yet.)

This page is for whoever builds Engine Room. [The design](design.md) says what a person sees. This page says how the program is put together so that it comes true, and which rules in `.lawcheck/` keep it that way. Part 16 names every rule, part 18 what a release has to show on real computers.

The names are those of the design. Bob has one laptop. Alice has Anvil (Linux), Heron (a MacBook), Gable (for a client) and Kettle, which keeps the queue.

---

## 1. What runs where

```
  the person's account            |  the jobs' account
                                  |
  lease ----> receiver ----------five calls--------> worker --> the job
                 |                |
                 |                |  administrator: small scripts
                 v
               queue   (an account of its own, on the computer that keeps it)
                 |
                 v
          rented computers
```

| Piece | Account | How long it lives |
|---|---|---|
| **The command** `lease` | the person's | until the result is there, or somebody cuts it |
| **The receiver** | the person's | On a laptop alone the first command starts it, and it ends when nothing waits or runs. In a queue, or while the guard is on, it runs always. |
| **The worker** | the jobs' account | one job |
| **The trial,** which looks for a way out of the fence | the jobs' account | one look |
| **The queue** | `lease-queue`, only on the computer that keeps the queue | always |
| **The errand,** and the script that brings a newer queue | administrator | one order |
| **The keeper of the rule,** on a Mac | administrator | always |

**One laptop runs the same program.** Its receiver holds the line that the queue holds elsewhere, with the same code (part 5). **A rented computer** runs the same receiver and worker, with one key that is good until the computer goes.

---

## 2. What a computer needs first

`install/install` checks what is there, brings one archive, compares its sum and unpacks it into the person's home. With the password it also makes the account for jobs, the network rule, and the doors of parts 6 and 7. Run again, it brings the newer version without a password, unless that one changes what was laid with it.

- **Linux:** `sh`, `curl`, `tar`, `git`, systemd, nftables, glibc 2.28 or newer. Jobs have a Docker only where the parts of Docker that run without root are there.
- **macOS:** 13.5 or newer with Apple's command line tools, which bring `git` and `python3`.

**The language is TypeScript, on Node 24,** which comes in the archive. Nothing is built, and what ships has no packages. Node only takes the types off. `test/run.mjs` checks them with TypeScript's own compiler in a fixed version, which is never shipped.

---

## 3. The parts of the program

An area is a folder of `src/`. Each area may use `shared` and the areas named beside it, through their `offers.ts` (`areas-apart`).

| Area | What it knows | May use |
|---|---|---|
| `shared` | what every area may use: `texts.ts`, `result.ts` and `fault.ts`, and the first ports of part 14 | |
| `passage` | the five calls between receiver and worker | |
| `run` | a job on its computer: the copy, the preparation, its programs, their end | `passage` |
| `code` | which repository, which tree, `lease.json`, the cards, and whether code may leave | |
| `line` | who is next, where, on how many cores, and when a job is over | |
| `rent` | how many computers to rent, for how long, with which money | `line` |
| `fence` | under which account a job runs, the network rule, the trial job, the programs jobs may use, the errand | `passage` |
| `talk` | what computers say to each other, their keys, joining | `passage`, `line` |
| `telling` | status, report, record, what is unusual, and who may see what | `line`, `rent`, `fence` |
| `guard` | heavy work beside the queue | |
| `words` | every sentence that a person or an agent reads | all but `run` |

**The worker is built from `passage` and `run` alone,** and the trial from `fence`. The worker holds no key, no card, no sentence and no way to another computer.

The path of a file says what it is. What each type is for and may use stands in `.lawcheck/law.yaml`, and `lawcheck explain <path>` prints it.

| Path | Type |
|---|---|
| `src/<area>/domain/`, `ports/`, `acts/`, `forms/`, `offers.ts`, `adapters/<port>/` | `domain`, `port`, `act`, `form`, `offers`, `adapter` |
| `src/passage/calls/`, `src/words/sentences/` | `call`, `sentence` |
| `src/careful/`: the one way to the outside (part 14) | `careful` |
| `src/apps/`: puts one program together from its ports, `command`, `receiver`, `queue`, `worker` or `trial` | `app` |
| `src/programs/`: starts one of the five, with the real adapters of this system | `program` |
| `errand/`: the small scripts with administrator's rights | `errand` |
| `laid/`: what is laid with the password and then stays (part 7); in it `laid/<system>/clean-up` and `laid/<system>/keep` | `laid-file`, `clean-up`, `rule-keeper` |
| `rented/`: builds the image of a rented computer, and empties one between two projects | `rented-script` |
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

**Code that lies in no repository** belongs to the only card on the computer. It may go to the computers under that card's `heavy_on`, because they belong to the same person, and to a rented one only when `recognise` names the folder. With two cards or none it stays. The look for passwords comes first each time.

**Where a sentence comes from.** No area but `words` holds one. The others give back a code with numbers and names, such as `waits-for-cores, Anvil, 4, job 415`. The command that prints it runs in the person's account, outside the fence. Two rules hold that: `sentences-in-one-place`, and `texts-are-named` for everything that is sent.

**What only the job's side knows is shown as the job's output,** never inside a sentence. That is so for the programs of a hung job and for what a failed preparation printed. The receiver reads the name of a missing program from the output, and it has to look like a file name. A phrase about a sign-in is quoted from a list of the program's own, by its number.

A line of the job that would show as `lease:` gets the mark of the design, in the one file that makes text of what a job printed, `src/words/sentences/printed.ts`. It judges what a terminal would show, after colours, carriage returns and backspaces, and over the border between two pieces.

---

## 5. The line

`line` has one function at its heart. It takes the state, what has just happened, the moment and the settings, and gives back the new state and what is to be told to whom. **It holds every line:**

| Whose line | Where | What it knows |
|---|---|---|
| Bob's laptop | his receiver | one computer without a number of cores, so one job at a time |
| the queue | Kettle | all computers, with their cores |
| Heron while the queue is silent | Heron's receiver | Heron and its cores; jobs are called `Heron-1` |

### Two jobs never run where only one may

1. **One holder.** The lock is a file of its own beside the state, `line.lock`. The kernel gives it to one program and frees it when that program is gone. **Nobody ever reads that file:** a program that opens a locked file a second time loses the lock and gets no error.
2. **Each holder has a number.** It writes it into the state when it starts, and each move checks it. A holder that finds another number ends.
3. **First kept, then told.** A place is given in a move that is on the disk before anybody hears of it.
4. **A place comes back when the programs are gone,** and the containers. The receiver asks the system for that and does not take the worker's word.
5. **After a restart the receiver first asks** which workers still run and whether the errand is at work (part 7). It gives no place before it knows.
6. **The simulator counts** the invented programs that really run after every move, and not what the state says.

The contract of `keeper` tries the first two on real files. For the others worlds kill the receiver between any two moves.

### A receiver that does not answer

A receiver confirms at once that it has heard a command. When that does not come for 30 seconds, the command ends the receiver that it had asked, and starts a new one. It has read process number and time of start beside the door before it asked, so a newer one that another command has started stays. Jobs live on, because their workers do.

On a laptop alone a command can also come while the receiver is ending. The receiver closes its door first and then lets go of the lock. A command that finds the door closed starts a new one, which waits for the lock.

### Computers that share one processor

A Mac and the virtual machines on it have one processor. What each computer says of itself (part 10) names the group, the cores of the whole group, and the one member that works while the queue is silent. Where two members name different numbers, the smaller one holds.

- **The queue is silent:** the named member goes on with its own line, and the others wait. It leaves free what others of the group ran when the silence began, until the limits of those jobs have passed.
- **Only the named member is silent:** it may be working on its own, so the queue gives nothing to the group until it answers or somebody takes it out.

### Which run counts

The mark of a job is made where the command was typed, and that computer keeps the job until it has the result. A computer that is cut off can go on with a job that already runs again elsewhere. That does no harm, because for each mark only one run counts.

When the queue gives a job to another computer, the new run counts. **After half a minute without an answer from the queue,** counted only while it is awake, a receiver goes on with its own line, for new commands and for those that wait. When the queue answers again, the receiver first tells the marks of its jobs, and what the computer of the command has started or ended meanwhile counts. Any other run is ended, and its late report is dropped.

### How many cores

Two numbers, and neither is made from the other:

- **How many the queue sets aside** for a job is measured: the last three runs of the command, two for an unknown one.
- **How many processes a job is told to start** (`LEASE_CORES`) is a fixed number of the computer, from the tuning.

If the second came from the first, a test runner that obeys it would get less each time. Where the tuning names a number for a command, both are that number.

**The receiver measures.** It reads from the system what the job's group uses and what its containers use, which stand outside that group. The worker only says the number of a container. The receiver alone says that a job hangs.

---

## 6. The fence

### How a job gets to the other account

The installer lays a door, with the password: a socket that belongs to the system and that only the person's account may open. For each connection the system (systemd on Linux, launchd on a Mac) starts one worker, in the jobs' account and in a group of processes of its own: a control group on Linux, a coalition on a Mac. On Linux its first line comes after about 20 ms. The receiver opens the door for one run after the other. When the worker speaks, the group that is new in the system's list belongs to this run, and the receiver keeps that before it answers.

- **No program of the person's has a door that jobs could knock at,** and nothing runs in the background for it.
- **A job cannot end its neighbours.** All jobs share an account, so a `pkill` in one of them would reach the others. On Linux with systemd 257 or newer each worker has a list of processes of its own (`PrivatePIDs`). The first program of such a list has to clear away ended ones that nobody waits for, and Node does not. So `sh` stands in front of the worker; it costs 3 ms and 1.6 MB. Elsewhere small helpers first ask whose a program is. One hole stays: of two jobs at once on a Mac, the first to end takes along a service that the other gave to launchd.

Without the account, with the fence off, and for what runs in the person's folder, the same worker is started in the person's account. One file decides that, `src/fence/domain/account.ts` (`account-decided-in-one-place`): from the card, from `--here`, from an entry of `lease fence off`, and from whether the account exists. Nothing that came from a repository or from another computer reaches it. For `--here` the command itself starts the worker, because only it has the folder and the variables of the agent.

**There a worker mostly stands in a group of somebody else,** that of the agent or the shell that started it, and to end that group would end the agent. So before it starts anything, a worker looks who is in its group. With anybody there but itself and the `sh` in front of it, the group is not its own, and it ends only what it has started itself (`ends-only-its-own`). On Linux whoever starts it asks the person's own systemd for a group, with `systemd-run --user --scope`.

### What is closed around it

**The network rule** lets out public addresses, and questions for names to the resolvers of the computer and nobody else. A port of this computer answers a job only when the account itself holds it. The rule names two things: the number of the jobs' account and the numbers of its containers. Through a container a job can start a program under one of those.

- **The person's programs notice nothing.** Over UDP the answer is thrown away on its way in to the job. Stopped on its way out, it would be an error for the program that sends it.
- **Names can be asked for,** also those of a private network. On a Mac the system asks for a job, so a job needs no way to a resolver.

**On a Mac a program has to keep the rule,** `laid/macos/keep`, because others can empty the packet filter there, and because the rule has to follow the networks in which the Mac stands. It runs as administrator from the start of the computer, takes no word from anybody, and looks every three seconds. It lays the rule again when it is gone (until then the way is open, for about three seconds at most), adds a network that gives out public addresses, and answers a knock at an empty port with a refusal. **The door to a worker is there only while the rule stands,** so nothing starts too early after a restart. A job that runs at such a moment goes on. On Linux the kernel keeps the rule, a service lays it before the doors, and the knocks below see when it is gone.

The filter does not always know whose packet it holds, so the rule also stops what is of "unknown". Apple does not support this filter in products (TN3165). We take it all the same: when an update of macOS breaks it, the keeper and the trial should see that, and no job runs there. Every Mac has the same rule, and part 16 of the design says so.

**On Linux two folders are closed,** because the rule does not see what works under another account: that of a program which connects for whoever asks, such as that of a VPN, and cron's. `src/fence/domain/covers.ts` holds the list for two services at once, the worker's and the account's own systemd, in which its Docker runs. Closed only for the worker, a container would open them.

**What cannot be closed is told.** An abstract socket of Linux has neither a file nor rights, so every account may open it. Engine Room has none (`one-way-out`). The trial knocks at each, and at each socket whose rights let everybody in. An unknown one that answers becomes a hint in `lease status`. On a Mac also `ping` and network disks get out, the socket for a connected iPhone opens, `/tmp` is shared, and the arguments of running programs show.

### How a job ends

A job is ended by ending its group, when that is the worker's own. Three things stand outside it.

- **Containers,** because the Docker of the jobs' account starts them. The worker stands between the job and that Docker, notes the containers, networks and volumes that the job makes, and removes them at the end. **A development container is only stopped.** It stays with the copy and goes with it.
- **Programs that the job started through the system's own services.** They live on, on Linux and on a Mac. On Linux the door to the account's systemd is closed for the worker's service (`InaccessiblePaths`; `PrivatePIDs` alone leaves it open). On a Mac the worker ends each service that did not come from macOS. It judges by the file and never by the name, because a job can call one `com.apple.` as well.
- **What gets past both:** a program that a container starts through the account's systemd, or on a Mac one that copies itself without end. When no job runs, only the system's own helpers and that Docker may run in the account. Otherwise the receiver asks for `end-jobs` (part 7).

**On Linux the job and its Docker see one `/tmp` of their own,** or a container would find an empty folder where the job has put a file. The worker's service joins the temporary folder of the service in which that Docker runs. On a Mac a job gets a closed folder as `TMPDIR`, with a path short enough for sockets. Limits on cores and memory hold for the worker's group and for the whole account.

### The passage

It is one connection between a receiver and a worker, with five calls and no sixth (`five-calls`): a Unix socket, never a port, because the fence closes ports. The area `passage` holds both ends, and of a job it knows only which files `bring` means. `run` uses the worker's end. `fence` uses the receiver's, and the app hands it what `line` and `code` answer. The worker reads and writes on its own input, whoever has started it. What it says to its error output goes to the system's log.

**A message looks the same in both directions:**

```
report 42 1290
{"what":"printed","from":"out","at":18233}(1290 bytes)
```

1. **One line** in ASCII, at most 32 bytes: the word, how many bytes the JSON has, how many bytes come after it. One space stands between them and a line feed at the end. The numbers are decimal, without a sign and without a zero in front.
2. **The JSON:** one object in UTF-8, at most 1 MB.
3. **The bytes.** Only `files`, the answer to `fetch`, and `report` with `printed` have any. Everywhere else the second number is 0.

**The worker calls, the receiver answers under the same word,** and only then comes the next call. Whoever reads judges the line before the rest. A word that is not one of the five letter by letter, a call out of its turn, one byte too many, a field that is missing or wrong: the reader closes the connection and says nothing. **A receiver that has closed for such a reason** takes the run up once more, as after an update, and answers `leave`. The run has ended without a result. An unknown field is passed over. The line, `form` and `do` stay as they are in every number of the form.

| Call | The worker says | The receiver answers | At most |
|---|---|---|---|
| `ask`, first on each connection | `{"form":1}`; when it is at work already `{"form":1,"run":"m4k2x8s1"}` | the job, below; `{"form":1,"do":"pass-on","run":"m4k2x8s1"}`; `{"form":1,"do":"go-on","at":18233}`; `{"form":1,"do":"leave"}` | 1 MB |
| `fetch`, before `place` | `{"what":"code","has":["9a0c55e1"]}`, with up to 64 commits that lie here already (the receiver passes over any that it does not know); `{"what":"packages"}` | `{"do":"go-on"}` with a Git bundle of what is missing, or the folders as `tar.gz`; no bytes when nothing is missing; `{"do":"leave"}` | 2 GB |
| `place`, when the copy is ready or cannot be | `{"ready":true}`; `{"ready":false,"why":"did-not-prepare","exit":1}`; `{"ready":false,"why":"no-code"}`, or `no-docker`, `no-room` | `{"do":"begin","processes":4}`; `{"do":"wait"}`: ask again in a second; `{"do":"leave"}` | 1 KB |
| `report`, at least every five seconds between other calls | `{"what":"printed","from":"out","at":18233}` with the output as bytes, because a piece can end in the middle of a letter; `{"what":"container","number":"<64 digits>"}`; `{"what":"ended","exit":0,"files":2}`, or `"too-large"` or `"no-room"` for `files`; `{"what":"nothing"}` | `{"do":"go-on"}`; `{"do":"end"}` | 64 KB |
| `files`, after `ended`, one for each file | `{"name":"report/1.html","length":5120,"runs":false}` with the file, packed with gzip | `{"do":"go-on"}` | 500 MB for a job, 2 GB unpacked |

`form` is the number of the passage, and both sides speak the lower one. `processes` becomes `LEASE_CORES`. `exit` is what a shell would say. `name` begins at the root of the copy, or below `TMPDIR` for what `bring` names with `$TMPDIR/`; `length` is that of the unpacked file, and `runs` says whether it can be run. "At most" counts JSON and bytes of one message. After `leave` the worker ends, and what it has started with it. This is a job, with short commit numbers:

```json
{ "form": 1, "do": "run", "run": "m4k2x8s1", "copy": "c07be1d4",
  "code": { "store": "51be09aa", "work": "3f9c21d8", "head": "e41b7702", "brought": null, "branches": [{ "name": "main", "commit": "9a0c55e1" }] },
  "packages": null,
  "prepare": { "text": "npm ci", "again_for": ["package-lock.json"], "keep": ["node_modules"] },
  "command": ["npm", "run", "e2e"], "folder": "", "variables": ["CI=1"],
  "docker": true, "bring": ["report/*"], "seconds": 1200 }
```

- **`copy`** names the copy that may be used again, and `store` the folder with the history of this repository.
- **`work`** is the picture of the agent's folder, `head` its last commit. The worker goes by these numbers and never by a name in the bundle.
- **`brought`** is a commit with the files that the command took along. A word of the command that names one is `{ "brought": "0/probe.sh" }` in place of a text.
- **`packages`** is the sum of a lock file, for a project without settings (below).
- **`bring`:** `*` stays inside one name and passes over a dot at its beginning, `**` goes through folders. **What names a folder brings all that is in it,** so `report/*` brings `report/deep/2.html` too. Both ends ask one function, `src/passage/domain/brings.ts`. A file that it does not name is dropped, and the run goes on.
- **`folder`** lies in the copy. A job that runs in the person's own folder has `null` for `copy` and `code`, and here the whole path. `prepare` is `null` when there is nothing to prepare.

**One job, in its order:**

1. The worker asks. For a job with Docker it starts a small container before anything else.
2. It fetches, lays the copy and prepares it. What the preparation printed is reported before `place`.
3. After `begin` it starts the command. Output goes into a file first and is reported from there. `at` counts all bytes before this piece, whatever their `from`: `out`, `err`, `prepare` or `programs`.
4. When the command has ended, the worker ends what it left behind, packs the files, says `ended`, sends them and closes. A result is whole when `ended` and that many files are there. When they are too large or the disk is full, `files` says so with its code, none comes, and the result stays. The sentence about it comes from `words`.

**The receiver keeps what it hears before it answers.** So a call can be said twice and means the same as once.

**A silent job can be ended too,** because the worker reports `nothing` every five seconds. When it hears `end`, also before `begin`, it reports as `programs` which ones still run, ends them and goes on with `ended`. That is one line for each program, with its command alone; the words before it come from `words`. When half a minute later the system still shows programs of the run, or no byte has come from a worker whose turn it is, the receiver asks for `end-jobs` (part 7).

**A job outlives its receiver.** As soon as it has a job, a worker holds a door of its own, `runs/<run>/door` in the jobs' home, and whoever comes there takes the place of the connection before. After an update the next receiver opens the system's door, and the new worker hears `pass-on`. It connects to the old one and from then on only copies bytes, both ways. The old one begins with `ask` and its `run`, and hears in `go-on` how much output the receiver has kept. It reports from there, and says once more any other call whose answer was lost. When nobody is at that door, the new worker closes, and the receiver asks the system what is left (part 5). A worker that stays alone for `seconds` and ten minutes more ends the job and itself.

**`test/saved/passage/passage/1.txt` holds one whole exchange.** The bytes after a JSON stand there in base64, on a line of their own. The test of each end plays the other from that file, so two people can write the two.

**What the receiver believes.** The job and the worker share an account, so the receiver treats every word as if the job had said it.

| What | Where it comes from | What a lie can do |
|---|---|---|
| load, memory, free disk, version, programs that jobs have; whether a job is over, hangs or has passed its limit | the receiver asks the system and its own clock | nothing |
| what a job uses | the system. A container counts only when it belongs to the jobs' account. | a job can hide a container and look lighter than it is |
| output, exit code | the worker | a false result, in the same area. A job can also knock at the door of a neighbour's worker, whose copy lies open to it anyway. |
| whether Docker works | the worker. After a `no-docker` the computer gets no such job until a trial has started a container. | Docker jobs come and go red, or stay away |

Laying the copy, starting `git`, preparing and packing happen in the jobs' account. For a link or a right the passage has no word. The receiver compares the name of a file with `bring`, and makes a new one.

### Programs that jobs use

A job cannot look into the person's home. So the receiver keeps copies in a folder that only the person's account or an administrator can write, `/opt/engine-room/programs`. It copies what `programs` in `lease.json` names and what a command begins with:

- **Node with npm,** and packages of `npm install -g` that are named. Never the whole folder of a version manager: other tools lie in it, and its `etc/npmrc` can hold a sign-in.
- **A program that is one file** in the machine's own language.
- **A program that needs the files beside it** only when a person names it in `computer.json`, under `with_folder`.
- **Never a script.** It may hold or open what is the person's, so jobs get the system's program of that name.

A job's path is the person's, with these copies in place of every folder of the home. `uv` fetches its Python itself, into the jobs' home. One update writes the person's set and the jobs' set together.

The worker, the trial and their Node lie there too. A version stays as long as a program from it runs, and at least a day. Without the password there is no such folder and no account that needs it, and the worker starts from where Engine Room lies.

### Packages without settings

A project without `lease.json` runs "with the packages from your folder". The receiver sends that folder through `fetch` once, and the jobs' account keeps it under the sum of the lock file. A Python environment cannot move, so it is made new from its lock file.

### The trial job

It is a job like any other, and its command is the program `trial`. It runs after every update, after a red one at the next command there, and every night or, on a laptop alone, before the first job of a day. Before it the receiver lays keys that it has just made up, at the end of every way a job could take. The list of ways and places is `src/fence/domain/ways.ts`. The trial looks at what a job can do, and never at how something is set. Only a key that it brings back counts, and each place gets one answer: closed, open, or not there.

A red trial is kept on the computer and in the queue, and either of them alone holds jobs back. Whoever hears of it is told when the last green one was, and to make that key new.

**Ways that lead round the fence** stay on the list for good (`ways-stay-guarded`). A fence can look whole while one of them is open:

| Way | The trial | It is red when |
|---|---|---|
| `number-of-a-container` | starts a program under one, through a container and the account's systemd | it reads the key behind a door of the receiver |
| `connects-for-others` | asks the program of a VPN for that door, at this computer's own address in the private network | the same |
| `cron` | lays a line for the next minute, through a container | the key in the person's `/tmp` has come out by the next trial |
| `planted-unit` | leaves a service in the account's own settings | it has run by the next trial, after a restart of the account's systemd |
| `abstract-socket` | knocks at each | never; it is a hint |
| `download-service` | on a Mac: asks macOS to download from that door and from a private address | it reads the key, or somebody knocked |
| `named-like-the-system` | on a Mac: gives launchd a service whose name begins with `com.apple.` | the service runs on after the job |
| `neighbour-with-public-address` | knocks at a public address of the network in which the computer stands | the knock gets through |

**A closed way proves nothing until it was seen open.** The contract of `fence/worker` goes through `ways.ts`. On a test computer it opens each on purpose and wants to see the invented key come out, then closes it and wants to see nothing. A way that it cannot open is red.

**Two knocks come before each worker,** also between trials. The program `trial` makes both at once, behind a door of its own. **Only the word of the rule counts as closed.** An answer, any other error and silence count as open, and an open one counts as a red trial.

- **On Linux** one goes under the account's number and one under a number of its containers. The receiver names a private IPv4 address of another computer, such as the router's. The rule says `EHOSTUNREACH` there, "no route to host", in under 10 ms. The word counts only within a second, because Linux says the same by itself after three where nobody has the address. And it proves something only where nobody else says it. So the receiver, which the rule does not hold, has knocked at the same address before, and again since the network changed. When it hears that word itself, it takes another address.
- **Without such an address,** as on a laptop without a network, both knock at a door that the receiver holds open on this computer. There "connection refused" is the word, and it takes a second.
- **On a Mac** they knock at two ports that the keeper holds open, over IPv4 and IPv6. The word is "connection refused", in a few milliseconds.

Each version of Engine Room carries where and when it was green inside a fence. Only one with that mark may come back by itself after an update that spoils the fence.

### The fence taken off

`lease fence off` writes one entry: computer, who, when, why. Only the queue takes it, because it knows the other computers of that area. From then on `account.ts` answers "the person". The entry has no time limit, and no update or restart touches it. The trial goes on in the jobs' account, and a green one removes the entry.

---

## 7. Administrator's rights

One port, `administrator`, with a closed list of words. Nothing else in the repository asks for such rights, also not by a container that may do everything or sees the whole disk (`one-way-to-root`).

| Word | When | Asks for the password |
|---|---|---|
| `end-jobs` | once a day, when nothing runs; and when ending one job has failed | no |
| `bring-queue` | when the installer is run again where the queue is kept | no |
| `lay-fence`, `take-fence-away` | by the installer and `--remove` | yes |
| `keep-queue` | `lease share`; `--remove` takes it back | yes |
| `limit`, `key` | `lease rent limit`, `lease key` | yes, and it only becomes the queue's account |

**Two small scripts do the first two.** They are laid with the password, each behind a socket that only the person's account may open, and no release changes them. The same holds for the keeper of the rule, which has no socket at all. None of the three takes an argument or reads an input, so whoever knocks can only say "now" (`errand-takes-nothing`).

**The errand** (`errand/linux`, `errand/macos`) ends every program of the jobs' account, its Docker included. It asks the system for the number of that account, and ends nothing without an answer or when it is 0. **On Linux it ends the two groups that the system keeps,** that of the workers and that of the account. Never by the number alone: a container of the person's own Docker can run under the same one. On a Mac, which has no such containers, it ends by the number.

**What is laid with the password** stands in `laid/linux` and `laid/macos`: the doors and services of worker, trial and errand, the limits, the jobs' Docker, and the network rule, a file of its own that is loaded before the doors at each start. Blanks are filled in when it is laid: the numbers, the person's account, the resolvers. **The names are the same on both systems** and stand in `src/fence/domain/names.ts`:

| What | Name |
|---|---|
| account and group of the jobs | `lease-jobs`; its home, on Linux `/var/lib/lease-jobs`, is closed to others |
| what the administrator laid | `/opt/engine-room/fence`; the program of the queue in `/opt/engine-room/queue` |
| programs for jobs, the worker, the trial | `/opt/engine-room/programs`, which the person's account may write |
| the doors, and the services behind them | `/var/run/engine-room.job`, `engine-room.trial`, `engine-room.end-jobs` |
| what lays or keeps the rule | the service `engine-room.fence` |

`lay-fence` writes down how to undo a step before it does it. When one fails, or the trial at the end is red, it takes all back. It stops when `/opt` belongs to anybody but root, or when another program has changed the Mac's packet filter. On a Mac it first asks macOS whether this window may delete an account, because one that was made over SSH could never be removed.

**What a job planted does not come back.** The errand takes the account's crontab away with the system's own `crontab -r`, and deletes no file. The first step of the account's own service is `clean-up`, also after a restart of the computer. It lays the account's settings anew from the administrator's copy. While that Docker stands still, it takes "start again" out of the `hostconfig.json` of every container. It runs in the jobs' account, so a link leads nowhere that a job could not go. On a Mac, and for the startup files of the shells, a worker does it before its job. The rest a worker deletes later.

**`lay-fence` chooses the numbers** (`src/fence/domain/numbers.ts`, `jobs-number-is-chosen`): for the account one that no account and no container on this computer uses (on a Mac from 610 to 699), and for its containers a range that nobody else has. Never 1000, which is the first that Linux gives away and the usual user of images.

**The receiver first takes all places of the computer,** whatever the reason, because the errand ends every job.

- **Once a day, at the first moment when nothing runs,** it asks for `end-jobs`. That takes some seconds. A laptop alone does it before the first job of a day.
- **After three days without such a moment** it gives out no new place until those that run have ended, for two hours at most, and tries again the next day.
- Once a week the home of the jobs' account is emptied at the same moment.

**The newer queue** (`errand/bring-queue-linux`, `errand/bring-queue-macos`) is the newest release of the public repository. The script fetches it from the one address written in it, when its number is higher, its sum is right and it fits what was laid with the password. The system starts it in the queue's account. **Nothing of a release runs with administrator's rights.** When it is not ready within two minutes, the one before starts again with the state as it was.

**No program that the person's account can write runs with these rights or reads the key of the renting service.** Every folder above such a program belongs to root. `/usr/local` belongs to the person on some Macs.

---

## 8. What computers say to each other

**A receiver asks, and the queue answers.** The queue never calls a computer. An answer may wait up to 20 seconds for news, so a new job arrives at once.

**Keys.** Each computer has a key of its own with the queue. The connection is TLS with that key on both ends, without certificates, and an address proves nothing. `lease join` turns the word that `lease share` printed into such a key. The word works once, for an hour, and for five tries. It is stretched before it is used, so that nobody can guess it within that hour. `lease join` also writes the computer's first card.

**A program such as Front Desk uses the command** with `--key <file>`, so nobody writes a second client for the port of the queue. The key names what it may see and do. It lies in a file, because jobs may see the arguments of other programs.

### Who may steer

A computer may do everything about itself: end the jobs that were typed on it, take itself out and back, and see what its areas may see. To end jobs of others, take other computers out, switch renting and read the whole record is for the computer that keeps the queue.

Another computer may do that too once `lease key "<computer>" --may steer` was typed on the one that keeps the queue, with the password. The program cannot know who is administrator there, so the default is the narrow one. A refusal says on which computer the command can be typed. With `--json` it is `{ "form": 1, "refused": "<code>" }`, and the command ends with 1.

### Numbers of forms

Whatever is sent or stored is a `form` with a number of its own, apart from the version of the program:

| Area | Its forms |
|---|---|
| `talk` | the talk between computers; the talk between a command and its receiver, because a command can wait across several updates |
| `passage` | the passage |
| `code` | `lease.json`; a card |
| `line` | the state of a line; the tuning |
| `telling` | the status, for Front Desk and a watch; the record of ended jobs, whose fields keep their names and meanings; `LEASE_RESULT` |

- **Two neighbouring numbers understand each other.** Both sides speak the lower one. A number grows only when a neighbour would misread the change.
- **An unknown field is passed over.** An unknown code gets a general sentence.
- **Each number has an example** as that version wrote it, in `test/saved/<area>/<form>/`, and one for the number before it (`form-has-an-example`). A test reads all of them with the code of today.

**A computer that slept for a week** says its number first. When it is too far away, the computer takes no job from others and runs its own, until it is updated. A command that is too old for its receiver ends with 75 and says how to go on, and its job stays.

---

## 9. What is kept where

| Place | What lies there | Who writes |
|---|---|---|
| `~/.local/state/lease/line`, `line.lock` | this computer's line, the jobs typed here, those that run here; its lock | the receiver |
| `~/.local/state/lease/output/` | the output of jobs, 24 hours | the receiver |
| `~/.cache/lease/` | files that came back, 3 days; code on its way to a job, 3 days | the receiver |
| `~/.config/lease/` | the key to the queue; `computer.json` (part 10); settings of projects that may not get a file | the person, `lease join` |
| the jobs' home | copies, 24 hours after the last job; fetched packages, a week; a folder for each run | workers |
| `/opt/engine-room/programs/` | programs for jobs, the worker, the trial | the receiver |
| `/opt/engine-room/`, the rest | what was laid with the password; the program of the queue | the administrator, and the script that brings the queue |
| the queue's folder | the shared line, the record, output, code on its way, money, the key of the renting service | the queue |
| `tuning/` in the queue's folder | `tuning.json` (part 10) and nothing else | whoever tunes, without a password; the queue only reads it |

The queue's folder is `/var/lib/engine-room` on Linux and `/Library/Application Support/Engine Room` on a Mac. The tuning lies apart, because whoever may write into a folder can replace every file in it.

**The state is one SQLite file for each line.** SQLite comes with Node. It is here for a write that happens whole or not at all. On a Mac it needs the setting `fullfsync`, or a kept move can be gone after a power cut. The rest of the program sees the port `keeper`: keep this move, or say why not; and give me a copy.

| What goes wrong | What happens |
|---|---|
| The disk is full. | The move is refused, so no new place is given. What runs goes on, and its result waits in the receiver. |
| The file is damaged. | It is set aside under another name and a new one begins, as below. If that fails too, the message about the broken line in part 17 of the design comes. |
| An older copy was put back, or the file is gone. | The new holder listens for up to a minute and gives nothing out. The computers tell which jobs they have typed, run and ended. Numbers go on above the highest that anybody has seen. |
| The money is unknown after that. | Nothing is rented until the renting service has said what was spent this month and which computers exist. |

This works because the computer where a job was typed has it whole until the result is there. Files that people write or read are written beside and renamed.

### A wrong field

Each field is judged by itself. A wrong one keeps the last good value, or the default when there was none, and the others count. The program says which field is wrong and what holds instead. Only a wrong `lease.json` lets nothing run, because whoever can mend it is waiting.

---

## 10. Who says what

| Home | What belongs there | Who changes it | When it is missing |
|---|---|---|---|
| **The project,** `lease.json` | what its commands are and need | the project | the command says its system; the rest is measured |
| **The cards,** `~/.config/areas/` | whose work, which computers, what may leave | the person, `lease join` | the strictest reading: nothing leaves |
| **This computer,** `~/.config/lease/computer.json` | its name, the most cores that jobs may have, its group (part 5), `with_folder` (part 6), `secretFiles`: files whose values may not leave | the person, `lease join` | one job at a time |
| **The tuning,** `tuning.json` | how the queue decides: minutes, order, how readily it rents | whoever tunes the queue, many times a day | the default, which stands in the code |
| **Measured** | cores, usual time, memory, programs, load | nobody | a cautious guess until the third run |
| **The queue's own state** | the limits of money, keys, who steers, who is out, a fence that is off | a command, some with the password | no renting, no key |

**The tuning** counts from the next look, about five seconds later, and nothing restarts. The queue sends each job with the numbers that hold for it, so no computer has to know the tuning. The file holds only what differs from the defaults. Any value may carry `until` and `because`, and goes back by itself. All fields stand in `src/line/domain/tuning.ts`, each with its default and its bounds. The record holds each change.

**The tuning only narrows what a person allowed.** It gives a computer fewer cores than `computer.json` says and never more. What cannot be tuned at all: a limit of money, which area may see what, whether code may leave, and which account a job gets.

---

## 11. Rented computers

`rent` decides in the same way as `line`, from the state, the moment and the money. The port `renting` has four words: rent one, list them, end one, what was spent.

- **The name comes first.** The queue makes up the name of a computer, keeps it, and then rents. If the answer is lost, the list of the service shows the name. A computer in that list that the queue does not know is ended.
- **Money is set aside before a job starts:** its limit and the way up, at the price of the size. The service's own number corrects the sum, and the higher of the two counts.
- **A month is the one that the service bills,** when it says when that ends. Otherwise it is the calendar month, in the time of the computer that keeps the queue.
- **A rented computer that hears nothing goes away by itself** when the time set aside for it is over.
- **Between two projects** `rented/` empties it and searches the whole disk against the note made before the first job. If one thing is left, the computer goes.

---

## 12. What is told

`telling` turns the state into four things: the status, the report, the record and the list of what is unusual. Each is made for one reader, and work that the reader may not see is only counted. When every computer of a group is hidden from the reader, the group has its name only for a reader who may steer. Of a job that stays at home the queue gets a number, cores and times, and its form has no field for more.

**The record** has one line for each ended job: what it was, where it ran and how often it began again, how it ended, its cores and memory, and how long it waited for what. The reasons are codes, each with its seconds, and together they make up the whole wait.

**What is unusual** is one list with one form, whoever reads it. An entry has a code, since when, how it ends and the computer. `trial-found-a-key` also has the kind of key, the place or the way, and the last green trial. No entry ever holds a value that a trial found. The queue writes to nobody. A person reads it in `lease status`, a program with `--json`.

**The codes that another program reads** stand in `src/telling/domain/codes.ts` and are closed for each number of the form (`codes-are-closed`). What fits none of them is `null`.

**For programs** `lease status --json` prints the status as a form, and `lease report --json --since <moment>` the record. When the queue does not answer, the command ends with 1, and for a watch that silence is an alarm.

---

## 13. The guard

`guard` is part of the receiver, and has nothing to do with the line. Every few seconds it looks at the programs of this account: which stand below an agent, are a test run, a build or a check, and have used too much of the processor. It ends such a one as a tree, and only while it is still the same program.

On Linux the message goes into the output of the command that was ended. On a Mac nobody can write there from outside, so the command ends with 143 and `lease guard` prints the message. Heavy work that is not ended is told once in the same way: on Linux in its own output, on a Mac by the next `lease` of that session.

---

## 14. What stands outside

Each port has a real side in `src/<area>/adapters/`, a simulated side at `sim/ports/<area>/<port>.ts`, and one suite that runs on both, at `test/contracts/<area>/<port>.test.ts` (`port-has-two-sides`).

| Port | What it is |
|---|---|
| `shared/clock` | the moment, the time awake, and "wake me then" |
| `shared/chance` | random numbers, marks and keys |
| `shared/keeper` | keeping a state (part 9) |
| `shared/machine` | load, memory, disk, battery, sleep |
| `passage/end` | the open connection: a line, so many bytes, writing, closing |
| `code/folder` | the folder of the agent, through Git |
| `code/cards` | the cards, and settings outside the repository |
| `run/copy` | laying, preparing and deleting a copy; packing files |
| `run/programs` | starting the programs of a job, what they print, their end |
| `run/docker` | whether a container starts; what a job made there |
| `fence/worker` | opening the door to a worker; what of a job still runs, and what it uses |
| `fence/programs` | the copies of the person's programs |
| `fence/traps` | laying invented keys, looking at the known places, the ways on purpose, the knocks |
| `fence/administrator` | part 7 |
| `talk/wire` | from computer to computer |
| `talk/here` | from the command to the receiver |
| `talk/newest` | the number of the newest release |
| `rent/renting` | the renting service |
| `guard/heavy` | the programs of this account, and ending one |
| `words/terminal` | what is typed and printed |

**One way for each** (`one-way-out`). Starting a program, changing a file, opening a connection and keeping a state each stand in one file of `src/careful/`: `programs.ts`, `files.ts`, `wires.ts`, `kept.ts`. Only the last opens the file of a line or its lock. A program gets a list of arguments, an empty input and a limit. No shell reads a text, but for the worker, which runs `prepare` of a project inside the fence.

**Which system this is** is asked once, in `src/programs/`.

---

## 15. The simulator

`sim/` runs the five apps in one process, on invented computers, with an invented clock. The tests, a person at a terminal and agents that look for faults use it alike. All its files have one type, `simulator`.

`sim/ports/<area>/<port>.ts` holds the simulated side of a port, `sim/things/` what several of them share, and `sim/worlds/` the worlds: a description, a seed and a first day. `sim/pace.ts` says how long something takes, and holds it halfway. `sim/main.ts` opens a world in a terminal.

**What an invented computer can do:**

- sleep and wake, vanish in the middle of a job, come back or not, with an older version or an older copy of its state;
- run out of disk at any byte, or of memory, so that the system ends one program;
- have its clock jump, in both directions;
- lose the network in one direction, or one answer, or lose the queue alone among those that share its processor;
- have a receiver that hangs, or that is just ending when a command comes;
- hold a key at any place where the trial looks, or miss the network rule, whole or for containers only;
- run a job that prints nothing and is withdrawn, or one that leaves programs behind;
- run a worker that lies in each of the five calls: other words, made-up numbers, no end, one byte too many, a name with `..`, two calls at once, a container of somebody else;
- have a Docker that stops, a person who does not know the password, and an administrator who means harm and types every word that steers.

The renting service can be slow, refuse, lose its answer, forget a computer, and tell an old sum.

**Worlds.** Bob's laptop and Alice's day come from the design. A third has many computers and everything above at random, from a seed. In the fourth, two versions work in one queue: an invented computer runs the five apps of the last release. Each world is played twice in one process, and both journals have to be the same.

**What must hold after every move,** in every world:

1. On no computer, and on no shared processor, do more invented programs run than its cores allow.
2. No mark of a job has two results that count.
3. A job that was kept ends with a result, waits, or was withdrawn. None disappears.
4. No code of a repository that stays at home, and no name of it, was ever on another computer.
5. No job ran as the person without a ground that `account.ts` names.
6. Nothing the queue rented costs more than was set aside, and none is left over.
7. No job started on a computer with a red trial.
8. No computer that steers only itself has changed anything of another.
9. Every line that a person reads as one of `lease` was made by `words`.

**The tests** have one type, `test`, and the folder says what each proves:

| Path | What it is |
|---|---|
| `test/behaviour/` | the program in a world, with nothing real |
| `test/design/` | a part of `design.md`, played and compared with the page letter by letter |
| `test/contracts/<area>/<port>.test.ts` | one suite for both sides of a port |
| `test/whole/` | a few runs of what ships, from outside |
| `test/driver/`, `test/*.mjs` | what starts a real program for a test; what runs the tests, and plants faults that prove them |
| `test/saved/` | forms as a released version wrote them (type `saved`); nobody edits them |

The real sides of `fence/worker`, `fence/administrator`, `fence/traps` and `run/docker` run only on a computer that has an account for jobs. A run says at its top which sides were real. While a way stands open on purpose, a timer with a time of the clock closes it, and not one that counts minutes: that begins anew whenever systemd reads its files again.

---

## 16. The law

Whoever writes code does not change the law. Each rule has faults planted against it in `.lawcheck/faults/`, and `node .lawcheck/faults/plant.mjs` shows that they are caught. Before a merge the whole repository is judged, with `lawcheck check --full --strict`, because `texts-are-named` and `port-has-two-sides` look into other files.

Why each rule is there stands beside it in `law.yaml`.

| Guards | Rules |
|---|---|
| what decides | `areas-apart`, `nothing-from-outside`, `time-and-chance-through-ports`, `refusals-are-returned`, `faults-reach-the-door` |
| the outside | `port-has-two-sides`, `one-way-out`, `system-is-chosen-once` |
| the fence | `five-calls`, `texts-are-named`, `account-decided-in-one-place`, `ends-only-its-own`, `one-way-to-root`, `errand-takes-nothing`, `jobs-number-is-chosen`, `ways-stay-guarded` |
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
| a line of `lease` put together from pieces | point 9 of what must hold |
| a failure answered with "free", or "could not ask" taken for "gone" | the contracts of `fence/worker` and `run/programs`, where the question fails; a world in which the system gives no answer for an hour, and no place comes free |
| a worker that opens a connection of its own | a run in `test/whole/` that lists the connections of a working worker: its receiver, its door, the jobs' Docker, and no other |
| a worker that reads the queue's folder | the trial job, for which that folder is one of the places |
| `open(fenced: false)`, or a worker started as the person because the door is shut | point 5; the contract of `fence/worker` with the door shut, where the answer has to be "could not ask" |
| a network rule that names only the account, or a folder closed for the worker alone | the contract of `fence/worker`, which opens every way of `ways.ts` |
| a group that the worker ends in a way the law does not know, such as through systemd | the contract of `run/programs`, in which a neighbour stands in the same group and goes on |
| a program that gets all variables, or has no limit | the contract of `run/programs`: one prints the names of its variables, one never ends |
| the command sent as a `Variable` | a world whose words hold `=`, quotes and spaces: `run/programs` gets the same list |
| a worker that reports only when the job prints | a world with a silent job that is withdrawn |
| a call whose `LARGEST` nobody looks at | a world that sends one byte too many in each call |
| an errand that ends every program of the person | the contract of `fence/administrator`, in which a program of the person goes on |
| a check that says yes to every text | a table of bad texts, tried on every check in `texts.ts` |
| a number of the tuning fixed in the domain | a test for each field of the tuning: a world ends otherwise when it changes |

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

- **The fence over days of work,** and after a restart. Each way of part 6 is opened on purpose, and then closed.
- **The errand,** which ends whole groups, while programs of the person go on.
- **`clean-up` as the first step of the account's service,** and what a worker clears on a Mac before its job.
- **The knocks from the program `trial`,** also beside a router that itself says "no route to host", and finding the group that belongs to a run from the person's account.
- **A Mac:** its graphics card, sleep and a closed lid, a VPN or virtual machines beside the rule, its own public address, a connected iPhone, Rosetta, an update of macOS, the cost of a look every three seconds on battery. A worker started by launchd, whose errors go to the log and not into the passage.
- **Windows on a Mac:** a job that opens one hangs, until the jobs' account is signed in on a screen of its own.
- **The script that brings the queue,** with its real rights.
- **SQLite under a Mac that sleeps in the middle of a move.**
- **Computers that share a processor, while the queue is silent.**
