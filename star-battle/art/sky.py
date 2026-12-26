#!/usr/bin/env python3
"""The star field behind the game: python3 sky.py <out.jpg>. Drawn from numbers alone, so it is ours."""
import random, sys
from PIL import Image, ImageDraw, ImageFilter
W, H = 1920, 1080
r = random.Random(27)
im = Image.new('RGB', (W, H), (20, 22, 44))
mist = Image.new('RGB', (W // 8, H // 8), (20, 22, 44)); d = ImageDraw.Draw(mist)
for i in range(46):   # a pale band across the sky
    t = r.random(); x = t * W / 8; y = H / 8 * (.78 - .5 * t) + r.gauss(0, 12); q = r.uniform(7, 20)
    d.ellipse((x - q, y - q * .6, x + q, y + q * .6), fill=r.choice([(27, 28, 60), (32, 28, 66), (24, 34, 66)]))
im = Image.blend(im, mist.filter(ImageFilter.GaussianBlur(9)).resize((W, H), Image.BICUBIC), .9); d = ImageDraw.Draw(im)
for i in range(420):
    x, y, b = r.uniform(4, W - 4), r.uniform(4, H - 4), r.random() ** 3; c = r.choice([(255, 255, 255), (190, 214, 255), (255, 232, 190)]); v = .28 + .6 * b; q = .6 + 1.5 * b
    d.ellipse((x - q, y - q, x + q, y + q), fill=tuple(int(k * v) for k in c))
im.save(sys.argv[1], quality=86, optimize=True)
