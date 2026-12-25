"""Nobody gives us the pipe map. Can we guess it from one question: "what time does your water come each day?"
Water reaches homes nearer the source first. Invented town, harder than pipe_not_circle.py: pipes do not always join the nearest building."""
import sys, numpy as np
N = int(sys.argv[1]) if len(sys.argv) > 1 else 300

def town(rng, n=150):
    xy = [np.array([500., 500.])]; up = [-1]
    while len(xy) < n:
        p = rng.uniform(0, 1000, 2); d = np.hypot(*(np.array(xy) - p).T); o = np.argsort(d)
        if d[o[0]] > 25: xy.append(p); up.append(int(o[min(len(o) - 1, rng.choice(3, p=[.7, .2, .1]))]))
    return np.array(xy), np.array(up)

def below(up):
    n = len(up); m = np.zeros((n, n), bool)
    for i in range(n):
        j = i; k = 0
        while j >= 0 and k < n: m[j, i] = True; j = up[j]; k += 1
    return m

def guess(xy, t, D):                                     # feeder = close building whose water comes a little earlier
    n = len(t); up = np.full(n, -1); order = np.argsort(t)
    for r, i in enumerate(order[1:], 1):
        e = order[:r]; up[i] = e[np.argmin(D[i, e] + 6 * np.abs((t[i] - t[e]) - D[i, e] / 30))]
    return up

def trace(m, ans):
    s = [((ans == 1) & m[i]).sum() - ((ans == 0) & m[i]).sum() - ((ans == 1) & ~m[i]).sum() for i in range(len(m))]
    return int(np.argmax(s))

def run(rng, noise, days, know):
    xy, up = town(rng); n = len(up); D = np.hypot(*(xy[:, None] - xy[None]).transpose(2, 0, 1)); T = np.zeros(n)
    for i in range(1, n): T[i] = T[up[i]] + D[i, up[i]] / 30 * rng.uniform(.6, 1.6)      # about 30 m a minute
    t = T + rng.normal(0, noise, (days, n)).mean(0); real = below(up); mine = below(guess(xy, t, D))
    ok = [i for i in range(1, n) if 5 <= real[i].sum() <= 60]
    if not ok: return None
    leak = int(rng.choice(ok)); bad = real[leak]; c = np.where(bad & (rng.random(n) < .3))[0]
    trio = next(([j for j in c if D[a, j] <= 250][:3] for a in c if (D[a, c] <= 250).sum() >= 3), None)
    if trio is None: return None
    ring = (D[trio] <= 250).any(0); ans = np.full(n, -1); a = rng.random(n) < know
    seen = np.where(rng.random(n) < .1, ~bad, bad); ans[a] = seen[a]; ans[trio] = 1
    f = lambda w: (100 * (w & bad).sum() / bad.sum(), 100 * (w & ~bad).sum() / max(1, w.sum()))
    r = [*f(ring)]
    for m in (real, mine): g = trace(m, ans); r += [*f(m[g]), 100 * (D[g, leak] <= 100)]
    return r

print("people's clock error, days, buildings answering | circle: warned/wrong | true pipe map: warned/wrong/leak within 100 m | guessed map: warned/wrong/leak within 100 m")
P = [(3, 7, .6), (10, 7, .6), (10, 30, .6), (10, 30, .3)]
for noise, days, know in ([P[int(sys.argv[2])]] if len(sys.argv) > 2 else P):
    rng = np.random.default_rng(5); R = np.array([r for r in (run(rng, noise, days, know) for _ in range(N)) if r]); m = R.mean(0)
    print(f"{noise} min, {days} days, {int(know*100)}% | {m[0]:.0f}/{m[1]:.0f} | {m[2]:.0f}/{m[3]:.0f}/{m[4]:.0f} | {m[5]:.0f}/{m[6]:.0f}/{m[7]:.0f}  ({len(R)} cases)", flush=True)
