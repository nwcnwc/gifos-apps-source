#!/usr/bin/env python3
"""Make this port's own music and clicks: python3 make-music.py

Needs Python 3 and ffmpeg. Writes into vendor/assets/sounds/ three soft
0.1 second clicks and game-background.mp3, a calm 105 second loop: 44 bars at 100 beats a minute, built from sine-like
waves and seeded noise. Notes that ring past the end wrap to the start, so
the loop has no seam.
"""
import array
import math
import os
import random
import subprocess
import tempfile
import wave

RATE = 44100
BEAT = 0.6
BAR = 4 * BEAT
BARS = 44
TOTAL = int(round(BARS * BAR * RATE))
TAU = 2 * math.pi

# Four-bar rounds: (bass note, chord notes) as MIDI numbers.
ROUND_A = [(38, (62, 65, 69)), (34, (58, 62, 65)), (41, (60, 65, 69)), (36, (60, 64, 67))]
ROUND_B = [(31, (58, 62, 67)), (38, (57, 62, 65)), (34, (58, 62, 69)), (33, (57, 61, 64))]

left = array.array('d', bytes(8 * TOTAL))
right = array.array('d', bytes(8 * TOTAL))
cache = {}


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def voice(kind, note, sec):
    key = (kind, note, sec)
    if key in cache:
        return cache[key]
    f = hz(note)
    out = array.array('d')
    for i in range(int(sec * RATE)):
        t = i / RATE
        p = TAU * f * t
        if kind == 'pad':
            v = math.sin(p) + 0.5 * math.sin(p * 1.004) + 0.2 * math.sin(2 * p)
            env = min(1.0, t / 0.6, max(0.0, sec - t) / 0.9)
        elif kind == 'bass':
            v = math.sin(p) + 0.3 * math.sin(2 * p) + 0.12 * math.sin(3 * p)
            env = min(1.0, t / 0.01, max(0.0, sec - t) / 0.08) * math.exp(-1.6 * t)
        else:  # bell
            v = math.sin(p + 1.4 * math.exp(-6 * t) * math.sin(3 * p))
            env = min(1.0, t / 0.004) * math.exp(-5.5 * t)
        out.append(v * env)
    cache[key] = out
    return out


def drum(kind, rng):
    out = array.array('d')
    if kind == 'kick':
        phase = 0.0
        for i in range(int(0.3 * RATE)):
            t = i / RATE
            phase += TAU * (45 + 80 * math.exp(-28 * t)) / RATE
            out.append(math.sin(phase) * math.exp(-11 * t) * min(1.0, t / 0.002))
    else:
        prev = 0.0
        for i in range(int(0.08 * RATE)):
            t = i / RATE
            white = rng.uniform(-1, 1)
            out.append((white - prev) * 0.5 * math.exp(-60 * t))
            prev = white
    return out


def put(sound, at, gain, pan=0.0):
    start = int(round(at * RATE))
    gl, gr = gain * min(1.0, 1 - pan), gain * min(1.0, 1 + pan)
    for i, v in enumerate(sound):
        j = (start + i) % TOTAL
        left[j] += v * gl
        right[j] += v * gr


# file: (pitch in Hz, share of noise, how fast it dies, RMS level before packing;
# the packed files come out near .033, .016 and .011)
CLICKS = {
    'click-10': (2600, 0.5, 70, 0.0389),
    'click-5': (1500, 0.15, 60, 0.0171),
    'click-9': (950, 0.3, 80, 0.0121),
}


def clicks(folder, tmp):
    for name, (pitch, grit, speed, rms) in CLICKS.items():
        rng = random.Random(name)
        data = []
        for i in range(int(0.1 * RATE)):
            t = i / RATE
            v = (1 - grit) * math.sin(TAU * pitch * t) + grit * rng.uniform(-1, 1)
            data.append(v * min(1.0, t / 0.002, (0.1 - t) / 0.01) * math.exp(-speed * t))
        scale = rms / math.sqrt(sum(v * v for v in data) / len(data))
        path = os.path.join(tmp, name + '.wav')
        with wave.open(path, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(array.array('h', (int(v * scale * 32767) for v in data)).tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-map_metadata', '-1',
                        '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libmp3lame',
                        '-b:a', '128k', os.path.join(folder, name + '.mp3')], check=True)


def main():
    rng = random.Random('server-survival')
    kick = drum('kick', rng)
    hat = drum('hat', rng)
    pattern = (0, 1, 2, 3, 2, 1, 2, 0)
    for bar in range(BARS):
        at = bar * BAR
        part = bar // 4          # 0..10
        chords = ROUND_B if part in (4, 5, 8) else ROUND_A
        root, chord = chords[bar % 4]
        for k, n in enumerate(chord):
            put(voice('pad', n, BAR + 0.5), at, 0.055, (k - 1) * 0.6)
        for beat, step in ((0, 0), (1.5, 0), (2, 12), (3, 7)):
            put(voice('bass', root + step, 0.55), at + beat * BEAT, 0.2)
        if part >= 1 and part != 7:
            tones = chord + (chord[0] + 12,)
            lift = 12 if part in (3, 5, 9) else 0
            for e, idx in enumerate(pattern):
                if part in (1, 10) and e % 2:
                    continue
                put(voice('bell', tones[idx] + lift, 0.7), at + e * BEAT / 2, 0.075, -0.45 if e % 2 else 0.45)
        if 2 <= part <= 9 and part != 7:
            for beat in (0, 2):
                put(kick, at + beat * BEAT, 0.22)
            for e in range(8):
                put(hat, at + e * BEAT / 2, 0.07 if e % 2 else 0.03, 0.25)

    top = max(max(map(abs, left)), max(map(abs, right)))
    scale = 0.89 * 32767 / top
    pcm = array.array('h', bytes(4 * TOTAL))
    for i in range(TOTAL):
        pcm[2 * i] = int(left[i] * scale)
        pcm[2 * i + 1] = int(right[i] * scale)

    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, 'vendor', 'assets', 'sounds', 'game-background.mp3')
    with tempfile.TemporaryDirectory() as tmp:
        clicks(os.path.dirname(out), tmp)
        path = os.path.join(tmp, 'music.wav')
        with wave.open(path, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(pcm.tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-map_metadata', '-1',
                        '-metadata', 'title=Server Survival night shift', '-fflags', '+bitexact',
                        '-flags:a', '+bitexact', '-c:a', 'libmp3lame', '-b:a', '256k', out], check=True)
    print(out, round(TOTAL / RATE, 1), 'seconds', os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    main()
