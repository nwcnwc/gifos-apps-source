#!/usr/bin/env python3
"""Make the fifty warehouses: python3 make-levels.py

Each warehouse starts solved in a random room. The script then pulls boxes
backwards, breadth first, through every position it can reach, and picks one
far from the start. The way back is the solution, and no shorter one (counted
in pushes) exists. build.mjs replays every solution with the game's own rules.

Writes vendor/levels.json, levels.js and solutions.json. Same output each run.
"""
import json
import os
import random
from collections import deque

COUNT = 50
W = 12  # width of the working grid; the outer ring is always wall
STEPS = {'u': -W, 'd': W, 'l': -1, 'r': 1}
LIMIT = 150000  # positions searched per room


def bits(mask):
    while mask:
        low = mask & -mask
        yield low.bit_length() - 1
        mask ^= low


def reach(free, seed):
    """Every cell of `free` the keeper can walk to from the cells in `seed`."""
    seen = seed
    while True:
        grown = (seen | seen << 1 | seen >> 1 | seen << W | seen >> W) & free
        if grown == seen:
            return seen
        seen = grown


def room(rng, width, height, density):
    cells = {y * W + x for y in range(1, height + 1) for x in range(1, width + 1)}
    for _ in range(int(width * height * density)):
        at = rng.choice(sorted(cells))
        shape = rng.choice([(0,), (0, 1), (0, W), (0, 1, W)])
        cells -= {at + d for d in shape}
    floor = 0
    for c in cells:
        floor |= 1 << c
    best = 0
    left = floor
    while left:
        part = reach(floor, left & -left)
        if bin(part).count('1') > bin(best).count('1'):
            best = part
        left &= ~part
    return best


def search(floor, goals):
    """Pull from the solved position. Returns {(boxes, keeper area): record}."""
    seen, queue = {}, deque()
    left = floor & ~goals
    while left:
        area = reach(floor & ~goals, left & -left)
        seen[(goals, area)] = (0, None, None)
        queue.append((goals, area))
        left &= ~area
    while queue and len(seen) < LIMIT:
        state = queue.popleft()
        boxes, area = state
        depth = seen[state][0]
        for box in bits(boxes):
            for letter, d in STEPS.items():
                # The push "box from `back` to `box`, moving d", undone.
                back, keeper = box - d, box - 2 * d
                if keeper < 0 or not area >> back & 1:
                    continue
                if not floor >> keeper & 1 or boxes >> keeper & 1:
                    continue
                moved = boxes ^ (1 << box) | (1 << back)
                new = (moved, reach(floor & ~moved, 1 << keeper))
                if new not in seen:
                    seen[new] = (depth + 1, state, (back, letter))
                    queue.append(new)
    return seen


def walk(free, start, end):
    """Shortest walk from start to end as letters."""
    came, queue = {start: ''}, deque([start])
    while queue:
        at = queue.popleft()
        if at == end:
            return came[at]
        for letter, d in STEPS.items():
            to = at + d
            if to not in came and free >> to & 1:
                came[to] = came[at] + letter
                queue.append(to)
    raise AssertionError('no way for the keeper')


def solve_path(floor, seen, state, keeper):
    """Moves from a searched position back to solved; pushes in capitals."""
    out, used = '', 1 << keeper
    boxes_moved = []
    while seen[state][1] is not None:
        _depth, parent, (box, letter) = seen[state]
        boxes, d = state[0], STEPS[letter]
        stand = box - d
        path = walk(floor & ~boxes, keeper, stand)
        at = keeper
        for step in path:
            at += STEPS[step]
            used |= 1 << at
        out += path + letter.upper()
        boxes_moved.append((box, box + d))
        keeper = box
        used |= 1 << box | 1 << (box + d)
        state = parent
    return out, used, boxes_moved


def switches(moves):
    """How often the solution leaves one box for another."""
    n, last = 0, None
    for start, end in moves:
        if start != last:
            n += 1
        last = end
    return n


def draw(floor, boxes, goals, keeper):
    walls = set()
    for c in bits(floor):
        for d in (-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1):
            if not floor >> (c + d) & 1:
                walls.add(c + d)
    shown = walls | set(bits(floor))
    xs = [c % W for c in shown]
    ys = [c // W for c in shown]
    text = ''
    for y in range(min(ys), max(ys) + 1):
        for x in range(min(xs), max(xs) + 1):
            c = y * W + x
            if c in walls:
                text += '#'
            elif not floor >> c & 1:
                text += ' '
            elif boxes >> c & 1:
                text += '*' if goals >> c & 1 else '$'
            elif c == keeper:
                text += '+' if goals >> c & 1 else '@'
            else:
                text += '.' if goals >> c & 1 else '-'
    return max(xs) - min(xs) + 1, max(ys) - min(ys) + 1, text


def plan(n):
    """Boxes, room sizes and the fewest pushes wanted for warehouse n."""
    if n <= 4:
        return 1, [(5, 4), (5, 5)], 2 + n
    if n <= 12:
        return 2, [(5, 5), (6, 5)], 4 + n
    if n <= 28:
        return 3, [(6, 5), (6, 6), (7, 6)], 8 + n * 7 // 10
    if n <= 42:
        return 4, [(7, 6), (7, 7)], 10 + n * 8 // 10
    return 5, [(7, 6), (7, 7)], 8 + n


def candidate(rng, boxes, sizes, wanted):
    width, height = rng.choice(sizes)
    floor = room(rng, width, height, 0.14)
    cells = list(bits(floor))
    if len(cells) < boxes * 4 + 6:
        return None
    goals = 0
    spot = rng.choice(cells)
    near = sorted(cells, key=lambda c: abs(c % W - spot % W) + abs(c // W - spot // W) + rng.random() * 4)
    for c in near[:boxes]:
        goals |= 1 << c
    seen = search(floor, goals)
    # Hard enough, and no box already home.
    pool = [s for s, rec in seen.items() if rec[0] >= wanted and not s[0] & goals]
    if not pool:
        deep = [s for s, rec in seen.items() if not s[0] & goals and rec[0] > 0]
        if not deep:
            return None
        top = max(seen[s][0] for s in deep)
        pool = [s for s in deep if seen[s][0] == top]
    low = min(seen[s][0] for s in pool)
    pool = sorted(s for s in pool if seen[s][0] <= low + 3)
    best = None
    for state in rng.sample(pool, min(40, len(pool))):
        keeper = rng.choice(list(bits(state[1])))
        moves, used, pushed = solve_path(floor, seen, state, keeper)
        score = (min(seen[state][0], wanted), switches(pushed))
        if best is None or score > best[0]:
            best = (score, state, keeper, moves, used, pushed)
    score, state, keeper, moves, used, pushed = best
    # Floor the solution never touches becomes wall.
    floor = used | goals | state[0]
    w, h, text = draw(floor, state[0], goals, keeper)
    return {'w': w, 'h': h, 'boxes': boxes, 'map': text, 'pushes': seen[state][0],
            'switches': score[1], 'moves': moves}


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    rng = random.Random('sokoban-warehouses')
    made, maps = [], set()
    for n in range(1, COUNT + 1):
        boxes, sizes, wanted = plan(n)
        best = None
        for attempt in range(40):
            c = candidate(rng, boxes, sizes, wanted)
            if c is None or c['map'] in maps:
                continue
            value = (min(c['pushes'], wanted), min(c['switches'], boxes * 2))
            if best is None or value > best[0]:
                best = (value, c)
            if attempt >= 3 and best[0] >= (wanted, boxes + 1 if boxes > 1 else 1):
                break
        level = best[1]
        maps.add(level['map'])
        made.append(level)
        print(n, 'boxes', boxes, 'pushes', level['pushes'], 'turns', level['switches'],
              '%dx%d' % (level['w'], level['h']), flush=True)

    made.sort(key=lambda c: (c['boxes'], c['pushes'], c['switches']))
    levels = [{'id': i + 1, 'w': c['w'], 'h': c['h'], 'boxes': c['boxes'], 'map': c['map']}
              for i, c in enumerate(made)]
    compact = json.dumps(levels, separators=(',', ':'))

    def write(name, text):
        with open(os.path.join(here, name), 'w', encoding='utf-8') as f:
            f.write(text)

    write('vendor/levels.json', compact)
    write('levels.js', '(function(root){\n"use strict";\nvar SK=root.SK||(root.SK={});\nSK.levels=' +
          compact + ';\n})(this);\n')
    write('solutions.json', json.dumps([c['moves'] for c in made], indent=0) + '\n')


if __name__ == '__main__':
    main()
