// Read by a program that ships before its own code: test/driver/shipped.ts says with what. Its clock runs so many times as fast, so its
// limits and pauses pass sooner. What it does with other programs, with files and with the network stays as it is. The time of day stays
// too, because files and Docker have it from the system.
import { enableCompileCache } from 'node:module';

const [times = '', modules = '', itself = ''] = new URL(import.meta.url).search.slice(1).split('&').map(decodeURIComponent);
const faster = Number(times);
if (!(faster >= 1)) throw new Error(`no speed: ${import.meta.url}`);
// Taking the types off is most of what a start costs. Node keeps what is left under what stands in the file.
if (modules) enableCompileCache(modules);
if (faster > 1) {
  const [passed, later, again] = [performance.now.bind(performance), setTimeout, setInterval];
  performance.now = () => passed() * faster;
  globalThis.setTimeout = Object.assign((what: () => void, after = 0, ...all: []) => later(what, after / faster, ...all), later);
  globalThis.setInterval = ((what: () => void, after = 0, ...all: []) => again(what, after / faster, ...all)) as typeof setInterval;
}
/** A program starts the next one of Engine Room by this name, so that one has the same. */
if (itself) process.execPath = itself;
