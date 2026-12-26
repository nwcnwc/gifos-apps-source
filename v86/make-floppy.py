#!/usr/bin/env python3
"""Make vendor/freedos722.img: python3 make-floppy.py [folder]

Every program comes byte for byte out of a release package whose source is
published for the same version (see README.md). The boot sector is BOOT below.
Downloads are pinned by sha256; with a folder name, files already there
(by their last URL part) are used instead of fetching.
"""
import hashlib
import io
import os
import struct
import sys
import urllib.request
import zipfile

FILES = 'https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/'
# The boot sector: boot/boot.asm from the kernel source package ke2040s.zip,
# assembled with NASM.EXE below as `nasm -dISFAT12 boot.asm -o b.bin`. Its first
# 62 bytes (jump and disk geometry) are those of an ordinary 720K floppy.
BOOT = bytes.fromhex(
    'eb3c9046726565444f53200002020100027000a005f90300090002000000000000000000'
    '000029e85cc9e44e4f204e414d45202020204641543132202020fafc31c08ed8bd007cb8'
    'e01f8ec089ee89efb90001f3a5ea5e7ce01f000060008ed88ed08d66a0fb885624c746c0'
    '1000c746c201008c5ec6c746c4a0638b761c8b7e1e03760e83d7008976d2897ed48a4610'
    '98f7661601c611d78976d6897ed88b5e0bb105d3eb8b461131d2f7f35001c683d7008976'
    'da897edc8b46d68b56d85fc45e5ae89800c47e5ab90b00bef17d57f3a65f268b451a740b'
    '83c72026803d0075e7726850c45e5a8b7e168b46d28b56d4e86a00581e078e5e5cbf0020'
    'ab89c601f601c6d1eead7304b104d3e880e40f3df80f72e831c0ab0e1fc45e5abe0020ad'
    '09c0750588d3ff6e5a48488b7e0d81e7ff00f7e70346da1356dce82000ebe05eac56b40e'
    'cd103c2e75f5c3e8f1ff4572726f72212e30e4cd13cd16cd19568946c88956ca8c869ee7'
    '899e9ce7e8d0ff2eb441bbaa558a562484d27419cd137215d1e981db54aa750d8d76c089'
    '5ecc895eceb442eb268b4ec88b56ca8a4618f6661a91f7f192f6761889d188c686e9d0c9'
    'd0c908e141c45ec4b801028a5624cd1372898b460b57bea063c4be9ce789c1f3a45fb104'
    'd3e801869ee78346c8018356ca004f758bc49e9ce75ec30000000000004b45524e454c20'
    '20535953000055aa')
SIZE = 737280

# name on the floppy: (package, sha256 of the package, file inside it)
PACKAGED = [
    ('KERNEL.SYS', 'dos/kernel/2040/ke2040_386f32.zip', 'b8177ec70cc4a181e8b357580be34756cd664b343a940dc72c4905a0cf86e0e1', 'bin/KERNEL.SYS'),
    ('COMMAND.COM', 'dos/command/0.82pl3/com082pl3.zip', '44de286e14c52dab5ae46c97c8026746589f603487fa99ce333557de1f919845', 'freecom.zip!freecom/command.com'),
    ('FDOS/ATTRIB.COM', 'dos/attrib/attrib20.zip', '61faa93fd95b25015a01fce08f3cdc0d12c6e781a410709096655350ee8c4a42', 'BIN/ATTRIB.COM'),
    ('FDOS/EDIT.EXE', 'dos/edit/0.6/edit06.zip', 'bb694b2c66c935282977d676fb88329556ff0c0ea3e9a4bf7c5dfb13b8597c54', 'edit.exe'),
    ('FDOS/XCOPY.EXE', 'dos/xcopy/1.8/xcopy18b.zip', 'f216b4957d2e96c5e488922b4d9aa68138228d3a6ec04db3243fe10a0da78459', 'xcopy/BIN/xcopy.exe'),
    ('NASM.EXE', 'devel/asm/nasm/0.98.39/nsm09839.zip', '13dab4d6ec0b123e173d527e017b2fa813c3f8314bc45c0a7dec4a4030b2aec0', 'NASM.EXE'),
    ('DEBUG.COM', 'dos/debug/vojta/0.98/debug098.zip', '0d2e0cd71899583c7dd9f0ec3dafd106379f612a5edb9549af0b7bc2056a39aa', 'debug.com'),
]

AUTOEXEC = b'''@echo off\r
set PATH=A:\\FDOS\r
ECHO.\r
ECHO Welcome to FreeDOS (http://www.freedos.org)!\r
ECHO Running on copy.sh/v86/\r
ECHO.\r
ECHO Try 'edit hello.asm', then 'nasm -o hello.com hello.asm'.\r
ECHO.\r
'''

# HIMEM is not on this floppy, so nothing is loaded high.
CONFIG = b'''SWITCHES=/N\r
FILES=20\r
BUFFERS=20\r
SHELL=A:\\COMMAND.COM /E:512 /MSG /P\r
IDLEHALT=1\r
'''

README = b'''A small FreeDOS floppy: kernel 2040, FreeCOM 0.82pl3, Attrib 2.0, Edit 0.6,\r
XCopy 1.8b, Debug 0.98, NASM 0.98.39. All are free software; their source is at\r
http://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/\r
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

STAMP = (2026, 12, 25, 0, 0, 0)


def fetch(url, sha, folder):
    name = url.rsplit('/', 1)[1]
    if folder and os.path.exists(os.path.join(folder, name)):
        with open(os.path.join(folder, name), 'rb') as f:
            data = f.read()
    else:
        req = urllib.request.Request(url, headers={'User-Agent': 'generic-client'})
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read()
    if hashlib.sha256(data).hexdigest() != sha:
        sys.exit(name + ' is not the pinned file')
    return data


def unpack(data, path):
    *outer, last = path.split('!')
    for name in outer:
        data = zipfile.ZipFile(io.BytesIO(data)).read(name)
    archive = zipfile.ZipFile(io.BytesIO(data))
    return archive.read(last), archive.getinfo(last).date_time


class Floppy:
    """A fresh FAT12 file system behind the boot sector `boot`."""

    def __init__(self, boot, length):
        bps, spc, res, self.nfat, root, total, self.media, spf = struct.unpack_from('<HBHBHHBH', boot, 11)
        self.fats = [(res + i * spf) * bps for i in range(self.nfat)]
        self.root = (res + self.nfat * spf) * bps
        self.data = self.root + root * 32
        self.size = spc * bps
        self.clusters = (total * bps - self.data) // self.size
        self.d = bytearray(length)
        self.d[:len(boot)] = boot
        self.free = 2
        for c, value in ((0, 0xF00 | self.media), (1, 0xFFF)):
            self.link(c, value)

    def link(self, c, value):
        for base in self.fats:
            o = base + c * 3 // 2
            v = self.d[o] | self.d[o + 1] << 8
            v = (v & 0x000F) | value << 4 if c & 1 else (v & 0xF000) | value
            self.d[o] = v & 0xFF
            self.d[o + 1] = v >> 8

    def store(self, body):
        """Put bytes in the next free clusters; return the first one."""
        need = max(1, -(-len(body) // self.size))
        first = self.free
        assert first + need <= self.clusters + 2, 'the floppy is full'
        for i in range(need):
            c = first + i
            part = body[i * self.size:(i + 1) * self.size]
            at = self.data + (c - 2) * self.size
            self.d[at:at + len(part)] = part
            self.link(c, c + 1 if i + 1 < need else 0xFFF)
        self.free += need
        return first


def entry(name, attr, start, size, when):
    stem, _, ext = name.partition('.') if name.strip('.') else (name, '', '')
    y, mo, day, h, mi, sec = when
    return struct.pack('<8s3sB10xHHHI', stem.ljust(8).encode(), ext.ljust(3).encode(), attr,
                       h << 11 | mi << 5 | sec // 2, (y - 1980) << 9 | mo << 5 | day, start, size)


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    image = Floppy(BOOT, SIZE)
    files = {}
    for name, package, sha, inside in PACKAGED:
        files[name] = unpack(fetch(FILES + package, sha, folder), inside)
    for name, body in (('AUTOEXEC.BAT', AUTOEXEC), ('CONFIG.SYS', CONFIG), ('README', README),
                       ('HELLO.ASM', HELLO_ASM), ('HELLO.COM', HELLO_COM)):
        files[name] = (body, STAMP)

    root, sub = [], []
    order = ['KERNEL.SYS', 'COMMAND.COM', 'AUTOEXEC.BAT', 'CONFIG.SYS', 'README']
    order += [n for n in files if n not in order]
    for name in order:
        body, when = files[name]
        start = image.store(body)
        where = sub if name.startswith('FDOS/') else root
        where.append(entry(name.split('/')[-1], 0x20, start, len(body), when))
    here_cluster = image.free
    listing = [entry('.', 0x10, here_cluster, 0, STAMP), entry('..', 0x10, 0, 0, STAMP)] + sub
    root.append(entry('FDOS', 0x10, image.store(b''.join(listing).ljust(image.size, b'\0')), 0, STAMP))
    packed = b''.join(root)
    image.d[image.root:image.root + len(packed)] = packed

    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'freedos722.img')
    with open(out, 'wb') as f:
        f.write(image.d)
    print(out, len(image.d), hashlib.sha256(image.d).hexdigest())
    for name in order:
        print(name, len(files[name][0]), hashlib.sha256(files[name][0]).hexdigest())


if __name__ == '__main__':
    main()
