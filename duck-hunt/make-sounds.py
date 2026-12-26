#!/usr/bin/env python3
"""Makes this port's own sounds from plain waves and seeded noise, at the times the game expects them: python3 make-sounds.py, then node pack.mjs.
Needs ffmpeg. Writes vendor/audio.ogg. An argument names a folder for the single sounds as .wav, to listen to them one by one."""
import math, os, random, struct, subprocess, sys, tempfile, wave
RATE = 32000; TAU = 2 * math.pi
def hz(n): return 440.0 * 2 ** ((n - 69) / 12)
def blank(sec): return [0.0] * int(sec * RATE)
def add(out, at, data, g=1.0):
    s = int(at * RATE)
    for i, v in enumerate(data):
        if s + i < len(out): out[s + i] += v * g
def env(t, sec, a, fall): return min(1.0, t / a, max(0.0, sec - t) / min(.02, sec / 4)) * math.exp(-fall * t)
def tone(sec, f, a=.004, fall=5, parts=(1, .35, .12)):
    out, ph = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE; ph += TAU * f(t) / RATE; out.append(sum(p * math.sin((k + 1) * ph) for k, p in enumerate(parts)) * env(t, sec, a, fall))
    return out
def hiss(sec, r, smooth, fall, a=.002):
    out, last = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE; last += smooth * (r.uniform(-1, 1) - last); out.append(last * env(t, sec, a, fall))
    return out
def voice(sec, f, peaks, r, breath=.05, a=.01, fall=1.5):
    """A buzz through two or three resonances: what a throat does. f(t) the pitch, peaks(t) a list of (Hz, width, loudness)."""
    out, ph, st = [], 0.0, {}
    for i in range(int(sec * RATE)):
        t = i / RATE; ph += f(t) / RATE; x = 2 * (ph % 1.0) - 1 + breath * r.uniform(-1, 1); y = 0.0
        for k, (F, B, g) in enumerate(peaks(t)):
            c = math.exp(-math.pi * B / RATE); a1 = 2 * c * math.cos(TAU * F / RATE); p, q = st.get(k, (0.0, 0.0)); v = (1 - c) * x + a1 * p - c * c * q; st[k] = (v, p); y += g * v
        out.append(y * env(t, sec, a, fall))
    return out
def quack(r, base, sec=.17): return voice(sec, lambda t: base * (1.12 - 1.3 * t) * (1 + .02 * math.sin(TAU * 31 * t)), lambda t: ((1150 - 1400 * t, 180, 1), (2350 - 900 * t, 260, .8), (3300, 400, .3)), r, .12, .008, 6)
def chirp(r, base, sec=.16): return tone(sec, lambda t: base * (1 + .55 * math.sin(math.pi * t / sec)), .01, 4, (1, .2, .25))
def spot(r):       # the otter calls and leaps: three quick chirps and a splash of grass
    o = blank(2.4)
    for at, b, g in ((0, 1150, 1), (.2, 1250, 1), (.42, 1500, 1.1), (.95, 1150, .9), (1.13, 1300, .9), (1.32, 1600, 1)): add(o, at, chirp(r, b), g)
    add(o, 1.62, hiss(.55, r, .5, 6, .03), .8); return o
def champ(r):      # nine seconds of a small march for the winner
    o = blank(9.63); S = .2
    tune = [(0, 72), (1, 76), (2, 79), (3, 84), (5, 79), (6, 84), (8, 81), (9, 77), (10, 81), (11, 86), (13, 83), (14, 79), (16, 84), (17, 83), (18, 81), (19, 79), (21, 76), (22, 79), (24, 77), (25, 76), (26, 74), (27, 79), (29, 76), (30, 74), (32, 72), (33, 76), (34, 79), (35, 84), (37, 88), (38, 86), (40, 84)]
    for k, n in tune: add(o, k * S, tone(1.4 if k == 40 else .34, lambda t, n=n: hz(n), .006, 2 if k == 40 else 6, (1, .4, .25, .1)), .7)
    for k in range(0, 40, 4):
        n = (48, 48, 53, 55, 48, 45, 53, 55, 48, 48)[k // 4]; add(o, k * S, tone(.4, lambda t, n=n: hz(n), .006, 5, (1, .5, .2)), .8)
        for j, m in ((2, 12), (2, 16), (2, 19)): add(o, (k + j) * S, tone(.22, lambda t, n=n + m: hz(n), .006, 10), .22)
        add(o, (k + 2) * S, hiss(.09, r, .8, 40), .35); add(o, k * S, tone(.12, lambda t: 55 + 90 * math.exp(-30 * t), .003, 18, (1,)), .8)
    for n in (48, 60, 64, 67): add(o, 40 * S, tone(1.5, lambda t, n=n: hz(n), .006, 2), .4)
    return o
def pop(r):        # a cork gun
    o = blank(.5); add(o, 0, tone(.14, lambda t: 170 + 620 * math.exp(-35 * t), .0015, 22, (1, .3)), 1); add(o, 0, hiss(.2, r, .55, 22), 1.3); add(o, .02, hiss(.42, r, .12, 9), 1.1); return o
def giggle(r):
    o = blank(1.36)
    for k in range(7): add(o, .02 + k * .18, voice(.13, lambda t, k=k: (430 - 14 * k) * (1.1 - .9 * t), lambda t: ((850, 120, 1), (1750, 200, .6), (2900, 300, .25)), r, .25, .012, 7), 1 - .06 * k)
    return o
def lost(r):       # a few slow steps down
    o = blank(3.6)
    for at, n, d in ((0, 67, .5), (.5, 66, .5), (1.0, 65, .5), (1.5, 64, 2.0)):
        add(o, at, tone(d, lambda t, n=n, d=d: hz(n) * (1 + (.012 * math.sin(TAU * 5.2 * t) if d > 1 else 0) - (.02 * max(0, t - 1))), .02, 1.2, (1, .5, .33, .2, .1)), .8); add(o, at, tone(d, lambda t, n=n - 15: hz(n), .02, 1.2, (1, .4, .2)), .6)
    return o
def cheer(r): o = blank(1.05); [add(o, at, tone(.45, lambda t, n=n: hz(n), .005, 6, (1, .4, .2)), .8) for at, n in ((0, 76), (.12, 79), (.24, 84), (.36, 88))]; return o
def flock(r):      # wings and quacks, without a seam: nothing sounds at either end
    o = blank(6.8); t = .06
    while t < 6.5: add(o, t, hiss(.085, r, .16, 14, .03), 1.5); t += .118 + .01 * r.random()
    t = .3
    while t < 6.3:
        b = r.choice((205, 225, 250))
        for k in range(r.choice((1, 2, 2, 3))): add(o, t, quack(r, b * (1 - .03 * k)), .9 - .12 * k); t += .22
        t += .35 + .5 * r.random()
    return o
def one(r): o = blank(.78); add(o, .02, quack(r, 230, .2), 1); add(o, .3, quack(r, 215, .24), .9); return o
def sniff(r):
    o = blank(1.98)
    for at, d, g in ((.05, .11, 1), (.22, .11, .9), (.39, .14, 1), (.95, .11, .9), (1.12, .11, 1), (1.29, .11, .9), (1.46, .16, 1)):
        x = hiss(d, r, .7, 3, .04); y = hiss(d, r, .2, 3, .04); add(o, at, [a - .8 * b for a, b in zip(x, y)], g); add(o, at, tone(d, lambda t: 320 + 500 * t, .03, 6, (1, .3)), .12)
    return o
def thud(r): o = blank(.54); add(o, 0, tone(.3, lambda t: 48 + 80 * math.exp(-20 * t), .003, 11, (1, .3)), 1); add(o, 0, hiss(.35, r, .3, 14), 1.1); return o
# name: at which second in the sheet, the maker, how loud (RMS)
S = {'barkDucks': (0, spot, .08), 'champ': (4, champ, .09), 'gunSound': (15, pop, .085), 'laugh': (17, giggle, .09), 'loserSound': (20, lost, .045), 'ohYeah': (25, cheer, .035), 'quacking': (28, flock, .05), 'quak': (36, one, .07), 'sniff': (38, sniff, .015), 'thud': (41, thud, .12)}
def level(x, rms, top=.85):
    for _ in range(30):
        now = math.sqrt(sum(v * v for v in x) / len(x)); x = [v * rms / now for v in x]
        if max(map(abs, x)) <= top: break
        x = [top * math.tanh(v / top) for v in x]
    return x
def save(p, x):
    with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(struct.pack('<%dh' % len(x), *(int(v * 32767) for v in x)))
sheet = blank(43)
for n, (at, make, rms) in S.items():
    x = level(make(random.Random(n)), rms); add(sheet, at, x)
    if len(sys.argv) > 1: save(os.path.join(sys.argv[1], n + '.wav'), x)
with tempfile.TemporaryDirectory() as tmp:
    p = os.path.join(tmp, 'a.wav'); save(p, sheet)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', '3', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'audio.ogg')], check=True)
