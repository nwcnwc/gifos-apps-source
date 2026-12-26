# Delta

Jake Gordon's HTML5 homage to C64 Delta, as a GifOS app. Formations, rocks,
three lives. The ship, the enemies, the ice walls and the explosions are our own
drawings (`art/draw.mjs`); the sounds are synthesized. Best score lives in `gifos.db`.

```
index.html / style.css / boot.js / touch.js / sfx.js
art/          our pictures and the script that draws them
vendor.mjs    pin of the code, our pictures as data URIs
build.mjs     packs site/apps/delta/delta.gif
```

`capabilities.db` for the high score. `minBuild` 947. No multiplayer.

```bash
node apps/delta/vendor.mjs
node apps/delta/build.mjs
```

The code is MIT, Jake Gordon. Notice inside the GIF as `COPYING.txt`.
