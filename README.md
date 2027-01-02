# Engine Room

Three agents start three test suites at once on your laptop. The computer crawls, and tests that measure time go red although the code is fine. Engine Room lets such commands take turns.

You or your agent type `lease cpu -- npm test` in place of `npm test`. The command waits for its turn, runs on a copy of your code, and gives back its output and its exit code. Meanwhile you go on editing.

It is for people whose agents work side by side, on one laptop or on several computers. You need no account and no server.

**A job can do whatever you can.** It runs in your account, with your keys and sign-ins. Engine Room gives commands their turn and does not protect you from them.

## A job that waits

Bob has one laptop and an agent that works on `kiln-log`. The tests are running when the agent starts a second heavy command:

```
$ lease cpu -- npm run firing
lease: oduya/kiln-log has no settings, so it runs on a copy of your code; only its output comes back, not the files it makes
lease: job 2 is handed in. If this command breaks off, type: lease wait 2
lease: job 2 waits: this computer runs one job at a time now, and job 1 runs there. When it begins is not known. Go on with other work; this command ends with the result
lease: job 2 runs, on commit c3d90e17 of main with 1 uncommitted file, as the folder was at 16:20 (tree 77a1f0c58be3)

> kiln-log@0.9.0 firing
> node firing.js

1240 degrees after 9 h 10 min, 41 kWh
lease: job 2 ran on this computer
```

While it waited, `lease status` said:

```
job 1  npm test        runs for 48 s
job 2  npm run firing  waits for 46 s, until job 1 ends
```

- **The last line says how it ended.** `ran on` is green, and `failed` is red. The exit code is that of your command.
- **A closed session loses nothing.** The job goes on, and `lease wait 2` gives its result. The output is kept for 24 hours.
- **A command that hangs is ended** after 5 minutes without work or output, and any command after 30 minutes. `--minutes` allows more.
- **A project can have settings.** `lease.json` in its repository says which files come back and what a command needs. `lease project format` lists the fields. With `shares` a large test runs on several computers at once, as one job with one result. With `on` one command is done in another way on Linux and on a Mac.

## Put it up on one laptop

You need one of these:

- a Mac with macOS 13.5 or newer and Apple's command line tools
- Linux with systemd, Git and `curl`

```
curl -fsSL https://github.com/krzysztofdudek/EngineRoom/releases/latest/download/install | sh
```

It asks for no password and puts everything into your home folder: the command into `~/.local/bin`, the rest into `~/.oma/engine-room`. The same line, typed again, brings a newer version. Jobs go on meanwhile. `lease check` says whether the installation is whole, and changes nothing.

For a chosen version, add `--from` with the address of that release. For an older one, such as 0.6.0, `v<version>` is `v0.6.0`:

```
curl -fsSL https://github.com/krzysztofdudek/EngineRoom/releases/latest/download/install | sh -s -- --from 'https://github.com/krzysztofdudek/EngineRoom/releases/download/v<version>'
```

**Then tell your agents.** `lease help agents` prints a text for the file that your agents read first. Or take the plugin, which says it at the start of each session. It lies on your computer already. Claude Code:

```
claude plugin marketplace add ~/.oma/engine-room/program/marketplace
claude plugin install engine-room@engine-room-marketplace
```

Codex. Afterwards type `/hooks` in it once, and trust the plugin:

```
codex plugin marketplace add ~/.oma/engine-room/program/marketplace
codex plugin add engine-room@engine-room-marketplace
```

GitHub Copilot CLI:

```
copilot plugin marketplace add ~/.oma/engine-room/program/marketplace
copilot plugin install engine-room@engine-room-marketplace
```

## Several computers

One computer keeps the queue and the others ask it. A job says which system it needs, and the queue finds a computer for it. When the queue is silent, each computer goes on with a line of its own.

In this version you write the files for this by hand. `lease share`, `lease join` and `lease key` from the design are not built yet.

The computers have to reach each other over a private network, such as the one at home or a VPN. Engine Room refuses public addresses. In this example Kettle keeps the queue, and Anvil and Heron run jobs.

**1. On Kettle, make a key for each other computer.** The name of the file is the name of the computer:

```
umask 077
mkdir -p ~/.oma/engine-room/config/keys
head -c 32 /dev/urandom > ~/.oma/engine-room/config/keys/Anvil
head -c 32 /dev/urandom > ~/.oma/engine-room/config/keys/Heron
```

**2. Still on Kettle, start the queue** at its private address:

```
curl -fsSL https://github.com/krzysztofdudek/EngineRoom/releases/latest/download/install | sh -s -- --queue kettle.example.com 4600
```

**3. On Anvil, lay three files.** Copy its key from Kettle to `~/.oma/engine-room/config/key`, for example with `scp`, and close it to other accounts with `chmod 600`. Then write `~/.oma/engine-room/config/computer.json`. `cores` is how many cores jobs may use there:

```json
{ "form": 1, "name": "Anvil", "cores": 6,
  "server": { "address": "kettle.example.com:4600", "key_file": "~/.oma/engine-room/config/key" } }
```

And a card, `~/.oma/areas/Own work.json`. It says which code is yours and which computers may run it:

```json
{ "area": 1, "name": "Own work", "kind": "own",
  "recognise": { "repositories": ["example.com/brook/*"] },
  "heavy_on": ["Anvil", "Heron"] }
```

Without `heavy_on` a card of your own work means every computer on which that card lies, but for those that the card of a client lying there names as its own. A client's card has to name each one.

**4. Still on Anvil, type the install line** from the part about one laptop, also when Engine Room is there already. Then do steps 3 and 4 on Heron, with its own key and name, and the same card.

From now on a command says its system, unless `lease.json` does:

```
$ lease cpu --system any -- npm test
```

The other words are `linux` and `macos`. `lease status` shows your jobs, `lease status --all` every job and computer, and both say first what is wrong when the queue does not let one in.

**To stop everything for a while,** type this on the computer that keeps the queue. What runs goes on to its end, and what waits keeps its place:

```
$ lease pause --until 18:00
$ lease go on
```

**To give jobs more of a computer,** for example overnight, type `lease full "Anvil" --until 7:00` there. Jobs may then use all its cores but a small spare, whatever its `cores` say. The limits for memory and disk still hold. `lease full "Anvil" --end` ends that earlier.

**When you wait for one project,** let its jobs go before those of all others. This ends after 2 hours, or when you say. Type it in the folder of that project, or on the computer that keeps the queue:

```
$ lease first --project "brook/harbour" --until 18:00
```

**To keep one project off a computer** and leave that computer to all others:

```
$ lease avoid "Heron" --project "brook/harbour" --until 8:00 --because "harbour release"
```

**To say something of a computer,** write one entry into `~/.oma/engine-room/config/computers.json` on the computer that keeps the queue. Most computers need none. The queue makes the file at its first start, and a change counts after a few seconds:

```json
{
  "form": 1,
  "all": { "room": "by-use" },
  "computers": {
    "Anvil": { "person": "never" },
    "Mill": { "inside": "Heron" },
    "Gable": { "only_for": ["Osprey Ferries"] },
    "Kettle": { "takes": "last" }
  }
}
```

Nobody ever sits at Anvil. Mill is a virtual machine on Heron. Gable gets jobs of one area alone, and Kettle only what no other computer could run. `lease check` there says what holds for each computer, and names the line of a mistake. A mistake counts as if the field was not there. In `inside`, `only_for` or `takes` it stops new jobs on that one computer until somebody has mended it. [The design](docs/design.md#what-is-said-of-each-computer) has all fields.

**To let the queue see for itself when a computer is free,** write `"room": "by-use"` under `all` in `~/.oma/engine-room/config/computers.json` on the computer that keeps the queue. Jobs then get the cores that nothing uses, and more of them while nobody is at the computer. The same in the entry of Anvil does it for Anvil alone, and for every other computer in the queue that shares its processor. On a Mac with Caretaker, Caretaker has to be 0.9.0 or newer. With an older one that Mac counts as one where somebody always is.

## What leaves a computer

**With one computer Engine Room sends nothing.** It has no server of its own and tells nobody that you use it. The install line fetches the program from GitHub. A job has your network, and could send away whatever you can read.

**In a queue** the files of your project go to the computer that keeps the queue and to the one that runs the job, uncommitted files and the history of that commit too. Files that Git ignores stay behind, unless the command names them.

**These never leave:**

- a repository that no card names
- a repository that its card lists under `stays`
- a folder in no repository, when nobody can tell whose it is

Their jobs run where you typed them. The others get a number, cores and times. A repository under `stays` is known by its address, its name and its files. A copy that nothing of this gives away is not known, and may leave.

What is about to leave is searched for passwords. When one is found, the code stays. The search can miss one.

A client's code, with `"kind": "client"` on its card, is deleted from the other computers when its job is over. One line about the job stays there for 90 days, and so do Docker images that the job has built. `lease help trust` lists how long everything else is kept.

## Rented computers and a limit of money

When your own computers are full, the queue can rent Linux computers by the minute at [boat.dev](https://boat.dev), the only service it knows. It rents nothing until you set a limit in dollars, for a day and for a month, on the computer that keeps the queue:

```
lease rent limit 6.00 40.00
```

It asks for the key of your account there the first time.

- **The limit is counted before a job starts.** The queue sets aside the most that the job may cost, and rents nothing when that no longer fits. So no job is cut because the money ends.
- **You allow it on the card of an area,** with `"kind": "own"` and `"rented": true`. Then the commands of its projects may go there. The card has to lie on the computer that keeps the queue too. A client's code never goes there. Before your own code goes, `lease` looks through your computer for the same file in a client's repository. When it finds one, or cannot read a client's folder, the code stays on your own computers.
- **A command that cannot work there,** because it needs your own network, for example, gets `"rent": false` in `lease.json`.
- **A rented computer** works for one project, gets none of your keys, and goes with its disk when no job of that project is left. `empty_minutes` in `computers.json` lets an empty one stay longer.
- **`lease rent`** shows what is spent. Up to 3 are there at once, and `lease rent size <n>` changes that. `lease rent off --now` ends them all.
- **`lease settings`** lists the limits, and the few things of each computer that change from day to day. `lease set rent.month 60 --until saturday` changes one of them for a while.

## What it does not protect from

- A package that a job installs can read your keys, send them away and report a false result.
- All jobs on a computer share your account. While a client's job runs, another job there could read its copy.
- Whoever may type jobs for a computer can do there what your account can.
- An agent in your account can change the cards and `lease.json`, and so what may leave. On the computer that keeps the queue it can also raise the limit of money.
- Whoever can publish a release of Engine Room decides what runs on your computers once you install it.

## Take it off

On a computer that asks a queue, type `lease leave` first. Then:

```
curl -fsSL https://github.com/krzysztofdudek/EngineRoom/releases/latest/download/install | sh -s -- --remove
```

Without a download: `sh ~/.oma/engine-room/program/current/install --remove`.

It names each thing before it goes, and does nothing while a job runs. It prints the lines that take the plugin out. On the computer that keeps the queue it ends the rented computers first, and stops when one may be left.

Your settings, keys and cards stay. This deletes the settings and the keys:

```
rm -r ~/.oma/engine-room
```

## More

- [What you see when it works](docs/design.md), with every message. It also shows what is not built yet.
- [How it is built](docs/architecture.md)

MIT License
