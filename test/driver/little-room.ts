// Read by a program that ships before its own code. As soon as a file `memory` lies in its home, that stands where the system says how
// much memory there is, so a computer can seem to have hardly any left without anybody filling it.
import promises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';

const { readFile } = promises;
const says = `${process.env.HOME}/memory`;
const reads = (path: unknown, ...how: readonly unknown[]) => path === '/proc/meminfo'
  ? Reflect.apply(readFile, promises, [says, ...how]).catch(() => Reflect.apply(readFile, promises, [path, ...how]))
  : Reflect.apply(readFile, promises, [path, ...how]);
promises.readFile = reads as typeof readFile;
syncBuiltinESMExports();
