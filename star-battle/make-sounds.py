#!/usr/bin/env python3
"""Make this port's own sounds for Star Battle: python3 make-sounds.py

Needs Python 3 and ffmpeg. Writes vendor/sound/{background,shoot,destroyed}.mp3
from plain waves and seeded noise. Run vendor.mjs afterwards to pack them into
vendor/assets.js.
"""
import math
import os
import random
import struct
import subprocess
import tempfile
import wave

RATE = 32000
TAU = 2 * math.pi


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def add(out, start, samples, gain=1.0, wrap=False):
    at = int(round(start * RATE))
    for i, v in enumerate(samples):
        j = at + i
        if wrap:
            j %= len(out)
        if j < len(out):
            out[j] += v * gain


def note(f, sec, duty, fall):
    """A soft-edged pulse wave."""
    out, last = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE
        v = 1.0 if (f * t) % 1.0 < duty else -1.0
        last += 0.35 * (v - last)
        out.append(last * min(1.0, t / 0.004, (sec - t) / 0.02) * math.exp(-fall * t))
    return out


def hiss(sec, rng, smooth, fall):
    out, last = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE
        last += smooth * (rng.uniform(-1, 1) - last)
        out.append(last * min(1.0, t / 0.003) * math.exp(-fall * t))
    return out


def background(rng):
    """A 37.2 second loop: 20 bars in E minor at about 129 beats a minute."""
    beat = 37.2 / 80
    out = [0.0] * int(37.2 * RATE)
    roots = [40, 40, 36, 38]
    chords = [(64, 67, 71), (64, 67, 71), (60, 64, 67), (62, 66, 69)]
    for bar in range(20):
        at = bar * 4 * beat
        root, chord = roots[bar % 4], chords[bar % 4]
        for e in range(8):
            add(out, at + e * beat / 2, note(hz(root + (12 if e % 2 else 0)), beat * 0.45, 0.5, 4), 0.34, True)
        if bar >= 2:
            tones = chord + (chord[1] + 12,)
            order = (0, 1, 2, 3, 2, 1, 0, 2) if bar % 8 < 4 else (3, 2, 1, 0, 1, 2, 3, 1)
            for e, k in enumerate(order):
                add(out, at + e * beat / 2, note(hz(tones[k]), beat * 0.4, 0.25, 6), 0.2, True)
        for b in range(4):
            add(out, at + b * beat, hiss(0.12, rng, 0.08, 30), 1.3, True)
            add(out, at + (b + 0.5) * beat, hiss(0.05, rng, 0.9, 70), 0.14, True)
    return out


def shoot(rng):
    sec = 0.51
    out, phase = [], 0.0
    for i in range(int(sec * RATE)):
        t = i / RATE
        phase += TAU * (180 + 1500 * math.exp(-11 * t)) / RATE
        v = math.sin(phase) + 0.3 * math.sin(2 * phase)
        out.append(v * min(1.0, t / 0.002, (sec - t) / 0.05) * math.exp(-7 * t))
    add(out, 0, hiss(0.08, rng, 0.8, 50), 0.4)
    return out


def destroyed(rng):
    sec = 2.5
    out = [0.0] * int(sec * RATE)
    add(out, 0, hiss(sec, rng, 0.35, 3.5), 0.7)
    add(out, 0, hiss(sec, rng, 0.04, 1.6), 2.4)
    phase = 0.0
    for i in range(len(out)):
        t = i / RATE
        phase += TAU * (35 + 90 * math.exp(-4 * t)) / RATE
        out[i] += 0.6 * math.sin(phase) * math.exp(-2.5 * t)
        out[i] *= min(1.0, (sec - t) / 0.3)
    return out


# name: (builder, RMS level the game was mixed around; 1.0 = full scale)
SOUNDS = {'background': (background, 0.074), 'shoot': (shoot, 0.136), 'destroyed': (destroyed, 0.179)}


def loudness(x, rms, top=0.85):
    """Scale to an RMS level; round off any peaks that would pass the top."""
    for _ in range(30):
        now = math.sqrt(sum(v * v for v in x) / len(x))
        x = [v * rms / now for v in x]
        if max(map(abs, x)) <= top:
            return x
        x = [top * math.tanh(v / top) for v in x]
    return x


def main():
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vendor', 'sound')
    with tempfile.TemporaryDirectory() as tmp:
        for name, (build, rms) in SOUNDS.items():
            data = loudness(build(random.Random(name)), rms)
            path = os.path.join(tmp, name + '.wav')
            with wave.open(path, 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(RATE)
                w.writeframes(struct.pack('<%dh' % len(data), *(int(v * 32767) for v in data)))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-map_metadata', '-1',
                            '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libmp3lame',
                            '-b:a', '64k', os.path.join(folder, name + '.mp3')], check=True)
            print(name, round(len(data) / RATE, 2), 'seconds')


if __name__ == '__main__':
    main()
