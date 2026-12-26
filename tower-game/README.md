# Tower Game

Tap to drop each floor onto the tower. Send the meeting link and it becomes a
race: everyone builds their own tower, you see live heights, and the tallest
when the hearts run out wins.

An unofficial port of **[Tower Building Game](https://github.com/iamkun/tower_game)**
by iamkun (MIT). Upstream is a solo tap-to-stack canvas game. This directory
is the GifOS wrap: persistence, a shared seed, and the race. The invite button
is OS chrome — the app never draws one.

```
index.html          landing, game-over, race HUD; no CDN, no analytics, no WeChat
style.css           original colours + phone + the race bar
boot.js             load, replay without a page reload, high score, tap/space
mp.js               prefs, seeded RNG, live heights, the race
icon.mjs            procedural icon + 1200×720 cover
vendor.mjs          rebuilds vendor/* from the pin. The only net step.
font/               the game font, its licence, and the script that cuts it
build.mjs           packs the GIF into site/apps/tower-game/tower-game.gif
vendor/             GENERATED. Pinned classic bundle + data-URL assets. Never edit.
COPYING.txt         MIT (Tower Building Game's)
NOTICE              unofficial-port addendum
```

## Why this can run as a GifOS app

Upstream already ships a webpack IIFE (`window.TowerGame`) plus images and
mp3s. GifOS's runtime inlines `<script src>` and drops `type=module`, so the
bundle rides in as-is. Image and audio paths in JS would 404 inside a srcdoc
iframe, so `vendor.mjs` bakes them into `TOWER_ASSETS` data URLs. Replay
reloaded the page; a GifOS app cannot, so `boot.js` resets the engine in
place.

## capabilities

| capability | why |
|---|---|
| `db` | High score in `prefs` (private). Live race state in `room` (read-write). |
| `multiplayer` | The room. The invite link is the race. |

No `network`. Needs nothing newer than the App Store itself, so `minBuild`
is **947**.

## The race

There is no server. Each player writes only their own row: floors, score,
hearts gone, and the seed they are playing. A joiner copies that seed so the
crane's opening angles match. First to run out of hearts is waiting; tallest
tower when everyone is out wins. Playing alone never waits on a room.

## Building

```bash
node apps/tower-game/vendor.mjs   # only when moving the upstream pin (needs net)
node apps/tower-game/build.mjs    # -> site/apps/tower-game/tower-game.gif
```

Do not run `scripts/build-app-catalog.mjs` from this change — `index.json`
is owned elsewhere. Do not bump `GIFOS_VERSION`.

## Licences

MIT, iamkun / BMQB, Inc, 2018. The notice is packed **inside the GIF** as
`COPYING.txt` and `NOTICE` as well as living here, because a copy of this
app that someone was handed is a distribution of that work. cooljs is
bundled inside `dist/main.js` by upstream. No upstream PR: this is an
unofficial port.

## Font

The numbers and the loading text use `font/tower-font.woff`: Fredoka Bold
from [Google Fonts](https://github.com/google/fonts/tree/main/ofl/fredoka),
cut down to the characters `0123456789%Error` by `font/make-font.py`. It is
under the SIL Open Font License 1.1:

```text
Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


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
