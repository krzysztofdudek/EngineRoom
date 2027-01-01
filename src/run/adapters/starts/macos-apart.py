# Starts a program in a session of its own that is nobody's child, and with the same number all the time from then on.
#   <program> <its words> ... <names of its variables, with = between them>
# The words end with the names and not with the door of the worker, so that nobody takes this program for the worker.
# The python of a Mac adds variables of its own, so only the named ones go on.
import os, sys
*words, names = sys.argv[1:]
if os.fork():
    os._exit(0)
os.setsid()
os.execve(words[0], words, {one: os.environ[one] for one in names.split('=') if one in os.environ})
