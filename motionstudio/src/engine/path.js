// A line path may have any number of points (2 or more). The ends are on the line, inner points pull the curve.
// 3 points draws exactly the same quadratic curve as before.
export function pathPoint(p, t) {
    const n = p.length;
    if (n === 1) return p[0];
    if (n === 2) return [p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t];
    const segs = n - 2, i = Math.min(segs - 1, Math.max(0, Math.floor(t * segs))), v = t * segs - i, u = 1 - v;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const a = i === 0 ? p[0] : mid(p[i], p[i + 1]), c = p[i + 1], b = i === segs - 1 ? p[n - 1] : mid(p[i + 1], p[i + 2]);
    return [u * u * a[0] + 2 * u * v * c[0] + v * v * b[0], u * u * a[1] + 2 * u * v * c[1] + v * v * b[1]];
}
