#!/usr/bin/env python3
"""Make Floppy Bird's own sounds: python3 make-sounds.py  writes art/<name>.wav. Sine waves and seeded noise only, no recording goes in."""
import math, os, random, struct, wave
RATE, TAU = 22050, 2 * math.pi
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')


def tone(sec, f, a):
    p, o = 0.0, []
    for i in range(int(sec * RATE)):
        t = i / RATE
        p += TAU * f(t) / RATE
        o.append(math.sin(p) * a(t))
    return o


def noise(sec, lo, hi, a, seed):
    r, x, y, o = random.Random(seed), 0.0, 0.0, []
    ka, kb = 1 - math.exp(-TAU * hi / RATE), 1 - math.exp(-TAU * lo / RATE)
    for i in range(int(sec * RATE)):
        x += ka * (r.uniform(-1, 1) - x)
        y += kb * (x - y)
        o.append((x - y) * a(i / RATE))
    return o


def mix(*parts):
    n = max(int(at * RATE) + len(x) for x, at, g in parts)
    o = [0.0] * n
    for x, at, g in parts:
        for i, v in enumerate(x):
            o[int(at * RATE) + i] += v * g
    return o


hump = lambda sec, k=1.0: (lambda t: math.sin(math.pi * min(1, t / sec)) ** k)
ring = lambda k, up=0.004: (lambda t: min(1, t / up) * math.exp(-k * t))
SOUNDS = {  # name: (samples, peak)
    'sfx_wing': (mix((noise(.2, 150, 700, hump(.2), 1), 0, 1), (tone(.2, lambda t: 360 + 400 * t, hump(.2)), 0, .12)), .42),
    'sfx_point': (mix((tone(.5, lambda t: 1047, ring(11)), 0, 1), (tone(.5, lambda t: 3141, ring(20)), 0, .2), (tone(.6, lambda t: 1568, ring(9)), .09, 1), (tone(.6, lambda t: 4704, ring(18)), .09, .15)), .42),
    'sfx_hit': (mix((tone(.3, lambda t: 190 * math.exp(-5 * t) + 60, ring(17, .002)), 0, 1), (noise(.2, 500, 3500, ring(24, .002), 2), 0, 2.2), (tone(.3, lambda t: 830, ring(18, .002)), 0, .7)), .9),
    'sfx_die': (tone(.7, lambda t: 760 * math.exp(-1.9 * t) + 40 * math.sin(TAU * 9 * t), hump(.7, .6)), .3),
    'sfx_swooshing': (noise(.45, 150, 800, hump(.45, 1.6), 3), .2),
}
for name, (x, peak) in SOUNDS.items():
    top = max(map(abs, x))
    n = int(.012 * RATE)
    x = [v * peak / top * min(1, (len(x) - i) / n) for i, v in enumerate(x)]
    with wave.open(os.path.join(here, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(struct.pack('<%dh' % len(x), *(int(v * 32767) for v in x)))
