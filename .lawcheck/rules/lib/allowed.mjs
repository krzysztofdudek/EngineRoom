// The exceptions of the law. Each one lets something through, so each is a decision of the person who owns the project.

/** Packages without any contact with the outside that the inner code may import. */
export const PURE_PACKAGES = [];

/** What a test of behaviour may import from outside the repository. */
export const TEST_PACKAGES = ['node:test', 'node:assert', 'node:assert/strict'];

/** What the inner code may throw, with the end of the path of the file that declares it: a fault, which only a defect can cause. */
export const THROWN = { fault: 'shared/domain/fault.ts' };

/** Real addresses that everybody knows and this repository may name, as 'host': 'why'. */
export const KNOWN_PLACES = {
  'github.com': 'the installer brings its archive from there; whose repository it may be stands below',
  'registry.npmjs.org': 'package-lock.json names it for each package that the tests need',
  'nodejs.org': 'where a Node comes from',
  'boat.dev': 'the one renting service that the program knows; its adapter asks there',
  'www.apple.com': 'the first lines of a service file of a Mac name a page there',
};

/** Ways that belong to a program and not to a person, as 'folder': 'whose'. What stands behind one is looked at. */
export const KNOWN_WAYS = {};

/** Public repositories on GitHub that may be named, as 'owner/name': 'why'. An owner alone would let private ones through. */
export const KNOWN_REPOSITORIES = { 'krzysztofdudek/engineroom': 'the public address of this repository', 'krzysztofdudek/lawcheck': 'the tool that reads this law' };

/** Home folders of the invented people of docs/design.md. */
export const INVENTED_HOMES = ['alice', 'bob', 'carol'];

/** Texts with letters outside English that a test needs, as 'text': 'what it tries'. */
export const FOREIGN_TEXTS = { 'Übung/Zażółć': 'a folder with letters outside English' };
