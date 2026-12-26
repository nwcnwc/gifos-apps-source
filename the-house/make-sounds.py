#!/usr/bin/env python3
"""Make this port's own sounds for The House: python3 make-sounds.py

Needs Python 3 and ffmpeg. Writes vendor/sound/<name>.mp3 and .ogg.
Every sound is computed from sine waves and seeded noise, so no recording
goes in. Lengths are the lengths the game was built around.
"""
import math
import os
import random
import struct
import subprocess
import sys
import tempfile
import wave

RATE = 32000
TAU = 2 * math.pi


def silence(sec):
    return [0.0] * int(sec * RATE)


def noise(sec, rng):
    return [rng.uniform(-1, 1) for _ in range(int(sec * RATE))]


def lowpass(x, hz):
    a = 1 - math.exp(-TAU * hz / RATE)
    y, out = 0.0, []
    for v in x:
        y += a * (v - y)
        out.append(y)
    return out


def highpass(x, hz):
    return [v - w for v, w in zip(x, lowpass(x, hz))]


def rumble(sec, rng, hz):
    return level(lowpass(lowpass(noise(sec, rng), hz), hz), 1.0)


def tone(sec, f, shape=math.sin):
    """A tone whose pitch may move: f is a number or a function of time."""
    fn = f if callable(f) else (lambda t: f)
    phase, out = 0.0, []
    for i in range(int(sec * RATE)):
        phase += TAU * fn(i / RATE) / RATE
        out.append(shape(phase))
    return out


def square(p):
    return 0.7 if math.sin(p) >= 0 else -0.7


def shape(x, fn):
    return [v * fn(i / RATE) for i, v in enumerate(x)]


def fade(x, rise, fall):
    end = len(x) / RATE
    return shape(x, lambda t: min(1.0, t / rise, max(0.0, end - t) / fall))


def decay(x, k, attack=0.003):
    return shape(x, lambda t: min(1.0, t / attack) * math.exp(-k * t))


def add(base, x, at=0.0, gain=1.0):
    start = int(at * RATE)
    for i, v in enumerate(x[:max(0, len(base) - start)]):
        base[start + i] += v * gain
    return base


def level(x, peak):
    top = max((abs(v) for v in x), default=0) or 1.0
    return [v * peak / top for v in x]


def loudness(x, rms, top=0.9):
    """Scale to an RMS level; round off any peaks that would pass the top."""
    for _ in range(30):
        now = math.sqrt(sum(v * v for v in x) / len(x))
        x = [v * rms / now for v in x]
        if max(map(abs, x)) <= top:
            return x
        x = [top * math.tanh(v / top) for v in x]
    return x


def air(sec, rng, lo, hi, fn):
    """Moving air between two pitches: what a small speaker can give of a deep sound."""
    return shape(level(highpass(lowpass(noise(sec, rng), hi), lo), 1.0), fn)


def drone(sec, rng, freqs, wind=0.3, breath=0.11):
    out = silence(sec)
    for n, f in enumerate(freqs):
        rate = breath * (1 + n * 0.37)
        off = rng.uniform(0, TAU)
        add(out, shape(tone(sec, f), lambda t: 0.6 + 0.4 * math.sin(TAU * rate * t + off)), 0, 1 / len(freqs))
        add(out, tone(sec, f * 1.006), 0, 0.4 / len(freqs))
    add(out, shape(rumble(sec, rng, 500), lambda t: 0.5 + 0.5 * math.sin(TAU * breath * t)), 0, wind)
    return out


def thud(rng, f, k, grit=0.4, sec=0.5):
    out = decay(tone(sec, lambda t: f * math.exp(-4 * t)), k)
    return add(out, decay(rumble(sec, rng, 900), k * 1.6), 0, grit)


def clack(rng):
    out = thud(rng, 150, 34, 0.9, 0.16)
    return add(out, decay(tone(0.16, 1730), 60), 0, 0.15)


def pluck(sec, f, rng):
    size = int(RATE / f)
    ring = lowpass(lowpass(noise((size + 0.5) / RATE, rng), 500), 700)
    mean = sum(ring) / size
    ring = [v - mean for v in ring]     # else the string hums around an offset
    out = []
    for i in range(int(sec * RATE)):
        v = ring[i % size]
        ring[i % size] = 0.498 * (v + ring[(i + 1) % size])
        out.append(v)
    return fade(out, 0.012, 0.08)


def scrape(sec, rng, f, sweep, rough):
    mod = tone(sec, rough)

    def pitch(t):
        i = min(len(mod) - 1, int(t * RATE))
        return f + sweep * t + f * 0.35 * mod[i]

    out = tone(sec, pitch)
    add(out, tone(sec, lambda t: (f + sweep * t) * 1.483), 0, 0.5)
    add(out, highpass(noise(sec, rng), 2500), 0, 0.25)
    return fade(out, 0.04, 0.25)


def absorbing(sec, rng):
    out = drone(sec, rng, [48, 72.5, 97], 0.5, 0.23)
    swirl = shape(tone(sec, lambda t: 110 + 24 * t + 30 * math.sin(TAU * (0.3 + 0.12 * t) * t)),
                  lambda t: (t / sec) ** 1.5)
    add(out, swirl, 0, 0.45)
    add(out, air(sec, rng, 900, 5000, lambda t: (t / sec) * (0.6 + 0.4 * math.sin(TAU * 0.5 * t))), 0, 0.9)
    add(out, shape(tone(sec, lambda t: 1500 + 400 * math.sin(TAU * 0.21 * t)), lambda t: (t / sec) ** 2), 0, 0.12)
    return fade(out, 2.0, 1.2)


def beep(sec, rng):
    return fade(tone(sec, 1180), 0.004, 0.02)


def darkness(sec, rng):
    out = decay(tone(sec, lambda t: 85 - 30 * t), 2.2, 0.05)
    add(out, decay(rumble(sec, rng, 260), 2.0, 0.2), 0, 0.8)
    add(out, air(sec, rng, 600, 2600, lambda t: math.sin(math.pi * t / sec) ** 2), 0, 0.9)
    return fade(out, 0.02, 0.2)


def darkness_retract(sec, rng):
    out = silence(sec)
    add(out, tone(sec, lambda t: 140 * math.exp(-0.14 * t)), 0, 0.5)
    add(out, tone(sec, lambda t: 211 * math.exp(-0.15 * t)), 0, 0.25)
    add(out, shape(rumble(sec, rng, 420), lambda t: 0.6 + 0.4 * math.sin(TAU * (5 - 0.4 * t) * t)), 0, 0.7)
    return fade(out, 1.2, 4.0)


def ekg(sec, rng):
    out = silence(sec)
    at = 0.2
    while at < 7.4:
        add(out, fade(tone(0.11, 988), 0.004, 0.03), at)
        at += 0.9
    add(out, fade(tone(sec - 7.6, 988), 0.01, 0.6), 7.6, 0.8)
    return out


def explosion(sec, rng):
    out = silence(sec)
    add(out, decay(rumble(sec, rng, 2500), 3.0), 0, 0.8)
    add(out, decay(rumble(sec, rng, 180), 0.55, 0.02), 0, 1.0)
    add(out, decay(tone(sec, lambda t: 30 + 60 * math.exp(-2 * t)), 0.7), 0, 0.7)
    for _ in range(90):
        at = 0.2 + rng.random() ** 1.6 * (sec - 1.0)
        add(out, clack(rng), at, 0.28 * math.exp(-0.45 * at))
    return fade(out, 0.002, 1.5)


def footstep(sec, rng):
    out = thud(rng, 110, 22, 0.8, sec)
    add(out, decay(air(sec, rng, 300, 1800, lambda t: 1.0), 26, 0.01), 0.02, 1.0)
    return fade(out, 0.002, 0.08)


def picture_snow(sec, rng):
    out = silence(sec)
    add(out, drone(sec, rng, [220, 277.2, 329.6, 440], 0.12, 0.08), 0, 0.7)
    add(out, shape(highpass(rumble(sec, rng, 1800), 700),
                   lambda t: 0.5 + 0.5 * math.sin(TAU * t / 8.0 - 1.4)), 0, 0.22)
    for k, f in enumerate([880, 1108.7, 987.8, 1318.5, 880, 740]):
        add(out, decay(tone(3.0, f), 1.8, 0.02), 1.5 + k * 3.6, 0.16)
    return fade(out, 1.5, 1.5)


def scary(sec, rng):
    out = silence(sec)
    for f in (415, 440, 587, 622, 932):
        add(out, tone(sec, lambda t, f=f: f * (1 + 0.05 * t)), 0, 0.2)
    add(out, decay(highpass(noise(sec, rng), 1500), 14), 0, 0.5)
    return fade(out, 0.005, 0.35)


def scene_corridor(sec, rng):
    out = drone(sec, rng, [55, 58.3, 110.4], 0.35, 0.17)
    at, gap = 2.0, 1.6
    while at < sec - 1.5:
        add(out, thud(rng, 70, 11, 0.2), at, 0.7)
        add(out, thud(rng, 60, 13, 0.2), at + 0.28, 0.5)
        at += gap
        gap = max(0.7, gap * 0.92)
    swell = shape(tone(sec, lambda t: 466 + 6 * t), lambda t: (t / sec) ** 3)
    add(out, swell, 0, 0.35)
    add(out, air(sec, rng, 350, 1600, lambda t: 0.4 + 0.3 * math.sin(TAU * 0.13 * t)), 0, 1.1)
    return fade(out, 2.0, 1.5)


def screech(sec, rng):
    return scrape(sec, rng, 1250, 500, 31)


def screech2(sec, rng):
    return scrape(sec, rng, 760, -260, 47)


def sliding_door(sec, rng):
    out = shape(rumble(sec, rng, 1400), lambda t: 0.7 + 0.3 * square(TAU * 38 * t))
    add(out, air(sec, rng, 1500, 7000, lambda t: 0.8), 0, 0.9)
    out = fade(out, 0.05, 0.08)
    add(out, thud(rng, 130, 30, 0.6, 0.12), sec - 0.13, 1.0)
    return out


def string(sec, rng):
    return pluck(sec, 98, rng)


def teleport(sec, rng):
    out = tone(sec, lambda t: 220 * (8 ** (t / sec)))
    add(out, tone(sec, lambda t: 333 * (8 ** (t / sec)) + 25 * math.sin(TAU * 18 * t)), 0, 0.6)
    add(out, shape(highpass(noise(sec, rng), 4000), lambda t: (t / sec) ** 2), 0, 0.3)
    return fade(out, 0.03, 0.25)


def ride(sec, rng, gap, hum):
    out = silence(sec)
    add(out, rumble(sec, rng, 240), 0, 0.6)
    add(out, air(sec, rng, 300, 1500, lambda t: 0.7 + 0.3 * math.sin(TAU * 0.4 * t)), 0, 0.8)
    add(out, tone(sec, hum), 0, 0.12)
    at = 0.1
    while at < sec - 0.5:
        add(out, clack(rng), at, 0.5)
        add(out, clack(rng), at + 0.17, 0.38)
        at += gap
    return out


def train(sec, rng):
    return fade(ride(sec, rng, 0.82, 92), 0.4, 0.4)


def train_ambient(sec, rng):
    out = ride(sec, rng, 1.07, 73)
    add(out, rumble(sec, rng, 900), 0, 0.12)
    return fade(out, 0.3, 0.3)


def train_start(sec, rng):
    out = silence(sec)
    add(out, shape(rumble(sec, rng, 240), lambda t: 0.15 + 0.85 * t / sec), 0, 0.6)
    add(out, air(sec, rng, 500, 4000, lambda t: 0.2 + 0.8 * t / sec), 0, 0.9)
    add(out, shape(tone(sec, lambda t: 40 + 52 * t / sec), lambda t: t / sec), 0, 0.18)
    add(out, decay(highpass(noise(1.4, rng), 2200), 2.4, 0.05), 0, 0.35)
    at, gap = 1.6, 2.1
    while at < sec - 0.4:
        add(out, clack(rng), at, 0.5)
        add(out, clack(rng), at + min(0.3, gap / 4), 0.38)
        at += gap
        gap = max(0.82, gap * 0.82)
    return fade(out, 0.1, 0.5)


def void(sec, rng):
    out = drone(sec, rng, [65.4, 98.3, 131.9], 0.45, 0.4)
    add(out, air(sec, rng, 300, 1400, lambda t: math.sin(math.pi * t / sec)), 0, 0.5)
    return fade(out, 1.2, 1.5)


def wrong(sec, rng):
    out = tone(sec, 415, square)
    add(out, tone(sec, 440, square), 0, 0.8)
    return fade(lowpass(out, 4000), 0.006, 0.05)


# name: (builder, seconds, loudness). Loudness is the RMS level (1.0 = full
# scale); soundcheck'd so that the ear hears each about as loud as the game expects.
SOUNDS = {
    'absorbing': (absorbing, 22.13, 0.075),
    'beep': (beep, 0.157, 0.270),
    'darkness': (darkness, 1.49, 0.02),
    'darkness_retract': (darkness_retract, 10.04, 0.22),
    'ekg': (ekg, 10.05, 0.13),
    'explosion': (explosion, 9.01, 0.069),
    'footstep': (footstep, 0.425, 0.011),
    'picture_snow': (picture_snow, 23.98, 0.106),
    'scary': (scary, 0.877, 0.162),
    'scene_corridor': (scene_corridor, 17.95, 0.095),
    'screech': (screech, 0.98, 0.029),
    'screech2': (screech2, 1.096, 0.169),
    'sliding_door': (sliding_door, 0.49, 0.033),
    'string': (string, 0.504, 0.218),
    'teleport': (teleport, 1.01, 0.028),
    'train': (train, 15.70, 0.043),
    'train_ambient': (train_ambient, 16.05, 0.0014),
    'train_start': (train_start, 14.19, 0.15),
    'void': (void, 5.49, 0.037),
    'wrong': (wrong, 0.607, 0.27),
}


def main():
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'sound')
    names = sys.argv[1:] or sorted(SOUNDS)
    with tempfile.TemporaryDirectory() as tmp:
        for name in names:
            build, sec, rms = SOUNDS[name]
            # A plucked string's sharp edges swell when packed as mp3: more headroom.
            data = loudness(build(sec, random.Random(name)), rms, 0.6 if name == 'string' else 0.9)
            path = os.path.join(tmp, name + '.wav')
            with wave.open(path, 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(RATE)
                w.writeframes(struct.pack('<%dh' % len(data), *(int(v * 32767) for v in data)))
            for ext, codec in (('mp3', ['libmp3lame', '-q:a', '5']), ('ogg', ['libvorbis', '-q:a', '3'])):
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-map_metadata', '-1',
                                '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', *codec,
                                os.path.join(out_dir, name + '.' + ext)], check=True)
            print(name, round(len(data) / RATE, 3))


if __name__ == '__main__':
    main()
