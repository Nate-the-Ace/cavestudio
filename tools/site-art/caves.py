"""Draws the website's made-up caves: docs/prototypes/interface/caves/<name>.json, opened in the browser sample with ?cave=<name>.
Each starts with the sample cave's entrance shaft, which the moving cavers in the big room need, and goes its own way from there."""
import json, math, random, os
home = os.path.join(os.path.dirname(__file__), '../../docs/prototypes/interface'); START = json.load(open(home + '/cave.json'))[:12]; A = (124.500000, -43.9, -117.5, 5); A = tuple(START[11][4:7]) + (START[11][7],)
def cave(name, seed, paths):
    R = random.Random(seed); legs = [list(l) for l in START]
    for P in paths:
        for a, b in zip(P, P[1:]):
            d = math.dist(a[:3], b[:3]); flat = math.dist(a[:2], b[:2]); n = max(1, round(d / 30)) if flat > 8 else 1; prev = a
            for i in range(1, n + 1):
                t = i / n; q = [a[k] + (b[k] - a[k]) * t for k in range(4)]
                if i < n: s = R.uniform(-.13, .13) * d / n * 1.6; q[0] += -(b[1] - a[1]) / flat * s; q[1] += (b[0] - a[0]) / flat * s; q[3] *= R.uniform(.75, 1.15)
                q = tuple(q) if i < n else b; legs.append([*prev, *q]); prev = q
    json.dump([[round(v, 3) for v in l] for l in legs], open(f'{home}/caves/{name}.json', 'w'), separators=(',', ':')); L = sum(math.dist(l[:3], l[4:7]) for l in legs); print(name, len(legs), 'legs', round(L), 'ft', round(max(-min(l[2], l[6]) for l in legs)), 'ft deep')
def river():
    z = lambda x: -118 - x * .05; p = lambda x, y, r, up=0: (x, y, z(x) + up, r)
    j1, hall, j2, j3, room, j4 = p(228, -62, 10), p(335, -128, 27), p(392, -152, 14), p(452, -138, 11), p(566, -206, 22), p(690, -194, 10)
    n1, s1, s2, n2, b1 = p(262, 24, 5, 3), p(252, -242, 6, 4), p(204, -266, 8, 5), p(496, -60, 6, 3), p(550, -258, 9, 2)
    return [[A, p(172, -72, 8), j1, p(282, -84, 13), hall, j2, j3, p(512, -164, 12), room, p(624, -216, 12), j4, p(748, -212, 6)],
        [j1, p(236, -16, 5, 2), n1, p(254, 66, 6, 5), p(288, 96, 4, 7), p(334, 100, 2.6, 8)], [n1, p(300, 18, 3, 4), p(338, 34, 4, 5), p(374, 26, 2.4, 6)],
        [hall, p(318, -188, 9, 2), p(292, -226, 6, 3), s1, s2, p(160, -262, 5, 6), p(120, -286, 5, 8), p(82, -274, 2.4, 9)], [s1, p(240, -292, 4, 5), p(258, -334, 2.6, 6)], [s2, p(190, -226, 3.4, 7), p(162, -206, 2.4, 8)],
        [j3, p(462, -96, 6, 2), n2, p(490, -14, 10, 4), p(522, 26, 5, 6), p(572, 40, 4, 7), p(612, 30, 7, 8), p(654, 50, 2.6, 9)], [n2, p(546, -56, 4, 4), p(582, -92, 3.6, 4), p(588, -142, 4.4, 2), room],
        [room, b1, p(506, -290, 6, 4), p(460, -284, 4, 5), p(420, -310, 6, 6), p(372, -300, 2.6, 7)], [b1, p(602, -286, 5, 3), p(650, -280, 4, 5), p(694, -310, 2.4, 7)],
        [j4, p(716, -150, 5, 2), p(700, -104, 4, 4), p(732, -70, 2.5, 6)], [j2, (404, -178, -108, 5), (432, -206, -94, 8), (482, -212, -88, 10), (520, -182, -86, 7), (534, -126, -86, 6), (562, -98, -88, 3)]]
def maze():
    R = random.Random(11); W, H = 11, 7; N = {}
    for i in range(W):
        for j in range(H): x, y = i * 56, (j - 3) * 54; N[i, j] = (150 + x + y * .22 + R.uniform(-9, 9), -70 - x * .12 + y + R.uniform(-9, 9), -120 - 6 * math.sin(i * .7 + j) - (14 if j > 3 else 0), R.choice([3, 3.6, 4.4, 5.4, 4, 7]))
    for k, r in {(3, 3): 24, (7, 4): 19, (8, 1): 26, (5, 5): 14, (2, 1): 15, (9, 5): 13}.items(): N[k] = N[k][:3] + (r,)
    gone = {(0, 0), (0, 1), (0, 6), (1, 6), (10, 0), (10, 6), (9, 6), (5, 0), (4, 0), (6, 6)}; N = {k: v for k, v in N.items() if k not in gone}; E = [(a, b) for a in N for b in ((a[0] + 1, a[1]), (a[0], a[1] + 1)) if b in N]; R.shuffle(E); up = {k: k for k in N}
    def top(k):
        while up[k] != k: k = up[k]
        return k
    keep = []
    for a, b in E:
        if top(a) != top(b): up[top(a)] = top(b); keep.append((a, b))
        elif R.random() < .42: keep.append((a, b))
    return [[A, N[0, 3]]] + [[N[a], N[b]] for a, b in sorted(keep)]
def deep():
    a, b, c = (300, -96, -128, 7), (430, -210, -236, 9), (610, -80, -352, 8); r1, r2, r3 = (300, -96, -226, 26), (430, -210, -340, 32), (610, -80, -448, 22)
    k1, k2 = (520, -150, -346, 14), (356, -140, -230, 10)
    return [[A, (160, -76, -119, 4), (196, -60, -121, 3), (228, -92, -123, 4.6), (262, -72, -126, 3.4), a], [a, r1], [r1, k2, (396, -170, -233, 8), b], [b, r2], [r2, (478, -186, -344, 20), k1, (570, -108, -350, 11), c], [c, r3], [r3, (664, -96, -452, 11), (706, -140, -456, 8), (748, -130, -460, 3)],
        [r1, (270, -146, -224, 9), (226, -176, -220, 6), (186, -226, -214, 7), (140, -240, -208, 4), (98, -270, -204, 2.6)], [k2, (366, -84, -226, 5), (402, -44, -220, 7), (452, -30, -214, 12), (504, 4, -208, 6), (560, 6, -204, 3)],
        [r2, (396, -262, -334, 13), (340, -290, -330, 9), (282, -286, -326, 12), (232, -312, -320, 5), (186, -306, -318, 2.6)], [k1, (548, -204, -342, 8), (600, -236, -338, 10), (652, -226, -334, 6), (700, -256, -330, 3)], [r3, (580, -36, -446, 9), (536, 6, -444, 6), (548, 52, -442, 3)], [a, (330, -52, -122, 4), (322, -4, -116, 5), (356, 34, -112, 7), (350, 76, -108, 2.6)]]
cave('river', 3, river()); cave('maze', 5, maze()); cave('deep', 7, deep())
