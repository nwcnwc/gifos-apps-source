#!/usr/bin/env python3
"""Makes this port's own sounds from plain waves and seeded noise: python3 make-sounds.py. Needs ffmpeg. Writes vendor/sound/*.ogg."""
import math, os, random, struct, subprocess, tempfile, wave
RATE = 32000
def hz(n): return 440.0 * 2 ** ((n - 69) / 12)
def env(t, sec, a, fall): return min(1.0, t / a, max(0.0, (sec - t) / min(.02, sec / 4))) * math.exp(-fall * t)
def sweep(sec, f, a=.002, fall=6, second=.3):
    out, ph = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE; ph += 2 * math.pi * f(t) / RATE; out.append((math.sin(ph) + second * math.sin(2 * ph)) * env(t, sec, a, fall))
    return out
def hiss(sec, rng, smooth, fall):
    out, last = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE; last += smooth * (rng.uniform(-1, 1) - last); out.append(last * env(t, sec, .002, fall))
    return out
def horn(f, sec, bright=.5):   # a soft brass-like tone: six partials that open a little after the start
    out = []
    for i in range(int(sec * RATE)):
        t = i / RATE; o = min(1.0, t / .05) * bright; out.append(sum(math.sin(2 * math.pi * f * k * t) * o ** (k - 1) / k for k in range(1, 7)) * env(t, sec, .008, 1.2))
    return out
def mix(sec, *parts):
    out = [0.0] * int(sec * RATE)
    for at, data, g in parts:
        s = int(at * RATE)
        for i, v in enumerate(data):
            if s + i < len(out): out[s + i] += v * g
    n = int(.01 * RATE)
    for i in range(n): out[-1 - i] *= i / n
    return out
def tune(sec, notes, **kw): return mix(sec, *[(at, horn(hz(n), d, **kw), g) for at, n, d, g in notes])
S = {
  'bullet_shot': (lambda r: mix(.10, (0, sweep(.10, lambda t: 260 + 900 * math.exp(-40 * t), fall=22), 1), (0, hiss(.03, r, .7, 60), .5)), .10),
  'bullet_hit_1': (lambda r: mix(.08, (0, hiss(.08, r, .35, 35), 1.4), (0, sweep(.06, lambda t: 420 - 2500 * t, fall=40), .5)), .05),
  'bullet_hit_2': (lambda r: mix(.075, (0, sweep(.075, lambda t: 1830, fall=45, second=.6), .7), (0, sweep(.075, lambda t: 2710, fall=60, second=0), .4)), .035),
  'explosion_1': (lambda r: mix(.32, (0, hiss(.32, r, .25, 11), 1.5), (0, sweep(.3, lambda t: 55 + 130 * math.exp(-14 * t), fall=9), .8)), .15),
  'explosion_2': (lambda r: mix(.55, (0, hiss(.55, r, .16, 6), 1.8), (.06, hiss(.4, r, .45, 14), .6), (0, sweep(.55, lambda t: 38 + 95 * math.exp(-8 * t), fall=5), 1)), .18),
  'game_over': (lambda r: tune(1.75, [(0, 62, .42, 1), (0, 58, .42, .6), (.42, 60, .42, 1), (.42, 55, .42, .6), (.86, 55, .85, 1), (.86, 50, .85, .7), (.86, 43, .85, .6)]), .13),
  'pause': (lambda r: mix(.6, (0, sweep(.18, lambda t: hz(79), fall=14), 1), (.14, sweep(.18, lambda t: hz(74), fall=14), 1), (.28, sweep(.3, lambda t: hz(67), fall=9), 1)), .12),
  'powerup_appear': (lambda r: mix(.47, *[(k * .07, sweep(.16, lambda t, k=k: hz([72, 79, 76, 83, 88][k]), fall=16), .9) for k in range(5)]), .07),
  'powerup_pick': (lambda r: mix(.65, (0, sweep(.3, lambda t: hz(67), fall=9), .8), (.09, sweep(.3, lambda t: hz(74), fall=9), .8), (.18, sweep(.46, lambda t: hz(83) * (1 + .006 * math.sin(38 * t)), fall=6), 1)), .09),
  'stage_start': (lambda r: tune(4.3, [(0, 50, .5, 1), (0, 57, .5, .7), (.5, 57, .25, 1), (.75, 62, .7, 1), (.75, 53, .7, .6), (1.5, 60, .25, 1), (1.75, 65, .7, 1), (1.75, 57, .7, .6), (2.5, 64, .24, 1), (2.75, 62, .24, 1), (3.0, 69, 1.25, 1), (3.0, 62, 1.25, .7), (3.0, 50, 1.25, .8)]), .12),
  'statistics_1': (lambda r: mix(.04, (0, sweep(.04, lambda t: 1250, fall=60), 1)), .055),
}
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'sound')
for name, (make, rms) in S.items():
    x = make(random.Random(name))
    for _ in range(30):
        now = math.sqrt(sum(v * v for v in x) / len(x)); x = [v * rms / now for v in x]
        if max(map(abs, x)) <= .85: break
        x = [.85 * math.tanh(v / .85) for v in x]
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, 'a.wav')
        with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(struct.pack('<%dh' % len(x), *(int(v * 32767) for v in x)))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', '4', os.path.join(here, name + '.ogg')], check=True)
    print(name, round(len(x) / RATE, 2))
