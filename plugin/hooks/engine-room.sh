#!/usr/bin/env bash
# engine-room.sh <claude|codex|copilot> <start|child|failed>
# Hands the start of a session, or a command that failed, to the command lease, and lets go after two seconds.
# Bash 3.2 of macOS has to run it, and macOS has no `timeout`. That Bash also says on the error output that it has ended a program.
exec 2>/dev/null
host=$1 moment=$2
program=$(command -v lease) || program=$HOME/.local/bin/lease
# What the host says of a failed command goes on to lease. What lease leaves of it is read too, or the host writes into nothing. A
# host that never ends it is let go after the same two seconds, or a moment later when lease has used them all.
drains() {
  local reader tries=0
  cat <&0 >/dev/null &
  reader=$!
  while kill -0 "$reader"; do
    if [ "$SECONDS" -ge 2 ] && [ "$tries" -ge 4 ]; then kill "$reader"; wait "$reader"; return; fi
    tries=$((tries + 1))
    sleep 0.05
  done
}
if [ "$moment" = failed ]; then trap drains EXIT; else exec </dev/null; fi

case "$host $moment" in
  'copilot failed') opens='lease: ' closes='' ;;
  'copilot '*) opens='{"additionalContext":"' closes='"}' ;;
  *)
    event=SessionStart
    [ "$moment" = child ] && event=SubagentStart
    [ "$moment" = failed ] && event=PostToolUseFailure
    opens="{\"hookSpecificOutput\":{\"hookEventName\":\"$event\",\"additionalContext\":\"" closes='"}}' ;;
esac

if [ -x "$program" ]; then
  # First comes the number of the program, so that one that hangs can be ended. The echo ends a line that has no end.
  late='' number='' answer=''
  {
    read -r number
    IFS= read -r -t 2 answer || late=yes
    if [ "$host $moment" = 'copilot failed' ]; then
      case $answer in "$opens"*) while [ ${#answer} -le 10000 ] && IFS= read -r -t 2 line; do [ -z "$line" ] || answer=$answer$'\n'$line; done ;; esac
    fi
  } < <(sh -c 'echo "$$"; exec "$0" hook "$1" "$2"' "$program" "$moment" "$host"; echo)
  if [ -z "$late" ]; then
    # A lease of before does not know the word, and what it says instead is for nobody here.
    case $answer in "$opens"*"$closes") [ ${#answer} -le 10000 ] && printf '%s\n' "$answer" && [ -z "$closes" ] && exit 2 ;; esac
    # With 2 Copilot shows its agent what stands above, and with 0 it does not.
    exit 0
  fi
  kill "$number"
fi

# Whether the command was ended is not known, and saying so after every command that failed would help nobody.
[ "$moment" != failed ] || exit 0
if [ -n "${late-}" ] && [ -d "$HOME/.oma/engine-room" ]; then
  # A busy computer needs seconds to start lease, and just then an agent has to hear of the queue. These are the words of lease
  # itself, in src/words/sentences/help.ts, without what the queue would say. A test holds the two together.
  system=''
  case $(cat "$HOME/.oma/engine-room/config/computer.json") in *'"server"'*) system='--system any|linux|macos ' ;; esac
  printf '%s%s%s\n' "$opens" "Heavy commands on this computer take turns through the command lease: a whole test suite, a build, a render, a local model. In the root of the repository type: lease cpu $system-- <command>, or lease gpu -- <command>. Start it in the background and do not ask in between: it ends with the result. It runs on a copy of your files. One test file needs no lease, and a push or a release never goes through it. The rest: lease help agents" "$closes"
  exit 0
fi
[ -e "$HOME/.oma/engine-room/config/computer.json" ] || exit 0
printf '%s%s%s\n' "$opens" 'On this computer heavy commands take turns through the command lease, but it does not answer now: run a whole test suite, a build or a render one after the other, never two at once, and tell the person that lease does not answer.' "$closes"
