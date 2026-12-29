#!/usr/bin/python3 -I
# Stands before runc in a namespace of one account. It takes out of the settings of a container what only an administrator could set.
import json, os, sys
words = sys.argv[1:]
if 'create' in words:
    at = os.path.join(words[words.index('--bundle') + 1], 'config.json')
    with open(at) as file: said = json.load(file)
    for name in ('cgroupsPath', 'resources', 'maskedPaths', 'readonlyPaths', 'seccomp'): said['linux'].pop(name, None)
    said['process'].pop('oomScoreAdj', None)
    said['mounts'] = [{**one, 'options': [how for how in one.get('options', []) if not how.startswith(('gid=', 'uid='))]}
                      for one in said['mounts'] if one['type'] not in ('cgroup', 'sysfs', 'mqueue')]
    with open(at, 'w') as file: json.dump(said, file)
real = next(path for path in ('/usr/sbin/runc', '/usr/bin/runc') if os.path.exists(path))
os.execv(real, [real, *words])
