import type { Says } from '../domain/says.ts';
import { check } from './check.ts';
import { cleanInFolder, noSettings, noSuchCommand, note, refused, saysNotWhat, stays } from './asked.ts';
import { noLine, wrongSetting } from './begin.ts';
import { codeStays, didNotRun, fullDisk, goesOnInside, hadCompany, hung, lastResort, noDoor, notFound, notNow, notStarted, over, redElsewhere, stoodStill, replaced, tooLong, withdrawn } from './ending.ts';
import { guardEnded, guardNotKept, guardStands } from './guard.ts';
import { agents, fault, help, session, trust } from './help.ts';
import { format, report, tried } from './report.ts';
import { asksKey, noKey, onlyQueueRents, rentAlone, rented, rentLimit, rentNotKept, rentNotWritten, rentOff, rentOn, rentSize } from './rented.ts';
import { back, beganOnKept, fewerCores, files, filesLeft, lacks, notClean, olderRuns, runs, share, filesChanged, runsAgain, runsInFolder, same, usualSize, withoutItsPair } from './run.ts';
import { noSettingsHere, settingChoice, settingNotSet, settings, settingSet, settingTried, settingWords } from './settings.ts';
import { briefly } from './briefly.ts';
import { status } from './status.ts';
import { goesFirst, goesOn, hasMode, isPaused, keepsOff, noOtherComputer } from './by-hand.ts';
import { cancelled, hasLeft, hasNotLeft, isFirst, isIn, isOut, later, onlyOwnProjects, onlyQueueSteers, noReceiver, notDone, orderUnsure, resultNotPut, onlyItself, outOrInUnsure, wrongWords } from './typed.ts';
import { anHour, cut, cutBetween, cutEarly, cutTied, handedIn, looksLater, notHandedIn, notNowHere, otherIsFree, outputLate, ownLine, queueAnswers, queueSilent, queueTrouble, stands, waitsFor } from './waiting.ts';

type Lines = { readonly [S in Says['say']]: (facts: Extract<Says, { say: S }>) => string };
const LINES: Lines = {
  settings, 'setting-words': settingWords, 'setting-choice': settingChoice, 'no-settings-here': noSettingsHere, 'setting-set': settingSet, 'setting-tried': settingTried, 'setting-not-set': settingNotSet,
  'clean-in-folder': cleanInFolder, 'no-settings': noSettings, 'no-such-command': noSuchCommand, stays, refused, 'says-not-what': saysNotWhat, 'wrong-setting': wrongSetting, note,
  'looks-later': looksLater, 'not-handed-in': notHandedIn, 'not-now-here': notNowHere, 'handed-in': handedIn, stands, 'waits-for': waitsFor, 'other-system': otherIsFree, 'code-stays': codeStays, 'own-line': ownLine, 'queue-silent': queueSilent, 'queue-trouble': queueTrouble, 'queue-answers': queueAnswers, 'output-late': outputLate, 'an-hour': anHour, cut, 'cut-early': cutEarly, 'cut-between': cutBetween, 'cut-tied': cutTied,
  runs, share, 'runs-in-folder': runsInFolder, 'fewer-cores': fewerCores, 'usual-size': usualSize, 'began-on-kept': beganOnKept, 'not-clean': notClean, 'files-changed': filesChanged, 'runs-again': runsAgain, 'without-its-pair': withoutItsPair, back, same, 'older-runs': olderRuns, files, 'files-left': filesLeft, lacks, 'not-found': notFound,
  'had-company': hadCompany, 'stood-still': stoodStill, 'red-elsewhere': redElsewhere, 'too-long': tooLong, hung, 'goes-on-inside': goesOnInside, 'no-door': noDoor, 'full-disk': fullDisk, 'last-resort': lastResort, over, withdrawn, replaced, 'not-now': notNow, 'did-not-run': didNotRun, 'no-line': noLine, 'not-started': notStarted,
  cancelled, 'is-first': isFirst, 'is-out': isOut, 'is-in': isIn, 'out-or-in-unsure': outOrInUnsure, 'has-left': hasLeft, 'has-not-left': hasNotLeft, 'is-paused': isPaused, 'goes-on': goesOn, 'has-mode': hasMode, 'goes-first': goesFirst, 'keeps-off': keepsOff, 'no-other-computer': noOtherComputer, 'only-itself': onlyItself, 'only-queue-steers': onlyQueueSteers, 'only-own-projects': onlyOwnProjects, 'not-done': notDone, 'no-receiver': noReceiver, 'order-unsure': orderUnsure, 'result-not-put': resultNotPut, status, 'status-short': briefly, guard: guardStands, 'guard-ended': guardEnded, 'guard-not-kept': guardNotKept, rented, 'rent-limit': rentLimit, 'rent-on': rentOn, 'rent-off': rentOff, 'rent-size': rentSize, 'rent-not-kept': rentNotKept, 'rent-not-written': rentNotWritten, 'rent-alone': rentAlone, 'only-queue-rents': onlyQueueRents, 'asks-key': asksKey, 'no-key': noKey, report, format, tried, help, agents, session, trust, fault, check, 'wrong-words': wrongWords, later,
};
/** Makes the line of a code. Nobody else holds a sentence. */
export const say = (what: Says): string => (LINES[what.say] as (facts: Says) => string)(what);
