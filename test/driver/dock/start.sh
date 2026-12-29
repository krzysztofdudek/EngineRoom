#!/bin/sh
# Starts a Docker of its own in a namespace that is thrown away. It knows nothing of the Docker of this computer.
#   start.sh <its folder> [--rootless]
at=$1 here=$(dirname "$(realpath "$0")")
mount -t tmpfs none /run && mkdir -p /run/own/kit "$at/home" && ip link set lo up || exit 1
export PATH="$here:/usr/sbin:/usr/bin:/sbin:/bin" HOME="$at/home" XDG_RUNTIME_DIR=/run/own USER=someone
if [ "$2" ]; then
  export ROOTLESSKIT_STATE_DIR=/run/own/kit
  without-root.py /run/own/kit/api.sock &
  while ! [ -S /run/own/kit/api.sock ]; do sleep 0.01; done
fi
echo '{"features":{"containerd-snapshotter":true},"runtimes":{"own":{"path":"'"$here"'/runc.py"}},"default-runtime":"own"}' > "$at/settings.json"
exec dockerd -H "unix://$at/docker.sock" --group root --config-file "$at/settings.json" --exec-root /run/own/docker --data-root "$at/data" \
  -p /run/own/docker.pid --storage-driver native --iptables=false --ip6tables=false $2
