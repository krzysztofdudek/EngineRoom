# Says how a Mac is at this moment, for the receiver beside it: one line for each line it hears. It sums up and names nobody.
# The numbers of what it asks are those of mach/host_info.h, mach/vm_statistics.h, sys/proc_info.h, sys/resource.h and sys/codesign.h.
import ctypes, json, os, plistlib, struct, subprocess, sys
AT = '/System/Library/Frameworks/'
lib, c = ctypes.CDLL('/usr/lib/libproc.dylib'), ctypes.CDLL(None)
io, cf = (ctypes.CDLL(f'{AT}{one}.framework/{one}') for one in ('IOKit', 'CoreFoundation'))
P = ctypes.c_void_p
for name in ('IOPSCopyPowerSourcesInfo', 'IOPSGetProvidingPowerSourceType'): getattr(io, name).restype = P
io.IOPSGetProvidingPowerSourceType.argtypes = cf.CFRelease.argtypes = [P]
cf.CFStringGetCString.argtypes = [P, ctypes.c_char_p, ctypes.c_long, ctypes.c_uint32]
scale = (ctypes.c_uint32 * 2)()
c.mach_timebase_info(scale)
PAGE, HOST = ctypes.c_ulong.in_dll(c, 'vm_kernel_page_size').value, c.mach_host_self()
def number(name, kind):
    value, size = kind(), ctypes.c_size_t(ctypes.sizeof(kind))
    if c.sysctlbyname(name, ctypes.byref(value), ctypes.byref(size), None, ctypes.c_size_t(0)) != 0: raise OSError(name)
    return value.value
def pages():
    b, n = ctypes.create_string_buffer(400), ctypes.c_uint32(100)
    if c.host_statistics64(HOST, 4, b, ctypes.byref(n)) != 0: raise OSError('memory')
    at = lambda i: struct.unpack_from('<I', b, i)[0]
    return dict(size=PAGE, internal=at(140), purgeable=at(88), wired=at(12), compressor=at(128))
def battery():
    said, text = io.IOPSCopyPowerSourcesInfo(), ctypes.create_string_buffer(64)
    try: return bool(said) and bool(cf.CFStringGetCString(io.IOPSGetProvidingPowerSourceType(said), text, 64, 0x08000100)) and text.value != b'AC Power'
    finally:
        if said: cf.CFRelease(said)
heat = ctypes.c_int()
c.notify_register_check(b'com.apple.system.thermalpressurelevel', ctypes.byref(heat))
def pressure():
    level = ctypes.c_uint64()
    return level.value if c.notify_get_state(heat, ctypes.byref(level)) == 0 else 0
# A program hears only of changes while its loop runs, and this one has none. So a new one is asked each time.
def state():
    said = subprocess.run([sys.executable, '-I', '-S', __file__.replace('.py', '-heat.py')], capture_output=True, timeout=5).stdout.strip()
    return int(said) if said else None
# Only a program with this right can run a whole system inside this one, and so whoever has it is taken for one that does.
RIGHTS = ('com.apple.security.hypervisor', 'com.apple.private.hypervisor')
def may(p):
    size = 1 << 16
    for _ in range(2):
        b = ctypes.create_string_buffer(size)
        failed = c.csops(p, 7, b, ctypes.c_size_t(size)) != 0
        length = struct.unpack_from('>I', b, 4)[0]
        if failed and length > size: size = length; continue
        break
    if failed or b'hypervisor' not in b.raw[8:length]: return False
    try: rights = plistlib.loads(b.raw[8:length].rstrip(b'\0'))
    except Exception: return False
    return any(rights.get(one) is True for one in RIGHTS)
# By the number that the system gives a program only once: whether it may, and what it had used at the last look.
known, seen, worked = {}, {}, 0
def guests():
    global known, worked
    b = (ctypes.c_int * (lib.proc_listpids(1, 0, None, 0) // 4 + 1024))()
    now, held = {}, 0
    for p in b[:lib.proc_listpids(1, 0, b, ctypes.sizeof(b)) // 4]:
        its = ctypes.create_string_buffer(56)
        if p < 1 or lib.proc_pidinfo(p, 17, ctypes.c_uint64(0), its, 56) <= 0: continue
        once = struct.unpack_from('<Q', its, 16)[0]
        now[once] = known[once] if once in known else may(p)
        used = ctypes.create_string_buffer(512)
        if not now[once] or lib.proc_pid_rusage(p, 4, used) != 0: continue
        user, system = struct.unpack_from('<2Q', used, 16)
        time = (user + system) * scale[0] / scale[1] / 1e6
        worked += max(0, time - seen.get(once, 0))
        seen[once] = time
        held += struct.unpack_from('<Q', used, 72)[0]
    known = now
    for once in [one for one in seen if one not in now]: del seen[once]
    return dict(busy=worked, memory_held=held)
# Without an answer they are still in all the other numbers.
def inside():
    try: return guests()
    except Exception: return None
# Whether somebody is at this Mac: since when nothing was touched, whether the screen is locked, and whether a program keeps it on. These
# registers are open to every program, so the system asks the person for nothing. What is touched in another session is somebody else's.
U, YES = 0x08000100, ctypes.c_int64
for function, gives, takes in (
    (cf.CFStringCreateWithCString, P, [P, ctypes.c_char_p, ctypes.c_uint32]), (cf.CFGetTypeID, ctypes.c_ulong, [P]), (cf.CFArrayGetTypeID, ctypes.c_ulong, []), (cf.CFBooleanGetTypeID, ctypes.c_ulong, []),
    (cf.CFNumberGetTypeID, ctypes.c_ulong, []), (cf.CFArrayGetCount, ctypes.c_long, [P]), (cf.CFArrayGetValueAtIndex, P, [P, ctypes.c_long]), (cf.CFDictionaryGetValue, P, [P, P]),
    (cf.CFBooleanGetValue, ctypes.c_bool, [P]), (cf.CFNumberGetValue, ctypes.c_bool, [P, ctypes.c_long, P]), (io.IORegistryGetRootEntry, ctypes.c_uint32, [ctypes.c_uint32]),
    (io.IOServiceMatching, P, [ctypes.c_char_p]), (io.IOServiceGetMatchingService, ctypes.c_uint32, [ctypes.c_uint32, P]), (io.IORegistryEntryCreateCFProperty, P, [ctypes.c_uint32, P, P, ctypes.c_uint32]),
    (io.IOPMCopyAssertionsStatus, ctypes.c_int, [ctypes.POINTER(P)])): function.restype, function.argtypes = gives, takes
HOLD = ('PreventUserIdleDisplaySleep', 'NoDisplaySleepAssertion')
names = {one: cf.CFStringCreateWithCString(None, one.encode(), U) for one in ('HIDIdleTime', 'IOConsoleUsers', 'IOConsoleLocked', 'kCGSSessionUserIDKey', 'kCGSSessionOnConsoleKey', 'CGSSessionScreenIsLocked', *HOLD)}
root, touched = io.IORegistryGetRootEntry(0), io.IOServiceGetMatchingService(0, io.IOServiceMatching(b'IOHIDSystem'))
def plain(value):
    kind, found = cf.CFGetTypeID(value) if value else None, YES()
    if kind == cf.CFBooleanGetTypeID(): return bool(cf.CFBooleanGetValue(value))
    return found.value if kind == cf.CFNumberGetTypeID() and cf.CFNumberGetValue(value, 4, ctypes.byref(found)) else None
def told(entry, name, read):
    value = io.IORegistryEntryCreateCFProperty(entry, names[name], None, 0) if entry else None
    try: return read(value) if value else None
    finally:
        if value: cf.CFRelease(value)
def mine(all):
    if cf.CFGetTypeID(all) != cf.CFArrayGetTypeID(): return None
    for one in (cf.CFArrayGetValueAtIndex(all, at) for at in range(cf.CFArrayGetCount(all))):
        user, shown, locked = (plain(cf.CFDictionaryGetValue(one, names[key])) for key in ('kCGSSessionUserIDKey', 'kCGSSessionOnConsoleKey', 'CGSSessionScreenIsLocked'))
        if user == os.getuid() and shown is True: return dict(locked=locked)
    return None
def held():
    levels = P()
    if io.IOPMCopyAssertionsStatus(ctypes.byref(levels)) != 0 or not levels: return None
    try:
        found = [plain(one) for one in (cf.CFDictionaryGetValue(levels, names[key]) for key in HOLD) if one]
        return True if any(found) else None if None in found else False
    finally: cf.CFRelease(levels)
def seat():
    try:
        own, idle = told(root, 'IOConsoleUsers', mine), told(touched, 'HIDIdleTime', plain)
        if own is None: return None
        locked = True if own['locked'] is True else False if told(root, 'IOConsoleLocked', plain) is False else None
        return dict(idle_ms=None if idle is None or idle < 0 else idle // 10**6, locked=locked, display_held=held())
    except Exception: return None
def room(): return dict(memory=number(b'hw.memsize', ctypes.c_uint64), pages=pages())
def look():
    heavy = pressure()
    return dict(room(), short=number(b'kern.memorystatus_vm_pressure_level', ctypes.c_int),
        battery=battery(), heat=heavy, state=state() if heavy == 2 else None, inside=inside(), seat=seat())
for word in sys.stdin:
    try: said = room() if word.strip() == 'room' else look()
    except Exception: said = None
    print(json.dumps(said), flush=True)
