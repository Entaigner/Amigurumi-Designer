/**
 * Profile of a surface of revolution: radius as a function of arc length along the surface.
 * @module core/profile
 */

/** Minimum number of samples along a profile. */
const MIN_SAMPLES = 400;
/** Target distance between samples along the axis (stitch units). */
const SAMPLE_SPACING = 0.01;
/** Upper bound of the finite-difference step for normals (stitch units). */
const NORMAL_STEP_MAX = 0.2;
/** Finite-difference step for normals as a fraction of the profile length. */
const NORMAL_STEP_FRACTION = 1 / 50;

/**
 * @typedef {object} Profile
 * @property {{t: number, r: number, s: number}[]} pts samples; `s` is the arc length so far
 * @property {number} length total arc length
 * @property {(s: number) => {t: number, r: number}} at position at arc length `s`
 * @property {(s: number) => {nt: number, nr: number}} normalAt outward normal in (t, r)
 * @property {(t: number, r: number) => number} nearestS arc length of the sample closest to (t, r)
 */

/**
 * Sample `radiusAt` from `t0` to `t1`. The ends are closed (radius 0).
 * @param {number} t0
 * @param {number} t1
 * @param {(t: number) => number} radiusAt
 * @returns {Profile}
 */
export function sampleProfile(t0, t1, radiusAt) {
  const span = t1 - t0;
  const n = Math.max(MIN_SAMPLES, Math.ceil(span / SAMPLE_SPACING));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (span * i) / n;
    pts.push({ t, r: i === 0 || i === n ? 0 : Math.max(0, radiusAt(t)), s: 0 });
  }
  for (let i = 1; i <= n; i++) {
    pts[i].s = pts[i - 1].s + Math.hypot(pts[i].t - pts[i - 1].t, pts[i].r - pts[i - 1].r);
  }
  return profileFromPoints(pts);
}

/**
 * The profile of samples made by {@link sampleProfile}; rebuilds a profile that was sent without
 * its functions.
 * @param {{t: number, r: number, s: number}[]} pts at least two samples
 * @returns {Profile}
 */
export function profileFromPoints(pts) {
  const n = pts.length - 1;
  const length = pts[n].s;

  function at(s) {
    if (s <= 0) return { t: pts[0].t, r: pts[0].r };
    if (s >= length) return { t: pts[n].t, r: pts[n].r };
    let lo = 0;
    let hi = n;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (pts[m].s < s) lo = m;
      else hi = m;
    }
    const a = pts[lo];
    const b = pts[hi];
    const f = (s - a.s) / (b.s - a.s || 1);
    return { t: a.t + (b.t - a.t) * f, r: a.r + (b.r - a.r) * f };
  }

  function normalAt(s) {
    const e = Math.min(NORMAL_STEP_MAX, length * NORMAL_STEP_FRACTION);
    const a = at(Math.max(0, s - e));
    const b = at(Math.min(length, s + e));
    const dt = b.t - a.t;
    const dr = b.r - a.r;
    const l = Math.hypot(dt, dr) || 1;
    return { nt: -dr / l, nr: dt / l };
  }

  function nearestS(t, r) {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i <= n; i++) {
      const d = (pts[i].t - t) ** 2 + (pts[i].r - r) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return pts[best].s;
  }

  return { pts, length, at, normalAt, nearestS };
}
