# The House

You're in a strange house. Tap to look. Find the way out.

An unofficial port of
**[The House](https://github.com/arturkot/the-house-game)**
by Artur Kot (MIT; artwork CC BY 3.0). Upstream is a static HTML/CSS/JS
point-and-click walking-sim: each room is a markup file, CSS paints the
isometric view, jQuery drives the walk and the inventory.

The rooms are **wrapped, not rewritten**. Packed GIF size is large on
purpose: art and sounds stay. They ride the GIF as raw
`.assets/` files and enter the sandbox at boot through `gifos.assets()`
as blob: URLs, behind a boot card whose progress bar moves by real
megabytes. They must NEVER be inlined as base64 script chunks again:
that made the app document 24 MB, and the vendor CSS preloader's regex
over the data-URI-baked CSSOM then backtracked catastrophically — the
measured cause of the old "assembling forever" hang (app.js
`patchPreloader` is the other half of that fix). Only the fonts stay
data-URIs (the sandbox CSP's font-src is data:-only).

Inventory, the room you reached, and played scenes stay with the app
(`gifos.db('save')`). The vendored SoundManager 2 (V2.97a.2011)
could not make a sound without Flash — its createSound dies on the
never-created movie — so `patch.js` replaces it with a small HTML5 Audio
shim covering the eight verbs the game uses. A phone tap is a click —
jQuery UI 1.8 only listened to the mouse.

```
index.html          GifOS shell; original #the_game chrome
style.css           shell + phone intro/tap
boot.js             SM2 defer + in-memory store polyfill
patch.js            soundManager = HTML5 Audio shim (SM2 replaced; holds onready)
app.js              room-HTML map, picture/sound remap, private save, tap
icon.mjs
build.mjs
make-sounds.py      makes the 20 sounds of our own in vendor/sound
OFL-silkscreen.txt  the font's licence
vendor/             original game (rooms, css, js, images, sound, fonts)
vendor/COPYING-the-house.txt
vendor/UPSTREAM.txt
```

## capabilities

| capability | why |
|---|---|
| `db` | Inventory and room progress (`save`, private). |

No `network`. No `fullscreen`. `minBuild` is **1206** (0.9.6, the first
runtime that serves packed `.assets/` into the sandbox). Walking-sim is solo;
Invite is OS chrome if you ever want someone watching. Do not fake a
second player.

## Building

```bash
node apps/the-house/build.mjs
node scripts/build-app-catalog.mjs   # the GIF changed → the committed catalog must follow
```

The build packs `credits.json` (scripts/app-credits.mjs) so a fresh GIF is
catalog-valid; the gifos.app signature itself is the key-holder's step
(`node scripts/sign-apps.mjs the-house`, GIFOS_SIGN_KEY) and the catalog
shows the app UNSIGNED until they run it.

## Credits

Rooms and artwork by [Artur Kot](https://github.com/arturkot/the-house-game), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
The artwork uses [Bust Basemesh](https://www.deviantart.com/chrrambow/art/Bust-Basemesh-128960722) by Christian Rambow, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
Some surfaces use textures from CG Textures, now [Textures.com](https://www.textures.com/support/terms-of-use). Those textures stay under Textures.com's terms.
The font is [Silkscreen](https://kottke.org/plus/type/silkscreen/) by Jason Kottke, SIL Open Font License 1.1.

Sounds from freesound.org, trimmed or re-encoded for the game:

- aquarium: [sad pattern drone](https://freesound.org/people/patchen/sounds/24701/) by patchen, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- boiler_room: [Fire_Forest_Inferno](https://freesound.org/people/Dynamicell/sounds/17548/) by Dynamicell, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- button: [Button Click](https://freesound.org/people/KorgMS2000B/sounds/54405/) by KorgMS2000B, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- buzz: [buzz_001](https://freesound.org/people/futureprobe/sounds/18824/) by futureprobe, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- clang, cling, clong: [crash](https://freesound.org/people/moxobna/sounds/40158/) by moxobna, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- corridor: [ELEMENTS_EARTH_01_Spaceship-Overview](https://freesound.org/people/suonho/sounds/17724/) by suonho, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- creak: [Creak_9](https://freesound.org/people/HerbertBoland/sounds/29696/) by HerbertBoland, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- door: [open and close wooden door by fresco](https://freesound.org/people/fresco/sounds/35617/) by fresco, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- door_locked: [18 Close Door](https://freesound.org/people/adegenerate/sounds/71212/) by adegenerate, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- room: [swell pad](https://freesound.org/people/ERH/sounds/34141/) by ERH, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- scene_corridor_phone: [creepyphone](https://freesound.org/people/FreqMan/sounds/25079/) by FreqMan, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- shower_curtain: [shower curtain](https://freesound.org/people/samplecat/sounds/11561/) by samplecat, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- switch: [light 1](https://freesound.org/people/TicTacShutUp/sounds/408/) by TicTacShutUp, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- woosh: [woosh_02](https://freesound.org/people/Glaneur%20de%20sons/sounds/34172/) by Glaneur de sons, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The other sounds were made for this port by a small program.

Own sounds (`make-sounds.py`): absorbing, beep, darkness, darkness_retract, ekg, explosion, footstep, picture_snow, scary, scene_corridor, screech, screech2, sliding_door, string, teleport, train, train_ambient, train_start, void, wrong.

## Silkscreen font licence

```text
Copyright 2001 The Silkscreen Project Authors (https://github.com/googlefonts/silkscreen)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
