# A whole small Linux for the real tests that need a namespace of their own: the parts of a Docker, and a systemd for one account.
FROM ubuntu:26.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl dbus-user-session docker.io docker-buildx docker-compose-v2 git iproute2 libatomic1 openssh-client procps python3 systemd util-linux xz-utils zstd \
 && rm -rf /var/lib/apt/lists/*
ARG NODE=26.10.0
RUN case $(uname -m) in x86_64) of=x64;; aarch64) of=arm64;; esac \
 && cd /tmp && curl -fsSO "https://nodejs.org/dist/v$NODE/node-v$NODE-linux-$of.tar.xz" \
 && curl -fsS "https://nodejs.org/dist/v$NODE/SHASUMS256.txt" | grep " node-v$NODE-linux-$of.tar.xz$" | sha256sum -c \
 && tar -xJf "node-v$NODE-linux-$of.tar.xz" -C /usr --strip-components=1 --wildcards '*/bin/node' && rm node-v*
RUN (userdel -r ubuntu || true) && useradd -m -u 1000 -s /bin/bash alice
COPY start.sh /start.sh
ENTRYPOINT ["/bin/sh", "/start.sh"]
