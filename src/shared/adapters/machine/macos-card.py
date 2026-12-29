# Prints 1 when a program that is started here gets a graphics card from Metal, which needs no window for it, and 0 when it gets none.
# One that is broken can keep it waiting, and then it ends itself, also when whoever has asked is gone.
import ctypes, signal
signal.alarm(60)
metal = ctypes.CDLL('/System/Library/Frameworks/Metal.framework/Metal')
metal.MTLCreateSystemDefaultDevice.restype = ctypes.c_void_p
print(int(bool(metal.MTLCreateSystemDefaultDevice())))
