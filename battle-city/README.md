# Eagle Defense

A tank game that runs as an ordinary sandboxed GifOS app. Solo, you defend
the eagle against waves of computer tanks across thirty-five stages. Send
the invite and a friend on another device is the green tank — same stage,
no game server.

This is a **canvas remake**, not a wrap of the React tree. Upstream is
**[feichao93/battle-city](https://github.com/feichao93/battle-city)**
(MIT): a React/Redux/Saga webpack app. GifOS's runtime inlines `<script src>`
and drops `type="module"`, so that tree cannot run inside a GIF. The 35
stages, the tiles, the crates and the sounds are this port's own;
two-player is a second device over `gifos.db`.

```
index.html          canvas, the hidden SFX tags, the on-screen pad
style.css           pad / fire button
stages.js           our own 35 stages, written by art/stages.py
game.js             sim + draw (classic IIFE)
net.js              room seats, pose/fire, the owner's world snapshot
sound.js            plays the inlined <audio> tags
boot.js             input, owner/guest loop, title
icon.mjs            orange-tank icon + 1200×720 cover
art/stages.py       draws the stages; art/weigh.mjs times how long the
                    undefended eagle stands in each, so none is hopeless
make-sounds.py      makes vendor/sound from plain waves and noise
build.mjs           packs site/apps/battle-city/battle-city.gif
```

## capabilities

| capability | why |
|---|---|
| `db` | Hi-score in a private collection; player pose and the host's world in read-write ones. |
| `multiplayer` | The room. Invite is OS chrome — this app does not draw a share button. |

No `network`. Nobody writes anybody else's row: each device publishes its
own tank (only when it changes, only while seated), the app's owner publishes the stage. Seats come from `gifos.room` (minBuild 5861).

## The remake, honestly

Upstream's milestone 1.0 listed "websocket multiplayer" as unfinished. This
copy does the two-player mode the platform is good at: the invite link is
the room, the host's browser simulates the stage and the AI, and the guest
publishes pose and fire. A thumb pad is there because most people open
GifOS on a phone.

Namco's 1985 Battle City remains Namco's. This is an unofficial remake of
an unofficial remake.
