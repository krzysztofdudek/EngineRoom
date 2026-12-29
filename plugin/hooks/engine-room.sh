#!/usr/bin/env bash
# engine-room.sh <claude|codex|copilot> <start|child|failed>
# Hands the start of a session, or a command that failed, to the command lease, which has all the words, and lets go after two seconds.
# Bash 3.2 of macOS has to run it, and macOS has no `timeout`. That Bash also says on the error output that it has ended a program.
exec 2>/dev/null
host=$1 moment=$2
program=$(command -v lease) || program=$HOME/.local/bin/lease
# What the host says of a failed command goes on to lease. It is read to its end whoever wants it, or the host writes into nothing.
if [ "$moment" = failed ]; then trap 'cat >/dev/null' EXIT; else exec </dev/null; fi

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

# Whether the command was ended is not known, and a session has heard already that lease does not answer.
[ "$moment" != failed ] || exit 0
[ -e "$HOME/.oma/engine-room/config/computer.json" ] || exit 0
printf '%s%s%s\n' "$opens" 'On this computer heavy commands take turns through the command lease, but it does not answer now: run a whole test suite, a build or a render one after the other, never two at once, and tell the person that lease does not answer.' "$closes"
