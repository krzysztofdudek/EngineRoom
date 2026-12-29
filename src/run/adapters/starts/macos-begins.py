# Stands in front of a worker that launchd has started, and becomes that worker: launchd can give nobody a connection as its input.
#   <door> <names of variables, with a space between them> <program> <its words> ...
# launchd adds variables of its own, among them the way to the keys that the person has opened. So only the named ones go on.
import os, socket, sys
door, names, *words = sys.argv[1:]
wire = socket.socket(socket.AF_UNIX)
wire.connect(door)
os.dup2(wire.fileno(), 0)
os.execve(words[0], words, {one: os.environ[one] for one in names.split() if one in os.environ})
