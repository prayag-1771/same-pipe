"""Dirty tap water: warn a 250 m circle around three complaints (what the winner Teesri Shikayat does), or warn along the pipe?
Invented town: buildings hang off a branching pipe. Sewage enters at one point; buildings after that point get dirty water."""
import sys, numpy as np
N = int(sys.argv[1]) if len(sys.argv) > 1 else 1500

def town(rng, n=150):
    xy = [np.array([500., 500.])]; up = [-1]
    while len(xy) < n:                                   # each new building joins the pipe at the nearest building
        p = rng.uniform(0, 1000, 2); d = np.hypot(*(np.array(xy) - p).T); j = int(d.argmin())
        if d[j] > 25: xy.append(p); up.append(j)
    return np.array(xy), np.array(up)

def path(up, i):
    r = [i]
    while up[r[-1]] >= 0: r.append(int(up[r[-1]]))
    return r

def run(rng, tell, know):
    xy, up = town(rng); n = len(up); paths = [path(up, i) for i in range(n)]
    down = np.zeros((n, n), bool)
    for i, p in enumerate(paths): down[p, i] = True      # down[a, i]: water for i passes a
    ok = [i for i in range(1, n) if 5 <= down[i].sum() <= 60]
    if not ok: return None
    leak = int(rng.choice(ok)); bad = down[leak]
    say = bad & (rng.random(n) < tell); c = np.where(say)[0]
    if len(c) < 3: return None
    D = np.hypot(*(xy[:, None] - xy[None]).transpose(2, 0, 1)); trio = None
    for a in range(len(c)):
        near = [j for j in c if D[c[a], j] <= 250]
        if len(near) >= 3: trio = near[:3]; break
    if trio is None: return None
    ring = (D[trio] <= 250).any(0)
    # ask: each building says clean / dirty when its neighbour building asks; only some answer
    ans = np.full(n, -1); a = rng.random(n) < know; seen = np.where(rng.random(n) < .1, ~bad, bad); ans[a] = seen[a]; ans[trio] = 1
    score = np.array([((ans == 1) & down[i]).sum() - ((ans == 0) & down[i]).sum() - ((ans == 1) & ~down[i]).sum() for i in range(n)])
    g = int(score.argmax()); pipe = down[g]
    f = lambda w: (100 * (w & bad).sum() / bad.sum(), 100 * (w & ~bad).sum() / max(1, w.sum()))
    return (*f(ring), *f(pipe), 100 * (g == leak), 100 * (D[g, leak] <= 100))

print("buildings that answer | circle: affected warned / wrongly warned | pipe: affected warned / wrongly warned | exact leak spot | leak within 100 m")
for know in (.3, .6, .9):
    rng = np.random.default_rng(2); R = np.array([r for r in (run(rng, .3, know) for _ in range(N // 3)) if r])
    m = R.mean(0); print(f"{int(know*100)}% | {m[0]:.0f}% / {m[1]:.0f}% | {m[2]:.0f}% / {m[3]:.0f}% | {m[4]:.0f}% | {m[5]:.0f}%   ({len(R)} cases)", flush=True)
