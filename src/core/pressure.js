// How strongly the water arrives, and how fast it runs, in any network of pipes, loops included.
// Hazen-Williams for the loss in each pipe, solved for the whole network at once with the global
// gradient method, the one the free engineering program EPANET uses. tests/city.test.mjs holds the
// result against EPANET's own numbers.
// Pure functions: no page, no network, no clock.

/** Litres one home uses in a day: four people, 135 litres each. */
export const LITRES_A_DAY = 540;
/** The city gives water for two hours in the morning, so a day's water has to pass in that time. */
export const HOURS_OF_WATER = 2;
/** Metres of water that must be left at the tap in the street. */
export const LEAST_PRESSURE = 7;
/** Metres a second. Faster water shakes loose the rust and mud lying in a pipe. */
export const FASTEST = 2;
/** What a pipe of the usual class takes, in metres of water. */
export const NEW_PIPE_TAKES = 60;
/** From this age on, a pipe is trusted only with a little more than it carries every night. */
export const OLD = 30;
export const OLD_PIPE_MARGIN = 1.1;
export const THIS_YEAR = 2026;

/** Cubic metres a second that so many homes draw while the water is on. */
export const drawnBy = (homes) => (homes * LITRES_A_DAY) / 1000 / (HOURS_OF_WATER * 3600);

/** How smooth a pipe is inside (the C of Hazen-Williams): 140 when new, less with every year. */
export const smoothness = (year) => Math.max(80, 140 - 1.2 * (THIS_YEAR - year));

const POWER = 1.852;

/** Metres of pressure lost for a flow of 1 m³/s; the loss grows with flow to the power 1.852. */
export const resistance = ({ metres, mm, year }) => (10.667 * metres) / (smoothness(year) ** POWER * (mm / 1000) ** 4.871);

export const speedIn = ({ mm }, flow) => Math.abs(flow) / (Math.PI * (mm / 2000) ** 2);

/** Solve A x = f for a symmetric, positive A (n by n, row by row). Changes both. */
function cholesky(A, f, n) {
  for (let j = 0; j < n; j += 1) {
    let d = A[j * n + j];
    for (let k = 0; k < j; k += 1) {
      d -= A[j * n + k] ** 2;
    }
    const root = Math.sqrt(d);
    A[j * n + j] = root;
    for (let i = j + 1; i < n; i += 1) {
      let sum = A[i * n + j];
      if (sum === 0 && j === 0) {
        continue;
      }
      for (let k = 0; k < j; k += 1) {
        sum -= A[i * n + k] * A[j * n + k];
      }
      A[i * n + j] = sum / root;
    }
  }
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < i; k += 1) {
      f[i] -= A[i * n + k] * f[k];
    }
    f[i] /= A[i * n + i];
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let k = i + 1; k < n; k += 1) {
      f[i] -= A[k * n + i] * f[k];
    }
    f[i] /= A[i * n + i];
  }
  return f;
}

/**
 * The height the water would rise to at every place, and the flow in every pipe.
 * `tanks` are {id, level}, `places` {id, draws} in m³/s, `pipes` {id, a, b, metres, mm, year}.
 * Every place must be joined to a tank. A flow above 0 runs from a to b.
 * Returns {head: Map, flow: Map}.
 */
export function flowsIn(tanks, places, pipes) {
  const n = places.length;
  const index = new Map(places.map((p, i) => [p.id, i]));
  const level = new Map(tanks.map((t) => [t.id, t.level]));
  const runs = pipes.map((p) => ({
    id: p.id, a: index.get(p.a) ?? -1, b: index.get(p.b) ?? -1, high: level.get(p.a) ?? 0, low: level.get(p.b) ?? 0,
    r: resistance(p), q: 0.3 * Math.PI * (p.mm / 2000) ** 2,
  }));
  let x = new Float64Array(n);
  for (let turn = 0; turn < 80; turn += 1) {
    const A = new Float64Array(n * n);
    const f = Float64Array.from(places, (p) => -p.draws);
    for (const run of runs) {
      const size = Math.max(Math.abs(run.q), 1e-7);
      run.p = 1 / (POWER * run.r * size ** (POWER - 1));
      run.keep = run.q * (1 - 1 / POWER);
      const { a, b, p } = run;
      if (a >= 0) {
        A[a * n + a] += p;
        f[a] -= run.keep;
        if (b < 0) {
          f[a] += p * run.low;
        }
      }
      if (b >= 0) {
        A[b * n + b] += p;
        f[b] += run.keep;
        if (a < 0) {
          f[b] += p * run.high;
        }
      }
      if (a >= 0 && b >= 0) {
        A[a * n + b] -= p;
        A[b * n + a] -= p;
      }
    }
    x = cholesky(A, f, n);
    let moved = 0;
    let all = 0;
    for (const run of runs) {
      const next = run.keep + run.p * ((run.a >= 0 ? x[run.a] : run.high) - (run.b >= 0 ? x[run.b] : run.low));
      moved += Math.abs(next - run.q);
      all += Math.abs(next);
      run.q = next;
    }
    if (moved <= 1e-7 * all + 1e-12) {
      break;
    }
  }
  return { head: new Map([...level, ...places.map((p, i) => [p.id, x[i]])]), flow: new Map(runs.map((r) => [r.id, r.q])) };
}
