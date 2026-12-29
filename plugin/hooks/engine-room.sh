#!/usr/bin/env bash
# engine-room.sh <claude|codex|copilot> <start|child>
# Hands the start of a session to the command lease, which has all the words, and lets go after two seconds.
# Bash 3.2 of macOS has to run it, and macOS has no `timeout`. That Bash also says on the error output that it has ended a program.
exec 2>/dev/null
host=$1 moment=$2
program=$(command -v lease) || program=$HOME/.local/bin/lease

if [ "$host" = copilot ]; then
  opens='{"additionalContext":"' closes='"}'
else
  event=SessionStart
  [ "$moment" = child ] && event=SubagentStart
  opens="{\"hookSpecificOutput\":{\"hookEventName\":\"$event\",\"additionalContext\":\"" closes='"}}'
fi

if [ -x "$program" ]; then
  # First comes the number of the program, so that one that hangs can be ended. The echo ends a line that has no end.
  late='' number='' answer=''
  { read -r number; IFS= read -r -t 2 answer || late=yes; } < <(sh -c 'echo "$$"; exec "$0" hook "$1" "$2"' "$program" "$moment" "$host" </dev/null; echo)
  if [ -z "$late" ]; then
    # A lease of before does not know the word, and what it says instead is for nobody here.
    case $answer in "$opens"*"$closes") [ ${#answer} -le 10000 ] && printf '%s\n' "$answer" ;; esac
    exit 0
  fi
  kill "$number"
fi

[ -e "$HOME/.oma/engine-room/config/computer.json" ] || exit 0
printf '%s%s%s\n' "$opens" 'On this computer heavy commands take turns through the command lease, but it does not answer now: run a whole test suite, a build or a render one after the other, never two at once, and tell the person that lease does not answer.' "$closes"
