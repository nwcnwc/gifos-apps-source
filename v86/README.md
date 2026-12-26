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

`vendor/freedos722.img` is made by `make-floppy.py` from the FreeDOS Ripcord
720K floppy at `https://i.copy.sh/freedos722.img` (the one copy.sh/v86 boots
for `?profile=freedos`). It keeps FreeDOS and free tools, and erases the rest.
No Windows, no macOS.

| file | what | licence | source |
|---|---|---|---|
| `KERNEL.SYS` | FreeDOS kernel, build 2040 | GPL 2 or later | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/kernel/2040/ke2040s.zip |
| `COMMAND.COM` | FreeCOM 0.82 pl3 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/command/0.82pl3/com082pl3.zip |
| `FDOS\HIMEM.EXE` | FreeDOS HIMEM 2.07 | GPL | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/himem/old/himem-old/himem-31aug2004.zip |
| `FDOS\ATTRIB.COM` | FreeDOS Attrib 2.0 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/attrib/attrib20.zip |
| `FDOS\EDIT.EXE` | FreeDOS Edit 0.6 | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/edit/0.6/edit06.zip |
| `FDOS\XCOPY.EXE` | FreeDOS XCopy | GPL 2 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/xcopy/ |
| `DEBUG.COM` | Debug 0.98 by Paul Vojta | MIT | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/dos/debug/vojta/0.98/debug098.zip |
| `NASM.EXE` | NASM 0.98.39 | LGPL 2.1 | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/devel/asm/nasm/0.98.39/nasm-0.98.39.zip |
| `VIM.EXE` | Vim 7.0 | Vim licence (charityware) | https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/edit/vim/7.0/vim70src.zip |
| `CONFIG.SYS`, `README` | the disk's own settings and notes | part of the boot disk | |
| `AUTOEXEC.BAT`, `HELLO.ASM`, `HELLO.COM` | written for this port | same as the port | |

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
  Vim (`COPYING-vim.txt`), Debug (`COPYING-debug.txt`); list above

Those files ride **inside the GIF**.
