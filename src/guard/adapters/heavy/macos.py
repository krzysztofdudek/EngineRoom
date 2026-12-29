# Says what macOS knows of the programs of this account, and ends one of them, for the guard beside it. One line of JSON for each it hears:
#   {"what": "look", sessions}                              everybody, with the time that each has used, in milliseconds, and the values of the variables with these names
#   {"what": "files", numbers}, {"what": "holds", numbers}  the file that each runs, and the bytes of memory that it holds, or null
#   {"what": "end", number, start, words, "how": "force"}   looks once more whose the number is, in the same breath in which it ends it
# The numbers of what it asks are those of sys/proc_info.h, sys/resource.h and sys/sysctl.h. Texts are bytes, so they go out as Latin-1.
import ctypes, json, os, struct, sys
lib, c = ctypes.CDLL('/usr/lib/libproc.dylib'), ctypes.CDLL(None)
me, account, room = os.getpid(), os.getuid(), ctypes.create_string_buffer(1 << 20)
class Base(ctypes.Structure): _fields_ = [('number', ctypes.c_uint32), ('per', ctypes.c_uint32)]
base = Base()
c.mach_timebase_info(ctypes.byref(base))
ms = lambda ticks: ticks * base.number // base.per // 1000000
def ask(p, what, size):
    b = ctypes.create_string_buffer(size)
    return b.raw if lib.proc_pidinfo(p, what, ctypes.c_uint64(0), b, size) > 0 else None
def start(p):
    b = ask(p, 17, 56)
    return struct.unpack_from('<Q', b, 16)[0] if b else None
def words(p):
    n = ctypes.c_size_t(len(room))
    if c.sysctl((ctypes.c_int * 3)(1, 49, p), 3, room, ctypes.byref(n), None, ctypes.c_size_t(0)) != 0 or n.value < 5: return None, []
    raw = ctypes.string_at(room, n.value)
    count, rest = struct.unpack_from('<i', raw)[0], raw[4:]
    said = rest[max(rest.find(b'\0'), 0):].lstrip(b'\0').split(b'\0')
    return [one.decode('latin-1') for one in said[:count]], said[count:]
def look(sessions):
    size = lib.proc_listpids(1, 0, None, 0) + 4096
    b = (ctypes.c_int * (size // 4))()
    out = []
    for p in b[:lib.proc_listpids(1, 0, b, size) // 4]:
        at, b3 = start(p), ask(p, 3, 136)
        if not at or not b3 or p == me: continue
        state, parent, owner = (struct.unpack_from('<I', b3, i)[0] for i in (4, 16, 20))
        if owner != account or state == 5: continue
        used = (ctypes.c_uint64 * 32)()
        if lib.proc_pid_rusage(p, 1, ctypes.byref(used)) != 0: continue
        (said, variables), at9 = words(p), ask(p, 9, 2352)
        out.append(dict(number=p, start=at, parent=parent, words=said or [], folder=at9[152:1176].split(b'\0')[0].decode('latin-1') if at9 else '', own=ms(used[2] + used[3]), gone=ms(used[12] + used[13]),
            job=said is None or any(one.startswith(b'LEASE_RUN=') and len(one) > 10 for one in variables),
            hidden=not any(b'=' in one for one in variables),
            sessions=[one[len(name) + 1:].decode('latin-1') for name in sessions for one in variables if one.startswith(name.encode() + b'=')]))
    return out
def file(p):
    b = ctypes.create_string_buffer(4096)
    return b.value.decode('latin-1') if lib.proc_pidpath(p, b, 4096) > 0 else None
def holds(p):
    used = (ctypes.c_uint64 * 32)()
    return used[9] if lib.proc_pid_rusage(p, 1, ctypes.byref(used)) == 0 else None
def answer(said):
    if said['what'] == 'look': return look(said['sessions'])
    if said['what'] == 'end': return end(said['number'], said['start'], said['words'], said['how'])
    return [(file if said['what'] == 'files' else holds)(p) for p in said['numbers']]
def end(number, start_, words_, how):
    if number > 1 and start(number) == start_ and (words(number)[0] or []) == words_:
        try: os.kill(number, 9 if how == 'force' else 15)
        except OSError: pass
for order in sys.stdin:
    print(json.dumps(answer(json.loads(order))), flush=True)
