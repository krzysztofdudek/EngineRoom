// Ends a run at once when this Node is too old. An older one warns of SQLite on the error output of every program, so tests go red one by
// one, and a release that is made with it brings that to everybody.

/** The same stands in `engines` of package.json, which a test may not read. */
const LEAST = '24.15.0';
const [has, wants] = [process.versions.node, LEAST].map((version) => version.split('.').map(Number));
const at = wants.findIndex((part, nth) => part !== has[nth]);
if (at >= 0 && has[at] < wants[at]) { console.log(`Engine Room needs Node ${LEAST} or newer here, and this is ${process.versions.node}. Nothing ran`); process.exit(1); }
