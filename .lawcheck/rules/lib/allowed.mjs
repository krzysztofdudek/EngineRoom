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
  'registry.npmjs.org': 'the trial fetches a package from it',
  'nodejs.org': 'where a Node comes from',
  'www.apple.com': 'the first lines of a service file of a Mac name a page there',
  'host.docker.internal': 'the way from a container to its computer, which the trial knocks at',
};

/** Ways that belong to a program and not to a person, as 'folder': 'whose'. What stands behind one is looked at. */
export const KNOWN_WAYS = {};

/** Public repositories on GitHub that may be named, as 'owner/name': 'why'. An owner alone would let private ones through. */
export const KNOWN_REPOSITORIES = { 'krzysztofdudek/engineroom': 'the public address of this repository', 'krzysztofdudek/lawcheck': 'the tool that reads this law' };

/** Home folders of the invented people of docs/design.md, and of the two accounts that the program makes. */
export const INVENTED_HOMES = ['alice', 'bob', 'carol'];

/** Networks that belong to nobody. The rule for the jobs' account has to name them, always with their size. */
export const NETWORKS = ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.168.0.0/16', '198.18.0.0/15', '224.0.0.0/4', '240.0.0.0/4', '::/128', '::1/128', '64:ff9b::/96', '64:ff9b:1::/48', '2000::/3', '2002::/16', 'fc00::/7', 'fe80::/10', 'fec0::/10', 'ff00::/8'];

/** Two addresses that the program made up. On a Mac a connection of a job to its own computer wears one, so that the filter knows it again. */
export const MARKS = ['127.61.0.1', 'fd61:6a6f:6273::1'];

/** Texts with letters outside English that a test needs, as 'text': 'what it tries'. */
export const FOREIGN_TEXTS = { 'Übung/Zażółć': 'a folder with letters outside English' };
