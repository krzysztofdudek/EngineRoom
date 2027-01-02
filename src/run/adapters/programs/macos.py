# Says what macOS knows of the programs that run, and ends one of them, for the worker beside it. One line for each line it hears.
#   look                          everybody by the number that the system gives only once, that of whoever has started it, the
#                                 number of the process and its coalition; of the programs of this account the rest; and `boot`,
#                                 which is another one each time the Mac has started
#   writes <start> <number> ...   of each of these programs its `start` and the files that it has open for writing
#   end <start> <number> <how>    looks once more whose the number of the process is, in the same breath in which it ends it.
#                                 Never one whose file is the argument of this program
# The numbers of what it asks are those of sys/proc_info.h and sys/sysctl.h. Texts are bytes, so they go out as Latin-1.
import ctypes, json, os, struct, sys
lib, c = ctypes.CDLL('/usr/lib/libproc.dylib'), ctypes.CDLL(None)
SPARED = os.fsencode(sys.argv[1])
me, account, room = os.getpid(), os.getuid(), ctypes.create_string_buffer(1 << 20)
def boot():
    b, n = ctypes.create_string_buffer(64), ctypes.c_size_t(64)
    return b.value.decode() if c.sysctlbyname(b'kern.bootsessionuuid', b, ctypes.byref(n), None, ctypes.c_size_t(0)) == 0 else ''
BOOT = boot()
def ask(p, what, size):
    b = ctypes.create_string_buffer(size)
    return b.raw[:n] if (n := lib.proc_pidinfo(p, what, ctypes.c_uint64(0), b, size)) > 0 else None
def line(p):
    b = ask(p, 17, 56)
    return struct.unpack_from('<2Q', b, 16) if b else None
def file(p): return room.raw[:n] if (n := lib.proc_pidpath(p, room, 4096)) > 0 else b''
def words(p):
    n = ctypes.c_size_t(len(room))
    if c.sysctl((ctypes.c_int * 3)(1, 49, p), 3, room, ctypes.byref(n), None, ctypes.c_size_t(0)) != 0 or n.value < 5: return [], b''
    raw = ctypes.string_at(room, n.value)
    count, rest = struct.unpack_from('<i', raw)[0], raw[4:]
    said = rest[max(rest.find(b'\0'), 0):].lstrip(b'\0').split(b'\0')
    return said[:count], next((one[7:] for one in said[count:] if one.startswith(b'TMPDIR=')), b'')
def writes(start, p):
    b, out = ask(p, 1, max(lib.proc_pidinfo(p, 1, ctypes.c_uint64(0), None, 0), 0) + 256) or b'', []
    for i in range(0, len(b) - 7, 8):
        number, kind = struct.unpack_from('<iI', b, i)
        if kind != 1: continue
        v = ctypes.create_string_buffer(1200)
        if lib.proc_pidfdinfo(p, number, 2, v, 1200) < 1200: continue
        if struct.unpack_from('<I', v)[0] & 2 and struct.unpack_from('<H', v, 28)[0] & 0o170000 == 0o100000: out.append(v.raw[176:].split(b'\0')[0].decode('latin-1'))
    at = line(p)
    return [start, out if at and at[0] == start else []]
def session(p):
    try: return os.getsid(p)
    except OSError: return 0
def look():
    size = lib.proc_listpids(1, 0, None, 0) + 4096
    b = (ctypes.c_int * (size // 4))()
    everybody, own = [], []
    for p in b[:lib.proc_listpids(1, 0, b, size) // 4]:
        at, group = line(p), ask(p, 20, 40)
        if not at: continue
        coalition = struct.unpack_from('<Q', group)[0] if group else 0
        everybody.append((*at, p, coalition))
        b3 = ask(p, 3, 136)
        if not b3 or p == me: continue
        state, parent, owner, processes = (struct.unpack_from('<I', b3, i)[0] for i in (4, 16, 20, 100))
        if owner != account or state == 5: continue
        (said, tmp), at9 = words(p), ask(p, 9, 2352)
        t = lambda one: one.decode('latin-1')
        own.append(dict(number=p, start=at[0], by=at[1], parent=parent, coalition=coalition, processes=processes, session=session(p),
            words=[t(one) for one in said], file=t(file(p)), folder=t(at9[152:1176].split(b'\0')[0]) if at9 else '', tmpdir=t(tmp),
            terminal=struct.unpack_from('<I', b3, 108)[0] != 0xffffffff))
    return dict(me=me, boot=BOOT, everybody=everybody, own=own)
def end(start, p, how):
    at = line(p)
    if at and at[0] == start and p > 1 and file(p) != SPARED:
        try: os.kill(p, how)
        except OSError: pass
for order in sys.stdin:
    what, *numbers = order.split()
    numbers = [*map(int, numbers)]
    print(json.dumps(look() if what == 'look' else [writes(*one) for one in zip(*[iter(numbers)] * 2)] if what == 'writes' else end(*numbers)), flush=True)
