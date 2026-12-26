# Pond Hunt

A duck pond game as a GifOS app. Click/tap ducks. Close it, come back — your best run is still there.

An unofficial port of **[DuckHunt-JS](https://github.com/MattSurabian/DuckHunt-JS)**
by MattSurabian (MIT). The program (Pixi / Howler / GSAP) is vendored at a pin. The pictures and the sounds are this port's own:
`art/sprites.mjs` draws them, `make-sounds.py` makes them, `pack.mjs` packs both
into the scripts. Do not ship a trademarked name, logo or original console art.

`minBuild` is **5861**. No wasm, no network. Fetch of the spritesheet is
intercepted and served from inlined bytes. Best score is hooked out of the
vendored `score` setter; replay returns to the gate instead of assigning
`window.location`. Invite writes a pond board of bests (`room`, read-write).

```bash
DUCKHUNT_SRC=/path/to/DuckHunt-JS node apps/duck-hunt/vendor.mjs   # only to move the pin
node apps/duck-hunt/build.mjs
```

Who is here comes from gifos.people(). The app owner hosts; GifOS hands that on when they leave. An older GifOS shows a needs-newer line — solo still works.
