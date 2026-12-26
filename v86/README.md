# v86

An unofficial GifOS port of **[v86](https://github.com/copy/v86)** (copy,
BSD-2-Clause): an x86 PC emulator with an x86-to-wasm JIT. copy.sh/v86 fetches
BIOS and disk images at run time. This copy does not — SeaBIOS, the VGA BIOS
and a 720K FreeDOS floppy are packed inside the GIF.

```
index.html     CRT chrome, screen_container, extra keys
style.css      phosphor / bezel
boot.js        V86 from buffers, floppy + sleep in gifos.db
touch.js       Esc/Ctrl/Alt/Fn/arrows; hidden input for the system keyboard
icon.mjs       CRT sticker + 1200×720 cover
make-floppy.py makes the floppy image
build.mjs      packs site/apps/v86/v86.gif
vendor/        pinned libv86.js, v86.wasm, seabios, vgabios, freedos722.img
```

## Why this can run as a GifOS app

v86 already accepts `{ buffer: ArrayBuffer }` for BIOS and disks and
`wasm_fn` for the wasm (no `wasm_path` fetch). The sandbox has no base URL
and `connect-src` is closed, so that is the whole port: instantiate from
bytes we packed, persist `get_disk_fda()` in `gifos.db('disk')`.

## capabilities

| capability | why |
|---|---|
| `wasm` | v86 JIT compiles wasm at run time; `'wasm-unsafe-eval'` and `blob:` workers. |
| `db` | Floppy (720 KB) and an optional compressed Sleep snapshot. Private. |
| `fullscreen` | CRT fills the screen; orientation lock while fullscreen. |

`minBuild` is **1314** (`capabilities.fullscreen`). No
`network`, no `assets` pin — everything boots from the GIF.

Invite would mean sharing 16 MB of RAM live. Not this version.

## Disk

`vendor/freedos722.img` is made by `make-floppy.py`. Every program on it is
copied byte for byte from a release package whose source is published for the
same version. No Windows, no macOS.

| file | what | licence | binary package | source package | sha256 of the file |
|---|---|---|---|---|---|
| boot sector | `boot/boot.asm` of the kernel, `nasm -dISFAT12`, with the NASM below; 720K geometry | GPL 2 or later | assembled from source | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/kernel/2040/ke2040s.zip | `d03980d13b55922065b3ec5eeab71677f9c894389e033c4ce50588a7b2c50e1f` (the 512 bytes) |
| `KERNEL.SYS` | FreeDOS kernel 2040 (386, FAT32) | GPL 2 or later | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/kernel/2040/ke2040_386f32.zip | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/kernel/2040/ke2040s.zip | `2d2816d1a3252d91807dc92bf560a7c63106a2ca07fe63425724a983bf1666f8` |
| `COMMAND.COM` | FreeCOM 0.82 pl3 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/command/0.82pl3/com082pl3.zip | same package (`freecom.zip` inside) | `c2f21ce5b394cfa9a65ec464d8459ecc16f071ef99c3bed8eeb0eeddd2e84ffa` |
| `FDOS\ATTRIB.COM` | Attrib 2.0 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/attrib/attrib20.zip | same package | `8c15299f59054cdc9b5d4f69c4e3827d328f2b0fb5f1004fbabf766edb9ded4a` |
| `FDOS\EDIT.EXE` | FreeDOS Edit 0.6 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/edit/0.6/edit06.zip | same package (C files beside `edit.exe`) | `bfa428be5a3820e85169f9a1ae3a2216d689f615a814cfc028e7bcce1acf7e91` |
| `FDOS\XCOPY.EXE` | XCopy 1.8b | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/xcopy/1.8/xcopy18b.zip | same package | `d77ea853a49f4944c2d50f1822a185380aa6ade28a823f3b53265ad39051d7c3` |
| `NASM.EXE` | NASM 0.98.39 | LGPL 2.1 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/devel/asm/nasm/0.98.39/nsm09839.zip | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/devel/asm/nasm/0.98.39/nasm-0.98.39.zip | `e3a7287c2734319112b650ccf0dc375be624cddfc16dd373af3aa83e5f422f4b` |
| `DEBUG.COM` | Debug 0.98 by Paul Vojta | MIT | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/debug/vojta/0.98/debug098.zip | same package | `e9df4ad8aacc8070f20a2318dcaaf1bcf90a503416267e8f266a0de994b99233` |

`CONFIG.SYS`, `README`, `AUTOEXEC.BAT`, `HELLO.ASM` and `HELLO.COM` are text or
a few bytes written for this port (`CONFIG.SYS` loads no memory manager).

## Building

```bash
node apps/v86/build.mjs   # -> site/apps/v86/v86.gif
```

`build.mjs` checks the sha256 pins in `vendor/PIN.txt` before packing.

## Licence

- v86: Simplified BSD (`COPYING-v86.txt`); QEMU floppy bits MIT
  (`COPYING-v86-qemu-floppy.txt`)
- SeaBIOS / VGA BIOS: LGPL-3 (`COPYING-seabios.txt` + `COPYING-gpl-3.0.txt`)
- Floppy: FreeDOS parts GPL (`COPYING-freedos.txt`), NASM (`COPYING-nasm.txt`),
  Debug (`COPYING-debug.txt`); list above

Those files ride **inside the GIF**.
