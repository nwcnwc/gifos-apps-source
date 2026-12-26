#!/usr/bin/env python3
"""python3 pack.py <dir with the PNGs of draw.mjs>: writes the deck and the felt into this folder. The felt is made of numbers alone."""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
here, src = os.path.dirname(os.path.abspath(__file__)), sys.argv[1]
for n in ('colors_small', 'numbers'):
    Image.open(f'{src}/{n}.png').convert('RGBA').save(f'{here}/{n}.png', optimize=True)
for n in ('card', 'scores', 'back'):
    Image.open(f'{src}/{n}.png').convert('RGB').save(f'{here}/{n}.jpg', quality=90, optimize=True)
N = 450; r = random.Random(6); im = Image.new('RGB', (N * 2, N * 2), (20, 104, 62)); d = ImageDraw.Draw(im)
for i in range(26000):   # short threads, wrapped at the edges so that the tile has no seam
    x, y, a, q = r.uniform(0, N * 2), r.uniform(0, N * 2), r.gauss(1.2, .5), r.uniform(5, 13); k = r.uniform(.86, 1.13); c = tuple(int(v * k) for v in (20, 104, 62))
    for u in (-2 * N, 0, 2 * N):
        for v in (-2 * N, 0, 2 * N):
            if -20 < x + u < 2 * N + 20 and -20 < y + v < 2 * N + 20: d.line((x + u, y + v, x + u + math.cos(a) * q, y + v + math.sin(a) * q), fill=c, width=2)
im.resize((N, N), Image.LANCZOS).save(f'{here}/fond.jpg', quality=82, optimize=True)
