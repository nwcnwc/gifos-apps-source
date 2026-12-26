#!/usr/bin/env python3
"""Draws our own 35 stages and writes ../stages.js. Every stage is a few shapes mirrored left to right (or turned half round), the
materials get harder as the stages go on, and each is checked: the four starting places are free and lead to the eagle.
    python3 art/stages.py [sheet.png]"""
import json, os, random, subprocess, sys
N = 13; MIR = {'B5': 'Ba', 'Ba': 'B5', 'T5': 'Ta', 'Ta': 'T5'}; FLIP = {'B3': 'Bc', 'Bc': 'B3', 'T3': 'Tc', 'Tc': 'T3'}
HOME = {(11, 5): 'B8', (11, 6): 'Bc', (11, 7): 'B4', (12, 5): 'Ba', (12, 6): 'E', (12, 7): 'B5'}
FREE = {(0, 0), (0, 6), (0, 12), (12, 4), (12, 8), (11, 4), (11, 8), (1, 0), (1, 12), (1, 6), (12, 3), (12, 9), (12, 2), (12, 10)}
def make(seed, k):
    R = random.Random(seed); g = [['X'] * N for _ in range(N)]; turn = R.random() < .3
    hard = k / 34
    def put(r, c, m):
        for (a, b, x) in ((r, c, m), (N - 1 - r, N - 1 - c, MIR.get(FLIP.get(m, m), FLIP.get(m, m))) if turn else (r, N - 1 - c, MIR.get(m, m))):
            if 0 <= a < N and 0 <= b < N and (a, b) not in FREE and (a, b) not in HOME: g[a][b] = x
    def mat():
        x = R.random(); return 'Tf' if x < .06 + .16 * hard else 'Bf'
    def bar(): r, c, n, m = R.randrange(1, 12), R.randrange(0, 6), R.randrange(2, 5), mat(); half = R.random() < .4; [put(r, c + i, m[0] + ('3' if half else 'f')) for i in range(n) if c + i < 7]
    def post(): r, c, n, m = R.randrange(1, 9), R.randrange(0, 7), R.randrange(2, 6), mat(); half = R.random() < .4; [put(r + i, c, m[0] + ('5' if half else 'f')) for i in range(n)]
    def ring(): r, c, h, w = R.randrange(1, 8), R.randrange(0, 4), R.randrange(3, 5), R.randrange(3, 5); m = mat(); gap = R.randrange(4); [put(r + i, c + j, m) for i in range(h) for j in range(w) if (i in (0, h - 1) or j in (0, w - 1)) and not (gap == 0 and i == 0 and j == 1 or gap == 1 and i == h - 1 and j == 1 or gap == 2 and j == 0 and i == 1 or gap == 3 and j == w - 1 and i == 1)]
    def steps(): r, c, n, m, d = R.randrange(1, 7), R.randrange(0, 4), R.randrange(3, 6), mat(), R.choice((1, -1)); [put(r + i, c + (i if d > 0 else n - 1 - i), m) for i in range(n)]
    def cross(): r, c, m = R.randrange(2, 10), R.randrange(1, 6), mat(); [put(r + a, c + b, m) for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))]
    def dots(): r, c, m = R.randrange(1, 8), R.randrange(0, 2), mat(); [put(r + 2 * i, c + 2 * j, m) for i in range(3) for j in range(3)]
    def patch(m): r, c, h, w = R.randrange(1, 10), R.randrange(0, 6), R.randrange(2, 4), R.randrange(2, 4); [put(r + i, c + j, m) for i in range(h) for j in range(w)]
    def stream():
        c = R.randrange(1, 6); r = R.randrange(3, 9); [put(r + (1 if j >= 2 and R.random() < .3 else 0), c + j, 'R') for j in range(R.randrange(2, 5)) if c + j < 6]
    shapes = [bar, post, ring, steps, cross, dots]
    for _ in range(R.randrange(4, 8)): R.choice(shapes)()
    if R.random() < .55: patch('F')
    if k > 2 and R.random() < .5: stream()
    if k > 5 and R.random() < .3: patch('S')
    for p, m in HOME.items(): g[p[0]][p[1]] = m
    return g
def ok(g):
    solid = sum(c[0] in 'BTR' for r in g for c in r); steel = sum(c[0] == 'T' for r in g for c in r)
    if not 42 <= solid <= 84 or steel > 22: return False
    seen = {(12, 4)}; q = [(12, 4)]
    while q:
        r, c = q.pop()
        for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= a < N and 0 <= b < N and (a, b) not in seen and g[a][b][0] not in 'TRE': seen.add((a, b)); q.append((a, b))
    if not all(p in seen for p in ((0, 0), (0, 6), (0, 12), (12, 8), (11, 6))): return False
    return max(sum(c == 'X' for c in r) for r in g[2:11]) < 12      # no row lies wide open
def bots(k):
    n = {'armor': k * 8 // 34 + (k % 3 == 2), 'power': min(7, k // 4), 'fast': 2 + (k * 3) % 5}; rest = 20 - sum(n.values()); order = [('basic', rest)] + [(t, n[t]) for t in (('fast', 'power', 'armor') if k % 2 == 0 else ('armor', 'fast', 'power'))]
    if k % 4 == 3: order = order[1:] + order[:1]
    return ['%d*%s' % (c, t) for t, c in order if c > 0]
def stage(k, seed): return {'name': str(k + 1), 'difficulty': 1 + k * 3 // 34, 'map': [''.join('%-3s' % c for c in r) for r in make(seed, k)], 'bots': bots(k), 'seed': seed}
here = os.path.dirname(os.path.abspath(__file__))
# Of twelve candidates for every stage the one is taken whose eagle, undefended, stands nearest to the time wanted: 19 seconds at first, 12 at the end, in four of five runs.
out = []; seed = 27000
for k in range(35):
    c = []
    while len(c) < 12:
        seed += 1
        g = make(seed, k)
        if ok(g) and sum(m[0] == 'T' for r in g for m in r) <= 3 * k: c.append(stage(k, seed))      # little steel at first
    t = json.loads(subprocess.run(['node', os.path.join(here, 'weigh.mjs')], input=json.dumps(c), capture_output=True, text=True, check=True).stdout)
    want = 19 - 7 * k / 34; n = min(range(12), key=lambda i: abs(t[i] - want)); c[n]['stands'] = round(t[n]); out.append(c[n])
print('the eagle stands', [s['stands'] for s in out], 'seconds')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    S = 12; im = Image.new('RGB', (7 * (13 * S + 14), 5 * (13 * S + 26)), '#333'); d = ImageDraw.Draw(im); COL = dict(B='#b5582a', T='#c8ccd2', R='#2f6fd0', F='#3b8f3a', S='#e6eef5', E='#ffd34d')
    for i, s in enumerate(out):
        x0, y0 = (i % 7) * (13 * S + 14) + 7, (i // 7) * (13 * S + 26) + 18; d.rectangle((x0, y0, x0 + 13 * S, y0 + 13 * S), fill='#000'); d.text((x0, y0 - 13), '%s  %d' % (s['name'], s['seed']), fill='#fff')
        for r, row in enumerate(s['map']):
            for c in range(13):
                v = row[3 * c:3 * c + 3].strip(); b = v[1:] or 'f'
                if v[0] == 'X': continue
                bits = int(b, 16)
                for q in range(4):
                    if bits >> q & 1 or v[0] in 'RFSE': d.rectangle((x0 + c * S + (q & 1) * S // 2, y0 + r * S + (q >> 1) * S // 2, x0 + c * S + (q & 1) * S // 2 + S // 2 - 1, y0 + r * S + (q >> 1) * S // 2 + S // 2 - 1), fill=COL[v[0]])
    im.save(sys.argv[1])
for s in out: del s['seed'], s['stands']
open(os.path.join(here, '..', 'stages.js'), 'w').write('/* Our own 35 stages, drawn by art/stages.py; change them there. */\n(function(root){\n\'use strict\';\nroot.BC_STAGES = ' + json.dumps(out, separators=(',', ':')) + ';\n})(typeof globalThis !== \'undefined\' ? globalThis : this);\n')
