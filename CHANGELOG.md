# Changelog

## 0.21.1 (2027-01-02)

Update each Mac that runs jobs. Nothing else needs 0.21.1.

### Fixed

- On a Mac a program that a job had started in the background could go on for hours after the job, such as a browser without a window. It now ends with its job when its command names the job's temporary folder and it has a file open for writing there. A program that does only one of the two is left alone.
- When something had ended the job's own worker on a Mac, the temporary folder was deleted while such a program still used it. The folder now stays until that program has ended.

## 0.21.0 (2027-01-02)

Only the computer that keeps the queue needs 0.21.0 for this.

### Changed

- A job with `shares` in `lease.json` whose command has run before is now cut into more shares than there are free places when it begins. Each place that comes free while it runs can take one of them. Before, a job that found a single free place mostly ran there as a whole, even when other computers were empty a minute later. The first run of a command is cut as before.
- A job in shares keeps one place until none of its shares waits. Before, another job could take that place after each share.
- A landing in shares, or a job in shares that has waited for long, keeps at most one computer free for itself, and none while one of its shares runs. Before, it could keep several.
- A share that usually takes less than five minutes rents no computer while another share of its job runs.

### Fixed

- The queue did not use the time of red runs when it picked the number of shares. So a check that was always red was cut as if nobody had ever run it.
- A share was reckoned with too little memory when another share of the same job already held more.
- A job could be cut into shares on a place where it could begin itself and none of its shares could. They then waited beside free cores.

## 0.20.0 (2027-01-02)

A fault in Engine Room itself no longer stops the queue for everybody. Only the computer that keeps the queue needs 0.20.0 for this. An older computer in the queue goes on as before, but a job typed there waits without the sentence that says why.

### Added

- A job that the queue cannot work out because of a fault in Engine Room is set aside, and all other jobs go on. The command says so and names `lease cancel <number>`. The job is tried again after 10 minutes, after 20 more and then each hour. It is also tried again when the queue gets another version, or when a computer of the queue comes, goes or changes.
- `lease status` says under `unusual` when a fault keeps every job from getting a place, or when something is missing in the list. Jobs that run go on.
- `lease check`, on the computer that keeps the queue, names the place of such a fault in the program and the number of the job. Somebody can report it with that.
- `lease status --json` has the new fields `set_aside` for a job, and `in_itself` and `faults` for the queue.
- `lease set` with `--try` takes several settings at once, such as `lease set rent.day 4 rent.month 20 --try`, and says what they would cost together. `--was` then stands once for each, in the same order. Without `--try` the command still changes one setting at a time. The queue and the computer where it is typed both need 0.20.0 for it.
- `lease set` takes `--was-until <moment>` or `--was-until never` beside `--was`. The change is made only when the earlier value ends then, or never. So nobody makes a limit lasting that somebody else has set for a while. The queue and the computer where it is typed both need 0.20.0 for it.
- `lease settings --json` says in `hidden_of` how many of the hidden settings are of rented computers, of a computer and of an area. `hidden` still counts all of them.
- `lease settings --json` can have a setting of the kind `choice`, with its values and their labels in `choices`. There is none yet.

### Fixed

- A job for the graphics card waited beside three jobs of its own project when the queue did not know how long it takes. One that was known to take 50 minutes did not wait. Now neither waits for that reason, because such a job takes no cores from others.
- When the share of cores while you work at a computer has no effect, `why_says` now says which of the two reasons it is, and names no file any more.
- `lease check --json` had other lines in the `say` of an entry than the one that belongs to it.

## 0.19.1 (2027-01-02)

### Fixed

- A job typed with `lease gpu` whose entry in `lease.json` has `shares` could stop the queue, for every computer, when it could begin beside a job of which the queue knew how long it takes. The queue then began anew and stopped again each time it came to that job. Such a job now runs as a whole, as one job. Only the computer that keeps the queue needs 0.19.1 for this.
- With about 190 jobs waiting, the queue needs 15 to 24 % less processor time for each job that is handed in or ends and for each word of a computer.

## 0.19.0 (2027-01-02)

One command can now be done in another way on Linux and on a Mac. A check that runs directly on a Mac and in a container on Linux is one job, and the first computer that can take it gets it. A project that does not use this has nothing to do.

### Before you upgrade

- Add `on` to a `lease.json` only when every computer where its commands are typed has 0.19.0. An older `lease` calls the file wrong and runs nothing.
- Update the computer that keeps the queue too. While it is older, a job with `on` never runs, and the command says why. An older computer that only runs jobs gets no such job.

### Added

- An entry of `lease.json` with `"system": "any"` may have `on` with `linux` and `macos`. Each may have `command`, `programs`, `prepare`, `prepareAgainFor`, `keep`, `volumes`, `bring` and `env`, and `linux` also `rent`. Where a system says nothing, the entry holds.
- The words behind the `*` of such a command go to the command of either system as they were typed, and no shell reads them.
- `lease` says on which computer and system such a job begins and ends, as in `job 418 runs on Anvil (Linux)`. Each share says it too. `lease status` names the system of such a job while it runs. Its `--json` has it in the new field `on_system`, and so has the record.
- The queue keeps the cores, the memory, the time and the tests that failed last of such a job for each system.
- A green result from either system counts for the same command on the same files. Type `--system macos` when it has to come from a Mac.
- `lease --red` runs what was red in such a job again on the system where it was red.
- `lease project try` shows both ways, `lease project format` lists the field, and a mistake in `on` is named with its job and its system.

### Fixed

- A job that waits for a computer that is not on also begins when a rented computer becomes free. The command now says so while no more may be rented.
- While the settings want no rented computer at all, a job that waited was told that one more comes when a rented one has ended. It no longer is.
- `lease settings` showed a mark such as `unnamed-` with 20 letters and digits in place of the name of an area whose card keeps its jobs on the computer where they are typed. On a computer that works for that area, its name stands there now. On every other one, also the one that keeps the queue, the area is left out and counted in `hidden`. Both the computer that keeps the queue and the one that works for the area need 0.19.0.
- On a computer that works for such an area, `lease set rented <value> --of "<area>"` said that there is no such setting. Now it says that the card of the area does not allow it.

## 0.18.0 (2027-01-02)

All that is said of computers now stands in one file, and what changes from day to day is set with one command. The computer that keeps the queue needs 0.18.0 for it, and so does each computer where somebody types `lease settings` or `lease set`. With an older one on either side these two commands name the one to update, and change nothing.

### Before you upgrade

- `tuning.json` counts no more. The queue makes `~/.oma/engine-room/config/computers.json` of it at the first start, with the same effect, and leaves the old file where it is. Whatever writes into `tuning.json` has to write into `computers.json` from then on.
- A card of the kind `own` without `heavy_on` now means every computer on which that card lies, but for those that the card of a client lying there names as its own. Until now its jobs stayed where they were typed. To keep them there, write that one computer under `heavy_on` before you upgrade.
- Read `lease check` on the computer that keeps the queue after the upgrade. For a day it says each line that was written into the new file and each that was left out.
- Before you go back to 0.15.1, read `lease check` there too: it names what was changed in `computers.json` since, because 0.15.1 reads only the old files. The limits of money and the number of rented computers stay as they are. A limit that was set with `--until` then stays for good, because 0.15.1 does not know that hour, so set it back first.
- A computer whose group or own programs stand only in `computers.json` needs 0.18.0 itself. An older one does not know them while the queue is silent. Leave `group` and `own_programs` in its `computer.json` until then.

### Added

- `computers.json` has one entry for a computer: `inside` for a virtual machine, `takes`, `only_for`, `gives`, `person`, `cores`, `own_programs`, and `rented` for the rented ones. Most computers need no entry.
- `"*"` under `heavy_on` of an own card means the same as no list, beside the names that stand there.
- `only_for` lets a computer work for some areas alone, such as `"only_for": ["Osprey Ferries"]`, whatever the cards allow.
- A value that ends at an hour can be followed by another one that ends too.
- `lease check` on the computer that keeps the queue says in plain words what holds for each computer, and on which line of the file that is said.
- `lease settings` lists what is changed from day to day: renting on or off, how many rented computers at once, the money for a day and for a month, and whether an empty one stays. For each computer it lists whether it takes new jobs, its share of cores while you work there, and after how many minutes nobody is there. For each area it says whether its work may go to rented computers.
- `lease settings --json` gives a page all that it has to draw: a label, a sentence, the value, the bounds, who changed it last, and whether it can be changed from there.
- `lease set <id> <value>` changes one of them, such as `lease set rent.month 60`. `--of "<computer>"` names a computer, and `--default` puts back what holds without a word. A running job goes on to its end.
- `lease set` with `--until <hour or weekday>` lets a value hold for a while. Then the earlier one comes back, and in `--json` `then` says which.
- `lease set` with `--try` changes nothing. For renting it says what the month can cost at most, and when the money ends.
- `lease set` with `--was <value>` changes a setting only while that value holds. So two people do not overwrite each other.
- `lease status --json` names in `rented.mends` the settings that keep the next rented computer away while a job needs one.
- A job can wait for Linux while no computer with Linux is on and a Mac stands free. After a minute the command now names the free computer and says what to do when the command runs there too. The same holds for a job that waits for a Mac beside a free computer with Linux. The job keeps its system, and the queue never changes it. The computer where the job is typed needs 0.18.0 too.
- `lease status` says in one line how many jobs wait like that, and which computer is free. `lease status --json` has the same in `other_system`.

### Changed

- A mistake in the file harms its own field, and `lease status` names its line. With a mistake in `inside`, `only_for` or `takes` nothing begins on that one computer until it is mended. All other computers go on. With a mistake in `cores` the computer gives no cores to jobs.
- `lease status` names an entry whose name is that of no computer in the queue.
- When nobody can read the file, or somebody has deleted it, what it said last holds, also after a new start of the queue.
- `lease rent limit` and `lease rent size` write their numbers into `computers.json`. Whoever writes them there by hand gets the same.
- When the file and an older version have set two numbers for renting, the lower one holds, and `lease status` says so.
- A name on a card, under `name` or `heavy_on`, is read without a blank before or after it. Until now `"Anvil "` named another computer than `"Anvil"`.
- Renting needs an entry with `rented` in `computers.json`. The first start makes one when renting was set up. Whoever takes it out switches renting off.
- `emptyMinutes` is now `empty_minutes`, and a line about an empty rented computer says it so.
- A job that waits for a limit somebody has set says `by computers.json`. Until now it said `by the tuning` or `by tuning.json`.
- In `lease status --json` an entry of `wrong_tuning` has `line`, and `shuts` with the name of the computer on which nothing begins because of it.
- In `lease status --json` `why_not_more` can also be `over-the-limit`, `unknown-money` or `service-pauses`. Until now it was `null` then.
- The line that the record gets for a changed setting says who changed it with a command, on which computer, and until when. For a change by hand in `computers.json` these fields stay `null`. Switching renting on or off, and taking a computer out or in, now leave such a line too.
- `lease help agents` says when to write `any` and when `linux`, and that an agent changes what costs money only when its person asked for exactly that.

### Fixed

- `lease status` and `lease rent` could name an hour at which the money of the month ends, although the money of an earlier day ran out before it. They name no such hour any more.

### Removed

- `ahead`, and the numbers for the former brakes for memory and load, are not taken along into the new file. They had no effect any more.

## 0.15.1 (2027-01-02)

The computer that keeps the queue needs 0.15.1 for this, and so does each computer where such a job is typed. With an older one on either side the job has no name on the other computers, as before.

### Fixed

- A job with `--here` whose script or program lies in your home folder and in no repository had no name in `lease status` and `lease report` on your other computers. They now show its project, under the same conditions as for other jobs of its area. They show no command and no title: in `--json` these are `null`. `lease first --project` and `lease avoid` with that project hold for such a job too.

## 0.15.0 (2027-01-01)

The computer that keeps the queue needs 0.15.0 for shares, and so does each computer where such a job is typed. A computer that only runs jobs can have an older version.

### Before you upgrade

- Upgrade the computer that keeps the queue first. It changes nothing for a project whose `lease.json` does not name `shares`, apart from the turns of a check that was cut by hand, under "Changed".
- Add `shares` to a `lease.json` only when every computer where its commands are typed has 0.15.0. An older `lease` calls the file wrong for that field and runs nothing.
- A project that cuts its check by hand, with one job for each share, can take that out again and name `shares` in its place.

### Added

- A large test can run in shares, on several computers at once. The project says in `lease.json` how its command does a share, such as `"shares": { "words": "--share {k}/{n}", "most": 10 }`. Whoever types the command gets one job, one number and one result. The queue picks the number of shares from the places that are free and from how long earlier runs took.
- The output of each share stands together under one line, such as `lease: share 3 of 8, on Anvil, 2 min 10 s, red`. It comes as soon as that share is over, so the first red one is known while the others go on. The files of each share lie in a folder of their own, such as `share-3`.
- A share that could not run keeps the job from being green. The last line names it beside the red ones, such as `Red: share 1 of 3. Did not run: share 2.` The output and files of the other shares come back all the same.
- `lease --red <number>` runs once more what was red in a job, on your files as they are now. Of a job in shares only those run that were red or did not run.
- `lease status` shows a job in shares as one job, with how many shares are over, red, running and waiting, and how many did not run. In `lease status --json` that is `shares`, in `runs` and in `waiting`. In `lease report --json` the line of the job has `shares`, and each of its `runs` has `share`.
- `lease project try` says into how many shares a command may be cut.

### Changed

- A check that was cut by hand into many jobs no longer holds up another project until all of them are over. Jobs of one project on the same files whose commands differ only in the first number of one `3/10`, as in `--share 3/10`, count as parts of one work. When one of them begins or ends, another job that has waited for half an hour comes before the next one, when it was handed in at most half an hour after them. What each part has waited still counts.
- When the code of a job did not get to a computer twice, the job goes to another one or waits for it. It ends with that reason when no other computer can ever run it. Until now the queue started it there again without end.
- When the disk of the queue is full, a job whose code it cannot hand out keeps its place, and the queue tries again after a pause that grows from 5 seconds to 5 minutes. `lease` says that the job waits for room there. Until now it was started again every few seconds.
- `lease help agents` says that `ran` is green. Until now it said `ran on`.

## 0.14.0 (2027-01-01)

The computer that keeps the queue needs 0.14.0 for all of this. `--clean` needs it on every computer where the job may run.

### Before you upgrade

- Upgrade the computer that keeps the queue first.
- `ahead` in `tuning.json` has no meaning any more. It may stay in the file, and `lease check` on the computer that keeps the queue names it. To put a project first, type `lease first --project`.

### Added

- `lease first --project "<project>"` puts the jobs of one project before those of all others. Landings still go before them, and so does a job that has waited for half an hour. It ends after 2 hours. `--until <hour or weekday>` gives it another end, 7 days away at most, and `--end` ends it at once. Only one project goes first at a time: a second one takes its place, and the answer says so.
- `lease avoid "<computer>" --project "<project>" --until <hour or weekday> --because "<why>"` keeps one project off one computer until then, for 7 days at most. What runs there goes on to its end, and other projects still use that computer. `--end` in place of the hour and the reason ends it earlier. When no other computer could run the jobs of that project, the command says so and changes nothing. With `--anyway` it holds all the same. In `--json` that refusal is `no-other-computer`, with `"can": "anyway"` beside it.
- The computer that keeps the queue can say both for every project. Each other computer can say them for the projects whose code lies on it.
- A waiting command says when its project keeps off a computer, until when and why.
- `lease status`, the record and `lease status --json` have both words, with when and on which computer somebody said them. In `--json` they are `first`, `avoids` and `avoids_hidden`, and a waiting job can have the reason `kept-off`. Whoever may not see a project reads no name of it.
- A job says when it began on build products that an earlier job has left, and which job that was. These are the folders under `keep` in `lease.json`. It says nothing of folders of packages such as `node_modules`.
- `lease cpu --clean -- <command>` runs a job without those products. It prepares the copy anew and never takes a result from memory. When an older version of Engine Room on the way does not know `--clean`, the command says that the job did not begin clean.
- `lease status --json` says in `renews_at`, under `rented`, from when on the money of the month counts anew.

### Changed

- That the results of a job are too large to come back is said as soon as its command has ended. Until now it was said only after everything there was cleared up.

### Fixed

- A waiting command did not say it when somebody gave a pause another end. Now it does.
- `lease status` said that the money for rented computers ends soon when it was used up already. Now `unusual` in `--json` has `money-ends` only while some is left.
- A job with `--here` that still waited for its place was lost when an agent stopped its command together with all programs that the command had started. Now the job keeps its place and runs.
- On a slow computer a job with `--here` could be lost when its start took longer than 30 seconds. Now it has 5 minutes, or half of its `--minutes` when that is less, and then the same once more. Between the two its place is free for other jobs.
- When such a job can never run, the last line says why. Until now it only said that the computer has lost it twice.

## 0.13.0 (2027-01-01)

The computer that keeps the queue needs 0.13.0 for all of this. Each other computer needs it so that the queue knows whether somebody is there.

### Before you upgrade

- Upgrade the computer that keeps the queue first.
- These settings in `tuning.json` have no meaning any more: `brakeLoad`, `brakeSeconds`, `easeLoad`, `easeMinutes` and `easeCoreSeconds`. They may stay in the file. `lease check` on the computer that keeps the queue names those that you can take out.

### Added

- `"room": "by-use"` in `tuning.json` makes the queue count cores by what is really used, for all computers or for the ones that you name. Naming one computer switches every computer that shares its processor. One core in ten stays free, and at least one. While somebody is at the computer, all jobs together use at most 70 % of its cores. While nobody is, they may use all but the spare. Without this setting every job gets its cores as before.
- Somebody is there unless the screen is locked, or nothing was touched for ten minutes and no film or call keeps the screen on. A computer that cannot tell counts as one where somebody is. So does a Mac whose Caretaker is older than 0.9.0. `person` in `tuning.json` changes the ten minutes for one computer, or says `"never"` for one at which nobody sits. `gives` changes what share of the cores, in percent, jobs may use.
- Where `room` is `by-use`, no new job begins while T3 Code answers late on that computer, for half an hour at most. The waiting command says so. The queue hears of it from Caretaker, and without Caretaker it holds nothing.
- `cores` in an entry of `lease.json` says how many cores a command gets, where `room` is `by-use`. It is for a command that takes all it is told and is no faster for it. An older version of Engine Room calls a `lease.json` with this field wrong, so upgrade every computer before you use it.
- `lease check` on the computer that keeps the queue names the settings that have no effect because `room` is `by-use`.
- `lease report --json` says in `by_use` when and where a job would have begun by the new rule, as long as the old one decides.
- The line that the record gets each minute also has the cores that jobs and other work use, and how fast T3 Code answered. It has the mode (`full` or `shared`) only when somebody set it by hand, or while a job waits for cores there.

### Changed

- `lease status` no longer says that more programs want the processors of a computer than those can serve. The record still has it, and `lease status --json` too.

### Fixed

- A job typed with `--here` had no name in `lease status` and `lease report` on other computers, even when its card lets them see its jobs. Now they show its area, project, title and command, as for the same command without `--here`. It still runs only in your folder, and none of its code leaves. It stays without a name when anything else keeps the code on its computer, and when the command could not run without `--here`. The computer where you type and the one that keeps the queue both need 0.13.0 for this.

## 0.12.0 (2027-01-01)

The computer that keeps the queue needs 0.12.0 for all of this.

### Before you upgrade

- The brake for memory now acts on every computer. While little memory is free there, no new job starts, for 30 minutes at most. Until now it did so only where `tuning.json` said `"memoryBrake": "acts"`, and it can no longer be switched off.
- These settings in `tuning.json` have no meaning any more: `leaveMemoryGb`, `cardSpareGb`, `guessMemoryGb`, `guessCardMemoryGb`, `calmMinutes`, `memoryBrake`, `brakeMemoryOnceGb`, `brakeMemoryGb`, `brakeMemoryMinutes`, `brakeMemoryMostMinutes`, `easeMemoryGb` and `easeMemorySeconds`. They may stay in the file. `lease check` on the computer that keeps the queue names those that you can take out.

### Added

- The record has a line for each minute with the free memory of every computer, what its jobs hold and what the queue had reckoned for them. The lines lie in the files `<day>.brake.ndjson`, with `"does": "free"`.

### Changed

- A tenth of a computer's memory stays free when a job starts beside others. Until now it was 1 GB, whatever the size of the computer. A job may wait longer for memory than before. On a computer where no job runs it is still 1 GB.
- A job needs as much free memory as the largest of the last ten runs of its command held. Until now only the last three counted.
- A command that never ran waits until 2 GB are free, as long as other jobs run on that computer.
- A run that is ended for lack of memory, for its time or because it hangs counts too when it held more than the others.
- After half an hour of waiting a job may also begin by the older reckoning: the last three runs of its command, and 1 GB to spare.
- The brake for memory holds when less than a tenth of the memory is free, or less than a sixth for five minutes. It lets go when a fifth was free for a minute. Until now the lines were 5, 8 and 10 GB on a computer with 64 GB.
- A command that waits for the brake now hears for how long at most: `no new job begins there until more is free, for half an hour at most`.
- A job for the graphics card leaves a tenth of the memory free beside it. Until now it was 10 GB, or a sixth on a small computer.
- After a shortage of memory, jobs start beside each other again at once. Until now they started one at a time for two minutes more.
- For a rented computer the queue reckons the memory of a command for the cores that it gets there. So a command that is large only on many cores can go to one now.
- A command that ran out of memory on a rented computer may go there again as soon as a run of it on as many cores or fewer has come to its end on one, and not for lack of memory. Until now it always stayed away for 14 days.

### Fixed

- On a busy computer an agent now hears at the start of its session that heavy commands take turns. Until now it heard nothing when `lease` needed more than two seconds to start, or was told that `lease` does not answer. The plugin has the number 1.1.1 for this. In Codex type `codex plugin add engine-room@engine-room-marketplace`, and trust its hooks once more.
- A job could fail once with `Cannot find module` after the job before it had put a link to an ignored folder, such as `dist/node_modules`, in the place of `node_modules`. Now the copy is prepared anew before that job.
- In a project without a `prepare`, a link that a job had put in the place of `node_modules` stayed for the next job, and `npm ci` there could delete your files behind it. Now such a link goes, and the packages are laid again.

## 0.11.1 (2027-01-01)

### Before you upgrade

- Update every computer on which you type commands.

### Fixed

- A job can no longer empty a folder of yours through a link. When `node_modules` was a link to that of another working copy, the copy could get that link, and `npm ci` in the copy then deleted your packages behind it. A line `node_modules/` in `.gitignore` did not prevent it, because it does not cover a link. This was so since 0.6.0.
- A new link that leads out of the folder now stays behind, wherever it lies, and the command names it: `tools is a link that leads out of the copy, so it did not come along`. A link that leads to something in the folder itself still comes along when it is a relative one.
- With a `prepare` in `lease.json`, linked packages are made anew in the copy. A project without a `lease.json` gets those of another working copy of the same repository as files. When something in them was built for one system and there is a lock file, they are made anew from that.
- A job that stands in `lease.json` without a `prepare` no longer gets packages that are only linked. Where such a link served it until now, the command names the link. Give that job a `prepare`.
- A copy in which an older version or a job has left such a link in place of a folder in `keep` loses the link, and is prepared anew before the next job.
- A link that Git tracks still comes along as it is. When it leads to a folder outside by its whole path, a job on that computer can still change what lies there.

## 0.11.0 (2027-01-01)

The computer that keeps the queue needs 0.11.0 for all of this.

### Added

- `lease pause` stops all work for a while: no new job begins on any computer, what runs goes on to its end, and what waits keeps its place. `--until 18:00` gives it an end, `--because "<why>"` a reason, and `lease go on` ends it. Said once more without `--until`, it keeps its end. Meanwhile no computer is rented, and an empty rented one goes, unless `emptyMinutes` keeps it. With several computers, only the one that keeps the queue can say this. On a computer alone it pauses that computer's own line.
- `lease full "<computer>"` lets jobs use all cores of a computer but a small spare, whatever its settings say. The limits for memory and disk still hold. `lease shared "<computer>"` goes back to the settings. Both take `--until <hour or weekday>`, hold for 12 hours without it and for 14 days at most, and end earlier with `--end`. The same word once more without `--until` keeps an end that you gave. For computers that share a processor the word holds for all of them.
- A waiting command says when all work is paused, and until when. `lease status` begins with the pause, and shows which computer is full.
- `lease status --json` says how all of it is, in `state`: well, slow, paused or broken, with why, since when and who ends it.
- `lease status --json` puts the waiting jobs together by project and reason in `standing`, with who can end it: a person, the project's settings, or nobody because it passes.
- `lease status --json` counts the jobs of the day in `today`, beside how many there usually are by this hour.
- `lease status --json` has `pause` for whoever may pause, and `mode` for each processor, with the cores that jobs may have when it is full and when it is shared.
- `lease status --json` says for each run how long it will probably take on the cores that it got (`expected_seconds`), and whether they are fewer than usual (`fewer_cores`).
- `lease status --json` says under `rented` what the computers that are there cost in an hour (`price_hour`), and who switched renting on or off and when (`switched`).
- The queue writes down each pause, mode and `lease out`, and each changed number of its tuning, of the limits of money and of the cores that a computer gives. The lines lie in the files `<day>.brake.ndjson` of its record.
- `lease report --json` says for each run of a job, in the new field `run`, what its programs had in `LEASE_RUN`. A program that keeps this value finds its own job in the record. The value is there for runs that ended on a queue with 0.11.0 or newer. Older ones have `null`.

### Changed

- A job that only a computer with 0 `cores` in `tuning.json` could run now waits when the tuning names an hour, and begins by itself after it. Until now it ended at once with `did not run`. Without an hour it still does.
- `ends_at` under `rented` in `lease status --json` reckons only with the rented computers that are there now. It is `null` when there is none.

### Fixed

- A computer to which `tuning.json` gives 0 `cores` could vanish from `lease status`, with its graphics card, as if it had left the queue. Now it stays there, also in `--json`, and a line says `Anvil takes no processor jobs until 12:00, by tuning.json`.
- A job that waits for such a computer now gives that as the reason, with the hour when the tuning names one.

## 0.10.0 (2026-12-31)

### Before you upgrade

- `lease status` prints a short text now. A script that reads the old one types `lease status --all`, or better `lease status --json`, where every field is as before.
- The lines of a waiting command and the last line of a red job have new words. A script that looks for them takes the exit code instead, which has not changed, or the file that `LEASE_RESULT` names.

### Added

- `lease status --all` shows every job and every computer, as `lease status` did before.
- A command that waits says at what time its job is likely to begin, when the queue can foresee it. That takes five measured runs of each job in front, and the longest may have taken at most twice as long as the shortest. `starts_about` in `lease status --json` has the same time. The computer that keeps the queue needs 0.10.0 for it.
- `lease report --json` says for each job what held it while it waited, in the new field `held_by`: the reason and the computer, since when and for how long, the cores and the memory that were free and needed, and the most that jobs may have there with who set that. It names only computers to which the job may go. Also for a job that ended before it began. The computer that keeps the queue needs 0.10.0 for it.

### Changed

- A command that waits now says one sentence: what its job waits for, when it is likely to begin, and what to do. It says another one only when one of these has changed. Before, it named every computer and the jobs there, and said so again when the cores there changed.
- `lease status` shows the jobs of your conversation, how many others of the same project run and wait, and how many there are in all. It still shows a computer that is kept for somebody, the money for rented computers, and settings that are wrong. On a laptop alone it is as before.
- A red job ends with `failed (exit 1)` in place of `ran on`. When its computer had enough memory, never went silent and held nothing still, the line says that the cause is in the job, and nobody is asked to repeat it first. When the job ran on a rented computer it does not say so, because your files, programs and networks are missing there.
- When jobs may not use cores that are free, the command says so, with the number that jobs may have there.
- The text that an agent hears at the start of a session is shorter. The rest stands in `lease help agents`.

## 0.9.5 (2026-12-31)

### Before you upgrade

- Do you have `"rented": true` on a card? Then commands of that area may now go to a rented computer without `"rent": true` in `lease.json`. More jobs can bring rented computers, within your limits of the day and the month. To keep an area away from them, take `"rented": true` off its card before you update.
- A project can no longer keep its code from rented computers in `lease.json`. To keep one project away, take it out of `recognise` on the card and give it a card of its own without `rented`. Its repository must not match both cards, or its code stays on the computer where you type. When a project may leave no computer at all, `stays` on the card is enough.
- `"rented": true` no longer counts on a card with `"kind": "client"` or without a `kind`. When the work is your own, write `"kind": "own"` on it.
- The computer that keeps the queue now needs the card with `"rented": true` too. Without it nothing of that area goes to a rented computer.
- Some commands cannot work on a rented computer, because they need your own network, a sign-in or a file outside the repository. Give each of them `"rent": false` in `lease.json`. You can do that before you update.
- The computer that keeps the queue and the one where you type both need 0.9.5 for the new rule. While one of them is older, or after you go back, only commands with `"rent": true` or `"large"` go to a rented computer.
- Do you use `git worktree` with a repository that has no address? Then a card has to name both folders under `recognise`, that of the repository and that of the working copy. Otherwise the code stays on the computer where you type.

### Changed

- The card of an area, and no longer the project, now decides whether its code may go to a rented computer. A command needs no entry in `lease.json` for that, and a `"rent": true` that stands there does no harm. A client's code never goes there, and neither does code of which the cards leave any doubt whose it is.
- `"rent": false` in `lease.json` now means one thing: this command cannot work on a rented computer. In the entry `*` it counts for nothing. `"large"` still asks for 8 cores.
- Before code goes to a rented computer, `lease` compares it and its history with every repository on that computer that the card of a client claims. One file in common keeps the code on your own computers, and the command names the file. When `lease` cannot read all of a client's repository, or of a folder that a client's card names, the code stays there too, and the command says which place it is. A folder elsewhere that does not open is passed over, and so is a repository elsewhere that Git cannot read. Common licences, `tsconfig.json`, `.gitattributes`, `*.min.js` and what starters such as `create-next-app` write do not count. A file that was changed after it was copied is not found.
- A command that `lease.json` does not name takes the `node_modules` of your folder along, but never to a rented computer. There the packages are made from the lock file in the root, for example with `npm ci`. Without a lock file the job stays on your own computers. So does a job that would take along a `node_modules`, `.venv` or `.yarn/cache` which stands in no commit.
- A folder in no repository can now go to a rented computer, when a card with `"rented": true` names that folder under `recognise`.
- `lease status` and the command that waits name the new reasons why no rented computer takes a job: the cards of the queue do not allow it, an Engine Room older than 0.9.5 is involved, the job runs with packages of its folder, a client has a file of it, nobody could look for one, or nobody can tell which settings belong to a clone of a folder.
- A red result from a rented computer now says that your files, programs and networks are missing there, and how to keep the command away.

### Fixed

- A command with a word of 256 characters or more, such as a long text without a space, did not run: `lease` took the word for the path of a file and refused it. Now it stays a word. So does a path that is longer than the system takes, or that goes through a file or round in links.
- A working copy that `git worktree` had made of a client's repository counted as your own when it lay in a folder of yours, so its code could go to other computers. Now the cards are asked about the repository itself too, and about a repository around it.

## 0.9.4 (2026-12-31)

The computer that keeps the queue needs 0.9.4 for all of this, and no other one does. Where you type the command, an older version may say more often why the job waits.

### Changed

- One project can now fill a computer while nobody else waits for it. Before, only three of its jobs ran there at once (`copies` in the tuning), also when the other cores stood empty. When a job of another project comes that could run there, it gets the next cores that come free. Only jobs that are known to take ten minutes or less start beyond the three. With less than 30 GB of the disk free the limit of three always holds.
- A job that needs several cores now begins on fewer, at least half of them, when it is over sooner that way than by waiting for all. When nobody can tell how long the wait would be, it begins so after five minutes. Before, it waited half an hour for this, while jobs with one core took each core that came free. The command says on how many cores it runs, and its time limit grows with that. Jobs with `--alone` and commands with a number under `setAside` in the tuning still wait for all of their cores, and so do commands that were never measured.
- `outsideMinutes` of the computer that a group names as `alone` now holds for the whole group. A value for another computer of that group has no effect on the cores and the memory that jobs get.

### Fixed

- After your own work on a computer had ended, its cores stayed closed to jobs for up to ten minutes, for example after the computer was switched on. Now jobs get them about two minutes later. A pause of some seconds still gives them none.
- On a Mac with virtual machines, the jobs in a machine could count as your own work too, so fewer jobs started than there was room for. This happened when `outsideMinutes` was not the same for all of them, and for some minutes after they were switched on.

## 0.9.3 (2026-12-31)

### Added

- `lease status --json` says for each group how much of its whole processor is in use, jobs included. The new fields are `processors`, `used_cores`, `used_by_jobs`, `ceiling` (the cores that jobs may have there) and `used_at`. Virtual machines on a Mac count once. When nobody can measure the whole, or you may not see the computer that does, `used_cores`, `used_by_jobs` and `used_at` are `null`. `load_percent` is still only the work beside the jobs. The computer that keeps the queue needs 0.9.3 for this.

## 0.9.2 (2026-12-31)

### Added

- You can now say how long an empty rented computer stays, with `"rent": { "emptyMinutes": 0 }` in `~/.oma/engine-room/config/tuning.json`. The number is in minutes, and 0 means that it never goes for being empty. Without it an empty one goes after 15 minutes, or after 30 when few starts are left, as before. One that stays costs money each minute, within the limits of the day and the month. It still goes when another project needs its place or its money. `lease rent` says of each empty one since when it is empty and that it stays. The computer that keeps the queue needs 0.9.2 for this.

### Fixed

- The limit of a day or a month could be passed by a few cents when the renting service had counted more than the queue. Now it holds. The computer that keeps the queue needs 0.9.2 for this.
- When you lowered `rent.most` in `~/.oma/engine-room/config/tuning.json`, the rented computers above the new number went on taking jobs, and empty ones stayed for 15 minutes or more. Now they take no new job: an empty one goes at once, a busy one when its job has ended. The computer that keeps the queue needs 0.9.2 for this.
- After a change of the picture in `~/.oma/engine-room/config/rented-from`, a job could wait without ever getting a rented computer, when two or more empty ones from the old picture could not run it. Now a new one comes for it. The computer that keeps the queue needs 0.9.2 for this.

## 0.9.1 (2026-12-31)

### Added

- When a computer has less than 3 GB of memory and less than 15 GB of its disk free at the same time, it ends the job there that holds the most memory, as a last resort. Before, one job could fill the memory and then the disk until nobody could work there. The end of the job says how much was left, how much it held, and what to do. The job does not run again by itself. The next one of the same command waits until as much memory is free as it held, but for no more than a third of the computer's memory. Only a job of Engine Room is ended, never one that holds less than a tenth of the memory, and then no other on that computer for 30 minutes. On a computer with less than 30 GB of memory a tenth of it takes the place of the 3 GB. Each computer that runs jobs needs 0.9.1 for this, and so does the one that keeps the queue: an older queue does not remember what the job held.
- `lease status` says for a day on which computer a job was ended so, and the `<day>.brake.ndjson` files have a line for each with `"what": "last-resort"`. The computer that keeps the queue and the one where you type the command need 0.9.1 for this.
- `lastMemoryGb` and `lastDiskGb` in the tuning change the two numbers, also for one computer. 0 in either switches it off.

## 0.9.0 (2026-12-31)

### Added

- A computer can now take no new jobs while little of its memory is free. Switch it on with `"memoryBrake": "acts"` in `~/.oma/engine-room/config/tuning.json`, for all computers or under the name of one. What runs goes on, and after 30 minutes at most jobs start again. Without it `lease status` only says when it would hold, as before. The limits now follow the memory of the computer: 5, 8 and 10 GB are those for 64 GB, and one with 8 GB has an eighth of them. Limits that stand in your tuning count as they are. The computer that keeps the queue needs 0.9.0 for this. An older `lease status` still says that this brake is on trial.

### Changed

- A job for the graphics card now starts only when the memory that its earlier runs held is free, and beside it 10 GB for everything else, or a sixth of the computer's memory where that is less. This also holds for `lease --here gpu`, and with `--now`, which gives up when there is too little. When nobody has measured the job, it counts with 24 GB, or with a quarter of the computer's memory where that is less. The command that waits says how much it needs, how much is free and what you can do. Such jobs may wait longer than before. `guessCardMemoryGb` and `cardSpareGb` in `~/.oma/engine-room/config/tuning.json` change both numbers, and 0 switches each off. The computer that keeps the queue needs 0.9.0 for this. With an older version where you type the command, the line says what is free and what the job needs, but not what has to stay free beside it. When only that is missing, it says only that there is too little free memory.

### Fixed

- When Engine Room was updated on a computer while a job ran there, the queue took the memory of that job for free and did not remember what it had held. The computer that runs the job needs 0.9.0 for this.
- A job of any kind that had waited half an hour for memory could lose its turn when another job ended, because a younger one took the freed memory first. Now it keeps its turn, also when the job that ended ran in a virtual machine on the same computer. The computer that keeps the queue needs 0.9.0 for this.

## 0.8.5 (2026-12-31)

### Fixed

- Files and output of a job for a client could be missing on the computer where you typed it, although the job had run to its end. This happened when fetching them took longer than about 25 seconds, or when that computer slept meanwhile. Now the queue keeps them until 2 minutes after every computer where the job was typed has all of them. When such a computer sleeps, for example with its lid closed, the 2 minutes begin anew once it is back. A computer that stays away holds them back for 24 hours at most, counted from the last job that was given the result. The computer that keeps the queue needs 0.8.5 for this.
- When the same command for a client was typed on two computers and ran on one of them, that one could end up without the output and the files. Now it gets them too. The computer that keeps the queue and each computer that runs jobs need 0.8.5 for this.
- With little room on its disk, the queue still kept the files of a job for 24 hours when it had been started again, when the same command was typed again while the files were being fetched, or when the disk of your computer had no room for them. Now they go 10 minutes after your computer has last asked for them, as in all other cases. The computer that keeps the queue needs 0.8.5 for this.

## 0.8.4 (2026-12-31)

### Fixed

- A computer that ran jobs for others kept all that they had printed and brought for a day, so a day of jobs with large files could fill its disk. Now what a job with files has left there goes 10 minutes after the queue has all of it, or after 1 minute while less than 40 GB of the disk are free. The output of a job without files still stays for 24 hours. When the queue has lost its state after that and nobody has fetched the result yet, the job runs again. Each computer that runs jobs needs 0.8.4 for this.
- The computer that keeps the queue kept the files of all jobs for a day, however large. Now files that the computer where you typed the job has fetched take 3 GB together at most, and the oldest go first. While less than 40 GB of the disk are free, all of them go. None goes sooner than 10 minutes after it was fetched. `lease wait` still gives a result for 24 hours. A green result whose files have gone from the queue is not given again, so that command runs. The computer that keeps the queue needs 0.8.4 for this.
- When a job ran on the computer where you typed it, its files lay there twice for a day. Now the second copy goes after 10 minutes, but that of a green result that can be given again still stays for a day.
- When the queue had lost the output of a job that was ended for its time, the end of the job did not say that output is missing. Now it does. The computer where you type the command and the one that keeps the queue need 0.8.4 for this.
- In a clone whose `origin` is a folder, the settings under `~/.oma/engine-room/config/projects/` were not read, and nobody said so. A job could pass without a variable that it needs. Now they are found by the address of the other remote, when there is exactly one. Otherwise the command and `lease project try` say that no settings were found because `origin` is a folder, when settings stand there that could be meant. The code of such a clone stays on its computer, as before.

## 0.8.3 (2026-12-30)

### Changed

- A computer that is only away is no longer `unusual` in `lease status`. Its own line and its `state` and `since` in `--json` still say that it is silent and since when. `computer-silent` stands under `unusual` only when a virtual machine on that computer still answers, because then the computer is on and its Engine Room has stopped. The computer that keeps the queue needs 0.8.3 for this.
- A job that only a silent computer could run now says that it starts by itself when that one is back, and how to withdraw it.

### Fixed

- When a virtual machine was switched off, the computer around it did not get back all that the machine had held. Its cores stayed taken until the limits of its jobs, and memory, quiet for `--alone` and the graphics card for as long as it was away. When it was the one that the group names as `alone`, no job started on the others until somebody typed `lease out`. Now all of it is free after three minutes in which the computer around it answers and sees nothing work inside. While it still sees something work there, it all waits as long as those jobs may take. The computer that keeps the queue needs 0.8.3 for this.
- While another landing of the same project ran with `--here` on a computer that went away, a landing waited until that computer was back. Now it waits no longer than the other one may take. A job could also wait for the same job of a computer that went away before its code had arrived.
- With `orb` or `orbctl` under `programs` in `lease.json`, Engine Room ran that command to ask for its version, which can start OrbStack. Now it only looks whether the command is there, so an entry with a version, such as `orb>=1`, fits no computer.
- With a repository under `stays` in a card, Engine Room looked for repositories in `~/OrbStack` too, where OrbStack shows the files of its virtual machines. Now it leaves that folder out.

## 0.8.2 (2026-12-30)

### Fixed

- `lease cpu` waited for ever without a word, also with `--now`, in a folder that lies below another Git repository whose `core.worktree` names that folder or one beside it. A linked worktree could hang so while the main clone of the same project worked. Now the job is handed in.
- A command that had not handed in its job said nothing about it, except when another project was looked through first. Now it says after a minute what this computer is doing, such as `lease: the job is not handed in yet after 1 minute: this computer looks through the code for passwords and keys`, and again when it is doing something else a minute later.
- `--now` had no limit for the work before the job is handed in. Now it gives up after five minutes, says what this computer was doing, and ends with 75.
- `lease` could wait for ever for a program that Git had started, such as a filter, when Git had ended or took longer than its limit of ten minutes. Now it waits two seconds after the last output once Git has ended, and at the limit the command says that Git could not be asked.

## 0.8.1 (2026-12-30)

### Added

- `lease status` says when little memory is free on a computer: `Anvil: only 4 GB are free of its memory. The brake for memory is on trial, so jobs still start there`. This brake would hold jobs back when less than 5 GB are free once, or less than 8 GB for five minutes, and let go when 10 GB were free for a minute, or after half an hour. For now it only writes down when it would have done so, in the same `<day>.brake.ndjson` as the other brake, with `"what": "memory"`. The least free memory of each hour stands there too. In `lease status --json` such a group has the new field `memory_brake`. The numbers are `brakeMemoryOnceGb`, `brakeMemoryGb`, `brakeMemoryMinutes`, `brakeMemoryMostMinutes`, `easeMemoryGb` and `easeMemorySeconds` in `tuning.json`. The computer that keeps the queue needs 0.8.1 for this, and the one where you type `lease status` needs it for the line.

### Changed

- Several commands of which nobody knew how much memory they take could start at once into the same free gigabytes. Now such a command counts with 2 GB, or with what others under its entry of `lease.json` took, until it has run for about a minute. After that it counts with what it holds. While one is in that first minute, a job that does not fit beside it waits, mostly for a minute or two. Several unknown ones start one after the other when there is no room for two. `--now` does not give up because of this, and no computer is rented or kept free for it. Another number can stand in `guessMemoryGb` in `tuning.json`, and with 0 a command without such an entry counts with none. The computer that keeps the queue needs 0.8.1 for this.
- A job goes to a free computer of your own before a rented one, also when others under its entry of `lease.json` took more memory than is free there.

### Fixed

- `lease status` showed the load of a computer that you may not see to whoever may see another one that shares its processor, such as a virtual machine on it. Now the line about the brake, and `brake` in `lease status --json`, are there only for whoever may see the computer whose load it is. The computer that keeps the queue needs 0.8.1 for this.
- A job with `--now` gave up when only the memory that others under its entry had taken was missing. Now it starts.

## 0.8.0 (2026-12-30)

### Added

- `lease status` says when more programs want the processors of a computer than those can serve: `Anvil: 41 programs want its 10 processors. The brake is on trial, so jobs still start there`. A later version will start no new job there while this lasts. This one starts every job as before, and only writes down when it would have held jobs back and when it would have let go, in `<day>.brake.ndjson` beside the record of ended jobs. In `lease status --json` such a group has the new field `brake`. The numbers are `brakeLoad`, `brakeSeconds`, `easeLoad`, `easeMinutes` and `easeCoreSeconds` in `tuning.json`. The computer that keeps the queue and the one that is watched both need 0.8.0 for this.

### Changed

- A command that has other words each time, such as `npm test src/tides.test.ts`, never counted as measured, so each one got two cores and no memory was set aside for it. Now it counts with what the last ten runs under the same entry of the project's `lease.json` used, when that entry ends with `*`: the cores and the memory that eight of ten runs need, and the middle of their times. This is only a guess, so a job waits for that much memory only while other jobs run there, and for half an hour at most (`agedMinutes`). No computer is ruled out because of it. A command whose own words have run before counts as it did. Numbers under `setAside` in the tuning still go first, and those that you wrote only for such commands may not be needed any more. The computer where you type the command and the one that keeps the queue both need 0.8.0 for this. Going back to an older version loses only what was learned for entries.

### Fixed

- On Linux, while `lease guard` was on, a test run that started its browser or its servers in a session of their own could use far more than a minute of processor time beside the queue, because their time did not count. Now it counts for the run. When the run has used its minute, the guard ends the run and leaves these programs alone, because one of them may be meant to stay.
- While `lease guard` was on, a test run that started a server for its own tests, such as `vite dev` or a script called `serve.py`, was never ended, however much processor time it used. Now such a run ends after its minute like any other. What you type as a watcher or a server, such as `npm run dev` or an `npm run test` that becomes `vitest --watch`, still goes on, but not a watcher that a script of your own starts, such as `node build.mjs` that becomes `tsc --watch`.

## 0.7.8 (2026-12-30)

### Added

- `install --queue <address> <port>` makes the key with which the computer that keeps the queue takes part in it, and lays it in both places: the file that `key_file` in `computer.json` names, and `~/.oma/engine-room/config/keys/` under the computer's `name`. A key that is there already stays. When only one of the two is there, the installer changes neither and says which is missing.
- In `lease check --json` each entry of `wrong` has the new field `say`: the sentence that `lease check` prints for a person, without the `lease: ` before it. A program can show it as it is.

### Changed

- A `server` without an `address` in `computer.json`, such as `"server": {}`, now means that this computer asks no queue, as when `server` is missing. Before, the installer refused such a file, and `lease check` called it wrong. An address that is wrong is still refused. `lease check` says so when the address is missing. A field in it that nobody knows, such as a misspelt `adress`, is still refused.

### Fixed

- When the service of the queue was installed but did not run, typing the installer of the same version again said that all was there and left the queue stopped. Now it starts the queue. When that does not get ready, the program that runs the jobs of this computer starts all the same.
- A job on the graphics card counted with no cores, also when it kept one or two of them busy all the time, so the queue gave these cores to other jobs a second time. Now the cores that such a job uses, on average over a few minutes, are not given to other jobs while it runs, also on computers that share the processor, and there also while the queue does not answer. The job itself still waits for no cores.
- The key of the renting service lay in clear text in the state of the queue, `~/.oma/engine-room/data/queue/line`, and so in every copy of that file. Now it lies only in `~/.oma/engine-room/config/boat-key`, which your account alone can read. The queue moves it there when it starts, in place of whatever that file holds. Delete copies of the state that you have made, and files called `line.damaged-…` beside it, because they still hold the key. After going back to 0.7.7, `lease rent limit` asks for the key again, because that version does not read the file.
- After the renting service had refused the key, only `lease rent limit` could give another one. Now you can also write it into `~/.oma/engine-room/config/boat-key`, and renting goes on by itself within about a minute.
- When a container of a job ran as another user and wrote into `$TMPDIR`, the temporary folder and the folder of the run stayed on the disk for good. Now Docker gives the files back and both go, also those that an earlier version left.
- On a Mac the jobs took the processor from your own programs as if they were just as important, so a virtual machine beside them could stand still for minutes. Now a job there steps back behind your programs with all that it starts, as it does on Linux, and also with `--here`. A virtual machine that the system runs in the same class as the jobs shares the processor with them and no longer waits behind them. A long job on a Mac can take longer now, also when nothing else runs: on a Mac with 4 fast and 6 slow cores about a quarter with all cores. A command with `--alone` keeps its speed.

## 0.7.7 (2026-12-30)

### Fixed

- The files that jobs brought home had no limit on their size, only on their age, so a day of large builds could fill the disk with gigabytes of them. Now those of all jobs keep to 3 GB together: above that the oldest go first, also before their 3 days are over, but none that came less than an hour ago, nor the newest. Copy a result that you need for longer to another place.
- A command with `"needs": ["memory"]` counted with 7 GB only until its first run. After that only what was measured counted, and memory that cannot be measured, such as that of a virtual machine that the system starts beside the job, was lost: two such jobs could start side by side without enough memory for both. Now such a job counts with 7 GB at least, and with more when its runs held more.

## 0.7.6 (2026-12-30)

### Before you upgrade

- Going back from 0.7.6 to an older version is safe only when `lease status` shows no job that runs or waits. The older version cannot read files that are still on their way back, and their job would never end.

### Added

- `rented/picture` takes a script of yours as an optional third word: `rented/picture <folder of a release> <name> <script>`. It runs once on the rented computer before the picture is saved, so that the picture holds programs that your projects need. When it fails or takes more than 10 minutes, no picture is made. Put no password or key into it: what it leaves behind stays in the picture.
- When one of the last steps of `rented/picture` on the rented computer fails, such as a connection that times out, it is tried once more before the picture is given up.

### Fixed

- A job on a rented computer that had just come from a kept picture could lose its files or its way to Docker in the middle of its work, for example with `Cannot connect to the Docker daemon`. The renting service swaps the disk under such a computer soon after it has started. Engine Room is now installed there only after that, so no job runs before it. A picture made with an earlier version has to be made anew with `rented/picture`.
- A folder of 5,000 files that a job on another computer brought back took about six minutes on its way, because each file travelled by itself. Small files now travel together, and such a folder takes about as long as its size needs. The computer that runs the job, the one that keeps the queue and the one where you typed the command all need 0.7.6 for this. An older one among them still sends or takes one file at a time.
- A job that brought back a file `a.new` before a file `a` lost `a.new`, and its result did not say so. Now both come back. A file that cannot be written where it comes home is reported as missing.
- The renting service allows only so many starts of computers a day, and Engine Room could use them up long before the money, because a rented computer went as soon as its project had no job waiting. Now it stays for 15 minutes, and for 30 when fewer than 50 starts of the last 24 hours are left. That time is paid, and counts in the limits of the day and the month. An empty computer goes at once when its place or its money is what keeps a job from another one, and after `lease rent off`.
- After any refused start Engine Room rented nothing for half an hour and said that no more computers come today, also when only the starts of the minute or the hour were used up. Now it goes on at the moment that the renting service names, and speaks of today only when the service says that the starts of 24 hours are used up.
- A job that names a program which rented computers lack brought two of them in vain, and so did each further job with the same program. Now none comes for any job that names it, once one rented computer has said that it lacks it, and the job says so. That holds until another picture is named in `rented-from`, a rented computer has the program, somebody types `lease rent on` or `lease rent limit`, or 24 hours have passed.
- `lease status` did not say why a job waited while no more computers were rented. Now its line `rented` says why, and when it goes on, as `lease rent` does.

## 0.7.5 (2026-12-30)

### Fixed

- A computer could stand empty for half an hour for a job with `--alone` that could not begin there, because work outside the queue left it too few cores, while other jobs waited. Now a computer is kept for such a job only when nothing but jobs is in its way. Until these are over, others still begin when they end sooner, also when one that runs takes longer than usual. When everything takes its usual time, the computer is closed to the others for two minutes at most.
- An ordinary job that had waited for half an hour kept a computer empty in the same way, when work outside the queue left it less than half of its cores. Now the others go on there until it has waited for an hour and begins with what is free.
- A job with `--alone` that waits for memory or cores which work outside the queue holds now says so, also while other jobs run there. Before, it said only that it wants quiet.
- A job whose command has no `rent` in the `lease.json` of its project waited for a rented computer that could never come, and nothing said so: `not_rented` in `lease status --json` was `null`. It is `project-says-no` again. While renting is on, `lease status` and the waiting command now say of each job that no rented computer takes why that is: `no rented computer takes it, because the card of its area does not allow it`. A reason for which `not_rented` has no code stands in the new field `never_rented`. `lease rent` writes `up to 7 · there: 3` in place of `wanted: 7 · there: 3`, because it is the most there may be; the field `wanted` keeps its name. One rented computer whose Docker does not work no longer shuts a job out of all others: that takes three different ones.

## 0.7.4 (2026-12-30)

### Fixed

- When jobs of several projects waited, the project whose jobs stood first could get every rented computer, and the others got none. The next computer now goes to the project that has the fewest. When all that are wanted are there, a project with two or more gives one up for a project that has none and whose job has waited for three minutes. That computer ends the job that it runs first, and it has been there for at least ten minutes.
- A job that usually takes less than a minute, or that was typed with `--short`, never brought a rented computer, however long it waited. Now one comes when the job has waited for three minutes, or when the short jobs of its project that wait make up two minutes of work together.
- A job that waited because of another one with `--alone` read only that it `cannot run this job beside what runs there`, or that it waits for free cores. Now the waiting command and `lease status` name the job with `--alone`, its project, and since when it runs: `Anvil runs job 495 of brook/harbour alone since 14:03`. They also say when a computer is kept for such a job, and when it runs on another computer that shares the processor. In `lease status --json` an entry of `reasons` has the new field `alone` for it. The computer that keeps the queue and the one where you read it both need 0.7.4 for this.

## 0.7.3 (2026-12-30)

### Fixed

- `lease` itself used so much of the processor that the queue could take several commands typed at once for work beside it, and hold their own jobs back. A command now starts in about a fifth of the processor time, several commands in a repository that is new to `lease` copy its history only once, and the look for passwords takes less.

## 0.7.2 (2026-12-30)

### Changed

- `lease status` now shows the title of every job on the computer where it was typed. Before, a computer without a queue showed only the command, and a job of which the queue hears only numbers stood there with its folder and its command, and without the name that `--as`, `LEASE_WHO` or `who` gave it. The queue and other computers still do not hear that name. In `lease status --json` each entry of `own` has the new field `title`.

### Fixed

- On a Mac, `lease guard` left a test run alone when only programs of macOS itself worked in it, such as `bash test.sh` with a loop in the script. It now ends such a run too, after the same minute of processor time. The plugin cannot tell the agent about this end, so `lease guard` has the lines.
- On a Mac, a program named in `own_programs` that a job had started could count as your own, and then memory was kept for it. That happened when the program shows its variables to nobody. It now counts as part of the job.
- A job that names `docker` ended red when its way to Docker did not work at the moment in which it began, with `Cannot connect to the Docker daemon`. It now waits up to about ten seconds for it, and then goes back into the queue. That computer gets no such job until a container has started there again.

## 0.7.1 (2026-12-29)

### Added

- An entry of `own_programs` in `computer.json` can have `with`: words that must all stand among the arguments of the program, such as `{ "program": "python3.12", "with": ["main.py", "3941"], "memory_gb": 30 }`. So memory is kept for one script and not for everything that the same Python runs. Update the computer before you write it there: 0.7.0 passes over `with` and keeps the memory for every program with that file.

## 0.7.0 (2026-12-29)

### For the agent that updates

- **Why:** the plugin has a new version, 1.1.0. Without it an agent on a Mac does not hear what the guard has ended.
- **Do:** in Codex type `codex plugin add engine-room@engine-room-marketplace`, and let the person trust its hooks once more with `/hooks`. In Claude Code and Copilot CLI update the plugin the way each of them does it.
- **Only when:** the plugin is installed there. The computer that keeps the queue is updated first.
- **Restarts:** the two services of Engine Room for a moment; jobs go on. A session that runs has the new plugin only after it begins anew.
- **Check:** `lease check` says that the installation is whole, version 0.7.0.

### Added

- On a Mac, an agent in Claude Code or GitHub Copilot CLI now hears that `lease guard` has ended its command, why, and what to type in its place. Before, it saw only the exit code 143. This needs the new plugin. Codex cannot run a hook only after a failed command, so there `lease guard` still has these lines.
- `own_programs` in `computer.json` names programs of yours that take much memory, such as `[{ "program": "image-model", "memory_gb": 27 }]`. While one runs outside of a job, the queue keeps that memory for it, on every computer that shares it. A job that waits for this reason says that memory is kept for the person's own work there. The name of the program is shown only in `lease status` on the computer where it runs. That computer and the one that keeps the queue both need 0.7.0 for this.
- `who` in `computer.json` names a program of yours that prints who types a job, such as `["/home/alice/bin/who-types"]`. `lease` asks it when neither `--as` nor `LEASE_WHO` says a name, and waits a second at most.

### Changed

- When the queue refuses the code of a job, the command says so while the job waits, once, and gives the reason. Before, it only named the computer that it waited for, and the refusal came to light when the job could not run. The computer that keeps the queue needs 0.7.0 for this.

### Fixed

- On a computer in a queue, `lease check` typed right after an installation could report that the program that runs the jobs does not answer. The installer now waits until that program is ready. After a minute without it, the installer says so, names the log, and ends with 0.

## 0.6.1 (2026-12-29)

### Added

- `lease help fault` says how to report a fault of Engine Room itself, and what to leave out of the report. `lease help agents` names it in its last line.

### Changed

- When a limit in `tuning.json` keeps a job waiting, `lease status` and the waiting command name that limit, such as "Anvil is held to 1 job at once by the tuning". Before, they said that the job needs free cores, also while cores were free. `lease status --json` has it as `tuned`.
- In a group of computers that share a processor, `lease status` names the computer on which a job runs when the line begins with another name: `Heron cpu (6 of 8 cores given): runs on Mill, 2 cores`.

### Fixed

- A job ended with "The command did not run" when the queue refused its code, also when the computer where you typed it could have run it. It now waits for that computer and runs there. It ends only when that computer can never run it, such as a job for Linux typed on a Mac. The refused code still goes to no other computer.
- When such a job ends, the line gives the true reason, as far as the queue knows it. It always blamed a card before, or a password. It also says how to run the command in your own folder.
- `lease status` told the name of a computer that the reader may not see, when a job that they may see ran there. The lines no longer name it, and in `--json` the `on` of that run is `null`.

## 0.6.0 (2026-12-29)

The first public version. Engine Room lets heavy commands take turns, so that agents who work side by side do not slow each other down.

### Added

- `lease cpu -- <command>` waits for its turn, runs the command on a copy of your code, and gives back its output and its exit code. `lease gpu -- <command>` does the same for the graphics card. On one laptop one job runs at a time.
- A job goes on when the command that started it is cut. `lease wait <number>` gives its result, `lease cancel <number>` ends it, and `lease status` shows what runs and what waits.
- A command that hangs is ended after 5 minutes without work or output, and any command after 30 minutes. `--minutes` allows more.
- `lease --here cpu -- <command>` runs in your own folder, to repeat what has just failed or for what cannot run on a copy.
- `lease.json` in a repository says what its commands need, which files come back and how long a command may run. A command named there that has passed is not run again on the same code for 24 hours, unless you type `--again`.
- `lease guard on` ends test runs, builds and checks that an agent starts beside the queue. It is off until you type that.
- `lease report` shows which commands waited, for how long and for what.
- A plugin for Claude Code, Codex and GitHub Copilot CLI tells agents about `lease` at the start of a session. `lease help agents` prints a text for any other agent.
- Several computers can share one queue over a private network. You write their keys and settings by hand, as the README shows. `lease share`, `lease join` and `lease key` from the design are not in this version.
- A card for each area of your work says which code may leave a computer and which computers may run it. Code that no card names stays where it is.
- The queue can rent Linux computers at boat.dev, within a limit for a day and for a month that you set with `lease rent limit <day> <month>`. Without a limit it rents nothing.
- `lease help trust` says what a job can do, what leaves a computer and how long everything is kept.
- `lease check` says whether the installation on this computer is whole, and changes nothing. `--json` gives the same for a program.
- The install line brings a newer version when you type it again, or a chosen one with `--from`. It takes Engine Room off with `--remove`, and the installed copy of the installer does that without a download.

### Not tried

- Nobody has followed the README's steps for several computers word by word on separate computers yet.
- It has not run on an Intel Mac.

### Security

- A job runs in your account and can do whatever you can. Engine Room does not hold back a package that means harm.
