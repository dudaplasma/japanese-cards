// Stroke geometry and the handwriting checker. No DOM, so it can be tested in Node.
// Everything is in KanjiVG units: one writing square is 109 x 109.
export const BOX = 109;
const { hypot, abs, min, max, atan2, PI, sqrt } = Math;
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);

/* KanjiVG path -> points */
export function pathPoints(d, per = 14) {
  const t = d.match(/[a-zA-Z]|-?(?:\d+\.\d*|\.\d+|\d+)/g), out = [];
  let i = 0, cmd = '', x = 0, y = 0, cx = 0, cy = 0;
  const num = () => +t[i++];
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0, C = cmd.toUpperCase();
    if (C === 'M' || C === 'L') { x = ox + num(); y = oy + num(); out.push([x, y]); cx = x; cy = y; if (C === 'M') cmd = rel ? 'l' : 'L'; }
    else if (C === 'C' || C === 'S') {
      const x1 = C === 'C' ? ox + num() : 2 * x - cx, y1 = C === 'C' ? oy + num() : 2 * y - cy;
      const x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
      for (let k = 1; k <= per; k++) {
        const u = k / per, v = 1 - u;
        out.push([v ** 3 * x + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x3, v ** 3 * y + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y3]);
      }
      x = x3; y = y3; cx = x2; cy = y2;
    } else throw new Error(`Unsupported path command ${cmd}`);
  }
  return out;
}
export const lengthOf = p => p.reduce((n, q, i) => (i ? n + dist(q, p[i - 1]) : 0), 0);
export function resample(p, n = 28) {
  const step = lengthOf(p) / (n - 1), out = [p[0]];
  let gone = 0, i = 1, prev = p[0];
  while (out.length < n - 1 && i < p.length) {
    const d = dist(prev, p[i]);
    if (gone + d >= step && d > 0) { const u = (step - gone) / d; prev = [prev[0] + u * (p[i][0] - prev[0]), prev[1] + u * (p[i][1] - prev[1])]; out.push(prev); gone = 0; }
    else { gone += d; prev = p[i++]; }
  }
  while (out.length < n) out.push(p.at(-1));
  return out;
}
const centre = p => [p.reduce((n, q) => n + q[0], 0) / p.length, p.reduce((n, q) => n + q[1], 0) / p.length];
const centred = p => { const c = centre(p); return p.map(q => [q[0] - c[0], q[1] - c[1]]); };
const angle = p => atan2(p.at(-1)[1] - p[0][1], p.at(-1)[0] - p[0][0]) * 180 / PI;
const angleGap = (a, b) => { const d = abs(a - b) % 360; return d > 180 ? 360 - d : d; };
export function features(points) {
  const p = resample(points), len = lengthOf(points), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const w = max(...xs) - min(...xs), hh = max(...ys) - min(...ys);
  return { p, c: centred(p), at: centre(p), len, size: hypot(w, hh), w, h: hh, angle: angle(p), straight: dist(p[0], p.at(-1)) / (len || 1) };
}

/* Small kana. KanjiVG draws them only a little smaller and centred, so they are
   shrunk and moved to the lower left, where they sit in horizontal writing. */
const SMALL_SCALE = 0.8, SMALL_AT = [42, 67];
export const FULL_OF = Object.fromEntries([...'ぁあぃいぅうぇえぉおっつゃやゅゆょよゎわァアィイゥウェエォオッツャヤュユョヨヮワ'].flatMap((c, i, a) => (i % 2 ? [] : [[c, a[i + 1]]])));
export const isSmall = c => c in FULL_OF;

// Everything needed to draw and check one character: [{ points, number, features }]
const cache = new Map();
export function glyph(char, data) {
  if (cache.has(char)) return cache.get(char);
  const g = data[char];
  if (!g) return null;
  let strokes = g.s.map(d => pathPoints(d)), numbers = g.n;
  if (isSmall(char)) {
    const all = strokes.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const mx = (min(...xs) + max(...xs)) / 2, my = (min(...ys) + max(...ys)) / 2;
    const f = ([x, y]) => [(x - mx) * SMALL_SCALE + SMALL_AT[0], (y - my) * SMALL_SCALE + SMALL_AT[1]];
    strokes = strokes.map(s => s.map(f)); numbers = numbers.map(f);
  }
  const out = strokes.map((points, i) => ({ points, number: numbers[i], features: features(points) }));
  cache.set(char, out);
  return out;
}
export const bounds = strokes => {
  const a = strokes.flatMap(s => s.points), xs = a.map(p => p[0]), ys = a.map(p => p[1]);
  return { x: min(...xs), y: min(...ys), w: max(...xs) - min(...xs), h: max(...ys) - min(...ys) };
};
export const pathOf = points => points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');

/* ---------- checker ---------- */
export const LEVELS = { relaxed: 1.3, normal: 1, strict: 0.72 };
// Kana that are told apart by one stroke. A stroke that fits the other kana better is wrong at every strictness.
export const RIVALS = {};
for (const group of ['シツ', 'ソン', 'クケタ', 'ヌス', 'ねれわ', 'はほ', 'るろ'])
  for (const a of group) RIVALS[a] = [...group].filter(b => b !== a);
for (const [s, f] of Object.entries(FULL_OF)) { (RIVALS[s] ||= []).push(f); (RIVALS[f] ||= []).push(s); }
RIVALS.ッ.push('シ');

// Mean distance after pairing points up in order, so speeding up or wobbling doesn't matter.
function warp(a, b) {
  const n = a.length, m = b.length, D = Array.from({ length: n }, () => new Float64Array(m)), N = Array.from({ length: n }, () => new Float64Array(m));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const d = dist(a[i], b[j]);
    let bd = 0, bn = 0;
    if (i || j) {
      bd = Infinity;
      for (const [x, y] of [[i - 1, j - 1], [i - 1, j], [i, j - 1]]) if (x >= 0 && y >= 0 && D[x][y] < bd) { bd = D[x][y]; bn = N[x][y]; }
    }
    D[i][j] = bd + d; N[i][j] = bn + 1;
  }
  return D[n - 1][m - 1] / N[n - 1][m - 1];
}
const direct = (a, b) => a.reduce((n, p, i) => n + dist(p, b[i]), 0) / a.length;
const isRing = f => f.straight < 0.12 && f.w / (f.h || 1) > 0.7 && f.w / (f.h || 1) < 1.4 && f.len < 70;

// Returns { ok } or { ok: false, why }. `why` is 'tap' for a touch too short to be a stroke.
export function checkStroke(drawn, char, index, data, level = 'normal') {
  const t = LEVELS[level] || 1, target = glyph(char, data)[index].features;
  if (drawn.length < 2 || lengthOf(drawn) < 3) return { ok: false, why: 'tap' };
  const u = features(drawn), off = dist(u.at, target.at), small = isSmall(char), no = why => ({ ok: false, why });

  if (isRing(target)) { // handakuten: any starting point
    if (dist(u.p[0], u.p.at(-1)) > max(u.size * 0.45 * t, 5)) return no('shape');
    if (u.size < target.size * (1 - 0.5 * t) || u.size > target.size * (1 + 0.8 * t)) return no('length');
    if (min(u.w, u.h) < max(u.w, u.h) * 0.4) return no('shape');
    return off > 15 * t ? no('position') : { ok: true };
  }

  const forward = direct(u.c, target.c), backward = direct([...u.c].reverse(), target.c);
  if (backward < forward * 0.85) return no('direction');

  const line = target.straight > 0.88, turn = angleGap(u.angle, target.angle);
  for (const r of RIVALS[char] || []) {
    const other = glyph(r, data)?.[index]?.features;
    if (!other) continue;
    if (line && other.straight > 0.88 && angleGap(target.angle, other.angle) > 12 && angleGap(u.angle, other.angle) < turn) return no(`looks like ${r}`);
    // Same angle, different place: ヌ's last stroke crosses the first, ス's hangs off it.
    if (line && other.straight > 0.88 && angleGap(target.angle, other.angle) <= 12 && dist(target.at, other.at) > 14 && dist(u.at, other.at) < off) return no(`looks like ${r}`);
    const ratio = target.len / other.len;
    if (FULL_OF[char] === r && u.size > sqrt(target.size * other.size)) return no('too big');
    if (FULL_OF[r] === char && u.size < sqrt(target.size * other.size)) return no('too small');
    if (!(FULL_OF[char] === r || FULL_OF[r] === char) && ratio > 0.5 && ratio < 2 && direct(target.c, other.c) > 9 && warp(u.c, other.c) < warp(u.c, target.c) * 0.8) return no(`looks like ${r}`);
  }

  if (u.len < target.len * (1 - 0.42 * t) - 2 || u.len > target.len * (1 + 0.45 * t) + 5 * t) return no('length');
  if (line && turn > (target.len < 25 ? 34 : 24) * t) return no('angle');
  if (off > (small ? 14 : 20) * t) return no('position');
  if (dist(u.p[0], target.p[0]) > (small ? 20 : 28) * t) return no('start');
  if (warp(u.c, target.c) > (3 + 0.066 * target.size) * t) return no('shape');
  if (line && u.straight < 0.8 - 0.12 * (t - 1)) return no('shape');
  return { ok: true };
}
