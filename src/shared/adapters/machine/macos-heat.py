# Prints how hot this Mac is, as the system tells every program: 0 nominal, 1 fair, 2 serious, 3 critical (NSProcessInfo.thermalState).
import ctypes
P, o = ctypes.c_void_p, ctypes.CDLL('/usr/lib/libobjc.A.dylib')
ctypes.CDLL('/System/Library/Frameworks/Foundation.framework/Foundation')
for f in (o.objc_getClass, o.sel_registerName): f.restype, f.argtypes = P, [ctypes.c_char_p]
def say(kind, to, what): return ctypes.CFUNCTYPE(kind, P, P)(('objc_msgSend', o))(to, o.sel_registerName(what))
print(say(ctypes.c_long, say(P, o.objc_getClass(b'NSProcessInfo'), b'processInfo'), b'thermalState'))
