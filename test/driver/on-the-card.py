# Stands where a worker does, and calculates on the graphics card of a Mac: it doubles 1024 numbers with Metal. It says `right`, or what went wrong, and ends.
import ctypes, os, struct
P = ctypes.c_void_p
objc, metal = ctypes.CDLL('/usr/lib/libobjc.A.dylib'), ctypes.CDLL('/System/Library/Frameworks/Metal.framework/Metal')
for one in (objc.sel_registerName, objc.objc_getClass): one.restype, one.argtypes = P, [ctypes.c_char_p]
metal.MTLCreateSystemDefaultDevice.restype = P
def send(to, what, *given, kinds=(), gives=P):
    return ctypes.CFUNCTYPE(gives, P, P, *kinds)(('objc_msgSend', objc))(to, objc.sel_registerName(what), *given)
class Size(ctypes.Structure): _fields_ = [(one, ctypes.c_ulong) for one in 'xyz']
def text(said): return send(objc.objc_getClass(b'NSString'), b'stringWithUTF8String:', said, kinds=[ctypes.c_char_p])
def doubles():
    card, wrong = metal.MTLCreateSystemDefaultDevice(), P()
    if not card: return 'no card'
    # Translating is the work of another program, which the system has to let this one reach.
    source = text(b'kernel void twice(device float *all [[buffer(0)]], uint at [[thread_position_in_grid]]) { all[at] *= 2; }')
    library = send(card, b'newLibraryWithSource:options:error:', source, None, ctypes.byref(wrong), kinds=[P, P, P])
    if not library: return 'it was not translated'
    does = send(card, b'newComputePipelineStateWithFunction:error:', send(library, b'newFunctionWithName:', text(b'twice'), kinds=[P]), ctypes.byref(wrong), kinds=[P, P])
    if not does: return 'it cannot run there'
    numbers = range(1024)
    held = send(card, b'newBufferWithBytes:length:options:', struct.pack('1024f', *numbers), 4096, 0, kinds=[ctypes.c_char_p, ctypes.c_ulong, ctypes.c_ulong])
    line = send(send(card, b'newCommandQueue'), b'commandBuffer')
    work = send(line, b'computeCommandEncoder')
    send(work, b'setComputePipelineState:', does, kinds=[P], gives=None)
    send(work, b'setBuffer:offset:atIndex:', held, 0, 0, kinds=[P, ctypes.c_ulong, ctypes.c_ulong], gives=None)
    send(work, b'dispatchThreads:threadsPerThreadgroup:', Size(1024, 1, 1), Size(32, 1, 1), kinds=[Size, Size], gives=None)
    for to, what in ((work, b'endEncoding'), (line, b'commit'), (line, b'waitUntilCompleted')): send(to, what, gives=None)
    came = struct.unpack('1024f', ctypes.string_at(send(held, b'contents'), 4096))
    return 'right' if list(came) == [2.0 * one for one in numbers] else 'it calculates wrong'
send(objc.objc_getClass(b'NSAutoreleasePool'), b'new')
os.write(0, f'{doubles()}\n'.encode())
