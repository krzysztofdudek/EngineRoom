// Read by a program that ships before its own code. Whatever else runs on the computer of the test, the program sees one with four processors on
// which nothing works beside its jobs, so when a job begins does not hang on how busy that computer is. On a Mac the memory stays the real one.
import promises from 'node:fs/promises';
import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';

const { readFile } = promises;
const [PROCESSORS, GROUP] = [4, '/sys/fs/cgroup'];
const SAYS: Readonly<Record<string, string>> = {
  '/proc/stat': 'cpu  0 0 0 0 0 0 0 0 0 0\n', '/proc/loadavg': '0.00 0.00 0.00 1/100 1000\n', '/proc/meminfo': 'MemTotal: 16000000 kB\nMemAvailable: 12000000 kB\n',
  [`${GROUP}/cpu.stat`]: 'usage_usec 0\n', [`${GROUP}/cpu.max`]: 'max 100000\n', [`${GROUP}/memory.current`]: '4096000000\n', [`${GROUP}/memory.stat`]: 'file 0\n',
};
promises.readFile = (async (path: unknown, ...how: readonly unknown[]) => SAYS[String(path)] ?? Reflect.apply(readFile, promises, [path, ...how])) as typeof readFile;
const calm = { model: '', speed: 0, times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 } };
os.cpus = () => Array.from({ length: PROCESSORS }, () => calm);
os.loadavg = () => [0, 0, 0];
syncBuiltinESMExports();
