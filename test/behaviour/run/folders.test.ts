import assert from 'node:assert/strict';
import test from 'node:test';
import { isFolder } from '../../../src/run/domain/granted.ts';

test('a volume counts as a folder of the computer unless it is known to be none', () => {
  const none = [null, undefined, {}, { size: '1g' }, { type: 'tmpfs', device: 'tmpfs', o: 'size=1m' }, { type: 'nfs', device: ':/a', o: 'addr=192.0.2.7' }, { type: 'cifs', device: '//192.0.2.7/a' }];
  const folders = [{ type: 'none', o: 'bind', device: '/srv/a' }, { type: 'none', o: 'bind', device: 'srv/a' }, { type: 'overlay', device: 'overlay', o: 'lowerdir=/srv/a' }, { type: 'cifs', device: '/srv/a' }, { type: 'tmpfs', device: '/srv/a' }, { type: 'ext4', device: '/dev/sda1' }, { o: 'bind' }, { invented: '1' }];
  assert.deepEqual([none.filter(isFolder), folders.filter((one) => !isFolder(one))], [[], []]);
});
