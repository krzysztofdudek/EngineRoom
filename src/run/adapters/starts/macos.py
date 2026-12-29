# Says who stands in the coalitions of workers and what these have used, and ends them, for the receiver beside it. One line for each line
# it hears.
#   look <coalition> ...   of each: how many programs, whether the first of them is held still, its processor time and its memory
#   used <number> ...      the same of these programs together, with the time of their children that have ended
#   end <coalition> ...    ends every program in them, and looks again until there is none
# A program whose file is the argument of this one counts for nobody and is not ended. The numbers of what it asks are those of sys/proc_info.h and sys/resource.h.
import ctypes, json, os, struct, sys, time
lib, c = ctypes.CDLL('/usr/lib/libproc.dylib'), ctypes.CDLL(None)
used = c.coalition_info_resource_usage
used.argtypes = [ctypes.c_uint64, ctypes.c_void_p, ctypes.c_size_t]
scale = (ctypes.c_uint32 * 2)()
c.mach_timebase_info(scale)
room = ctypes.create_string_buffer(4096)
STOPPED, ENDED = 4, 5
SPARED = os.fsencode(sys.argv[1])
def ask(p, what, size):
    b = ctypes.create_string_buffer(size)
    return b if lib.proc_pidinfo(p, what, ctypes.c_uint64(0), b, size) > 0 else None
def coalition(p): return struct.unpack_from('<Q', b)[0] if (b := ask(p, 20, 40)) else 0
def state(p): return struct.unpack_from('<I', b, 4)[0] if (b := ask(p, 3, 136)) else 0
def spared(p): return lib.proc_pidpath(p, room, 4096) > 0 and room.value == SPARED
def mates(those):
    b = (ctypes.c_int * (lib.proc_listpids(1, 0, None, 0) // 4 + 1024))()
    out = {one: [] for one in those}
    for p in b[:lib.proc_listpids(1, 0, b, ctypes.sizeof(b)) // 4]:
        if p > 1 and (one := coalition(p)) in out and state(p) != ENDED and not spared(p) and (its := ask(p, 17, 56)):
            out[one].append((struct.unpack_from('<Q', its, 16)[0], p))
    return out
def worked(one):
    b = ctypes.create_string_buffer(64)
    return struct.unpack_from('<Q', b, 24)[0] * scale[0] / scale[1] / 1e6 if used(one, b, 64) == 0 else 0
def held(p):
    b = ctypes.create_string_buffer(512)
    return struct.unpack_from('<Q', b, 72)[0] if lib.proc_pid_rusage(p, 4, b) == 0 else 0
def time_of(p):
    b = ctypes.create_string_buffer(512)
    return sum(struct.unpack_from('<Q', b, at)[0] for at in (16, 24, 96, 104)) * scale[0] / scale[1] / 1e6 if lib.proc_pid_rusage(p, 4, b) == 0 else 0
def together(those):
    return dict(programs=len(those), still=bool(those) and state(those[0]) == STOPPED, worked=sum(map(time_of, those)), held=sum(map(held, those)))
def look(those):
    return {one: dict(programs=len(all), still=bool(all) and state(min(all)[1]) == STOPPED, worked=worked(one), held=sum(held(p) for _, p in all))
        for one, all in mates(those).items()}
# It never ends whoever stands beside it, whatever it is told: that is the receiver, or the terminal of the person.
def end(those):
    those = [one for one in those if one != coalition(os.getpid())]
    for _ in range(200):
        left = [(one, p) for one, all in mates(those).items() for _, p in all]
        if not left: return
        for one, p in left:
            try:
                if coalition(p) == one: os.kill(p, 9)
            except OSError: pass
        time.sleep(0.01)
for order in sys.stdin:
    what, *numbers = order.split()
    those = [int(one) for one in numbers]
    print(json.dumps(look(those) if what == 'look' else together(those) if what == 'used' else end(those)), flush=True)
