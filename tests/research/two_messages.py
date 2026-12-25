"""Two messages: a mild "be careful" to the circle AND the likely pipe, a strong "do not drink" to the likely pipe and to homes that said dirty.
Pipe map is only guessed from water arrival times. Same invented town as guess_pipes.py."""
import sys, numpy as np
src = open("guess_pipes.py", encoding="utf-8").read().split('def run(')[0]
args = sys.argv; exec(src)
noise, days, know = [(3, 7, .6), (10, 7, .6), (10, 30, .3)][int(args[1])]; rng = np.random.default_rng(21); R = []
for _ in range(250):
    xy, up = town(rng); n = len(up); D = np.hypot(*(xy[:, None] - xy[None]).transpose(2, 0, 1)); T = np.zeros(n)
    for i in range(1, n): T[i] = T[up[i]] + D[i, up[i]] / 30 * rng.uniform(.6, 1.6)
    t = T + rng.normal(0, noise, (days, n)).mean(0); real = below(up); mine = below(guess(xy, t, D))
    ok = [i for i in range(1, n) if 5 <= real[i].sum() <= 60]
    if not ok: continue
    leak = int(rng.choice(ok)); bad = real[leak]; c = np.where(bad & (rng.random(n) < .3))[0]
    trio = next(([j for j in c if D[a, j] <= 250][:3] for a in c if (D[a, c] <= 250).sum() >= 3), None)
    if trio is None: continue
    ring = (D[trio] <= 250).any(0); ans = np.full(n, -1); a = rng.random(n) < know
    seen = np.where(rng.random(n) < .1, ~bad, bad); ans[a] = seen[a]; ans[trio] = 1
    pipe = mine[trace(mine, ans)]; strong = pipe | (ans == 1); anyone = ring | strong
    R.append([100 * (ring & bad).sum() / bad.sum(), 100 * (anyone & bad).sum() / bad.sum(), 100 * (strong & bad).sum() / bad.sum(),
              100 * (ring & ~bad).sum() / ring.sum(), 100 * (strong & ~bad).sum() / strong.sum()])
m = np.mean(R, 0)
print(f"clock error {noise} min, {days} days, {int(know*100)}% answer | affected homes reached: circle {m[0]:.0f}%, ours any message {m[1]:.0f}%, ours strong message {m[2]:.0f}% | sent but fine: circle {m[3]:.0f}%, ours strong {m[4]:.0f}% ({len(R)} cases)")
