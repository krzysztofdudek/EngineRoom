#!/bin/sh
# The first program of the container. It takes the repository from its input, starts a systemd for the account alice, has the tests run
# under it, and ends as they do. Its input stays open for as long as somebody waits for them, so the container never outlives its command.
#   start.sh <bytes of the packed repository> <words for test/real.mjs>…
set -e
size=$1; shift
# A systemd for one account starts only where this folder says that the system has one.
mkdir -p /work /run/user/1000 /run/systemd/system
head -c "$size" | tar -x -C /work
chown -R alice:alice /work /run/user/1000
chmod 700 /run/user/1000
exec 3<&0
(cat > /dev/null; kill -KILL -1) <&3 &

# The groups lie where a whole Linux lays them for an account, because the programs look for them there. One that hands controllers on may hold
# no program itself. The cores are held below the first group: the programs would take a limit there for the number of processors.
groups=/sys/fs/cgroup
mkdir "$groups/first"
for one in $(cat "$groups/cgroup.procs"); do echo "$one" > "$groups/first/cgroup.procs" 2> /dev/null || true; done
at=$groups
for part in user.slice user-1000.slice user@1000.service; do
  for one in $(cat "$at/cgroup.controllers"); do echo "+$one" > "$at/cgroup.subtree_control"; done
  at=$at/$part
  mkdir "$at"
done
echo "${CORES}00000 100000" > "$groups/user.slice/cpu.max"
chown alice "$at" "$at/cgroup.procs" "$at/cgroup.subtree_control" "$at/cgroup.threads"

as() { setpriv --reuid=1000 --regid=1000 --init-groups --bounding-set=-all --inh-caps=-all env -i HOME=/home/alice USER=alice LOGNAME=alice SHELL=/bin/bash LANG=C.UTF-8 PATH=/usr/local/bin:/usr/bin:/bin XDG_RUNTIME_DIR=/run/user/1000 DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus "$@"; }
# Only an administrator moves a program into that group, so the shell goes there first and becomes systemd then.
(sh -c 'echo $PPID' > "$at/cgroup.procs"; as /usr/lib/systemd/systemd --user) > /tmp/systemd.txt 2>&1 < /dev/null &
while ! as systemctl --user is-active --quiet default.target 2> /dev/null; do
  kill -0 $! 2> /dev/null || { echo 'systemd did not start in the container:'; cat /tmp/systemd.txt; exit 1; }
  sleep 0.05
done
# The Docker of this computer, where a worker looks for it. The tests start others beside it. It knows nothing of the one outside.
install -d -o alice /srv/docker
as systemd-run --user --collect --quiet unshare --user --map-root-user --mount --net --pid --fork --kill-child --mount-proc --cgroup /work/test/driver/dock/start.sh /srv/docker
ln -s /srv/docker/docker.sock /run/docker.sock
tries=0
while ! as docker version > /dev/null 2>&1; do
  tries=$((tries + 1))
  [ "$tries" -lt 600 ] || { echo 'Docker did not start in the container'; exit 1; }
  sleep 0.05
done
set +e
as systemd-run --user --pipe --wait --collect --quiet --working-directory=/work --setenv=LEASE_CORES="$CORES" /usr/bin/node test/real.mjs --in-this-container "$@" < /dev/null
exit $?
