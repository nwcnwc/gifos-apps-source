#!/usr/bin/env python3
"""Make vendor/freedos722.img from the FreeDOS boot floppy copy.sh/v86 serves.

    python3 make-floppy.py [original.img]

Without a file name the original is fetched from https://i.copy.sh/.
Only the files in KEEP stay. Everything else is erased, down to the unused
space on the floppy. The boot sector and the kernel do not move.
"""
import hashlib
import os
import struct
import sys
import urllib.request

ORIGINAL = 'https://i.copy.sh/freedos722.img'
SHA256 = '8ecc7604d4c17c16e136d219a92e64747196d9ae044690e90be9ca0468b1ff12'

KEEP = {
    'KERNEL.SYS', 'COMMAND.COM', 'AUTOEXEC.BAT', 'CONFIG.SYS', 'README',
    'FDOS/', 'FDOS/ATTRIB.COM', 'FDOS/EDIT.EXE', 'FDOS/HIMEM.EXE', 'FDOS/XCOPY.EXE',
    'DEBUG.COM', 'NASM.EXE', 'VIM.EXE', 'HELLO.ASM', 'HELLO.COM',
}

AUTOEXEC = b'''@echo off\r
set PATH=A:\\FDOS\r
ECHO.\r
ECHO Welcome to FreeDOS (http://www.freedos.org)!\r
ECHO Running on copy.sh/v86/\r
ECHO.\r
ECHO Try 'edit hello.asm', then 'nasm -o hello.com hello.asm'.\r
ECHO.\r
'''

HELLO_ASM = b'''; Says hello. Assemble with: nasm -o hello.com hello.asm\r
\torg 100h\r
\tmov dx, text\r
\tmov ah, 9\r
\tint 21h\r
\tmov ax, 4C00h\r
\tint 21h\r
text:\r
\tdb 'Hello from the floppy.', 13, 10, '$'\r
'''

# The same program, assembled.
HELLO_COM = bytes.fromhex('ba0c01b409cd21b8004ccd21') + b'Hello from the floppy.\r\n$'

NEW = {'AUTOEXEC.BAT': AUTOEXEC, 'HELLO.ASM': HELLO_ASM, 'HELLO.COM': HELLO_COM}


class Floppy:
    def __init__(self, data):
        self.d = bytearray(data)
        bps, spc, res, self.nfat, root, total, _media, spf = struct.unpack_from('<HBHBHHBH', self.d, 11)
        self.fats = [(res + i * spf) * bps for i in range(self.nfat)]
        self.root = (res + self.nfat * spf) * bps
        self.data = self.root + root * 32
        self.size = spc * bps
        self.clusters = (total * bps - self.data) // self.size
        self.used = {}  # cluster -> bytes of it that hold a file

    def next(self, c, fat=0):
        o = self.fats[fat] + c * 3 // 2
        v = self.d[o] | self.d[o + 1] << 8
        return v >> 4 if c & 1 else v & 0xFFF

    def link(self, c, value):
        for base in self.fats:
            o = base + c * 3 // 2
            v = self.d[o] | self.d[o + 1] << 8
            v = (v & 0x000F) | value << 4 if c & 1 else (v & 0xF000) | value
            self.d[o] = v & 0xFF
            self.d[o + 1] = v >> 8

    def chain(self, c):
        out = []
        while 2 <= c < 0xFF0:
            out.append(c)
            c = self.next(c)
        return out

    def at(self, c):
        return self.data + (c - 2) * self.size

    def tidy(self, slots, prefix):
        """Keep the wanted entries of one directory, packed to the front."""
        kept, long_name = [], []
        for o in slots:
            e = bytes(self.d[o:o + 32])
            if e[0] == 0:
                break
            if e[0] == 0xE5:
                long_name = []
                continue
            if e[11] == 0x0F:
                long_name.append(e)
                continue
            if e[11] & 0x08 or e[0] == ord('.'):
                kept += [e]
                long_name = []
                continue
            stem = e[:8].decode('cp437').rstrip()
            ext = e[8:11].decode('cp437').rstrip()
            path = prefix + stem + ('.' + ext if ext else '') + ('/' if e[11] & 0x10 else '')
            if path not in KEEP:
                long_name = []
                continue
            start, size = struct.unpack_from('<HI', e, 26)
            chain = self.chain(start)
            if e[11] & 0x10:
                for c in chain:
                    self.used[c] = self.size
                self.tidy([self.at(c) + i for c in chain for i in range(0, self.size, 32)], path)
            else:
                if path in NEW:
                    body = NEW[path]
                    need = -(-len(body) // self.size)
                    assert need <= len(chain), path + ' grew past its clusters'
                    for i, c in enumerate(chain[:need]):
                        part = body[i * self.size:(i + 1) * self.size]
                        self.d[self.at(c):self.at(c) + len(part)] = part
                    chain = chain[:need]
                    self.link(chain[-1], 0xFFF)
                    size = len(body)
                    e = e[:28] + struct.pack('<I', size)
                for i, c in enumerate(chain):
                    self.used[c] = min(self.size, size - i * self.size)
            kept += long_name + [e]
            long_name = []
        packed = b''.join(kept)
        for i, o in enumerate(slots):
            self.d[o:o + 32] = packed[i * 32:i * 32 + 32] or bytes(32)

    def build(self):
        self.tidy(list(range(self.root, self.data, 32)), '')
        for c in range(2, self.clusters + 2):
            have = max(0, self.used.get(c, 0))
            if not have:
                self.link(c, 0)
            self.d[self.at(c) + have:self.at(c) + self.size] = bytes(self.size - have)
        return bytes(self.d)


def main():
    if len(sys.argv) > 1:
        with open(sys.argv[1], 'rb') as f:
            original = f.read()
    else:
        req = urllib.request.Request(ORIGINAL, headers={'User-Agent': 'generic-client'})
        with urllib.request.urlopen(req, timeout=120) as r:
            original = r.read()
    if hashlib.sha256(original).hexdigest() != SHA256:
        sys.exit('the original floppy is not the one this script was written for')
    image = Floppy(original).build()
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'freedos722.img')
    with open(out, 'wb') as f:
        f.write(image)
    print(out, len(image), hashlib.sha256(image).hexdigest())


if __name__ == '__main__':
    main()
