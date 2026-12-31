// Imitates handwriting: moves, tilts, resizes and wobbles the clean strokes. k = how messy (1 = normal quick writing).
import { STROKES } from '../data/strokes.js';
import { glyph, resample } from '../js/strokes.js';
export const random = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
export function write(char, k = 0, rng = random(1)) {
  const G = () => { let s = 0; for (let i = 0; i < 6; i++) s += rng(); return (s - 3) / 0.707; };
  const all = [G() * 4 * k, G() * 4 * k], size = 1 + G() * 0.05 * k, tilt = G() * 3 * k * Math.PI / 180;
  return glyph(char, STROKES).map(({ points, features: { at: c, len } }) => {
    const move = [G() * 2.2 * k + all[0], G() * 2.2 * k + all[1]], z = size * (1 + G() * 0.06 * k), q = tilt + G() * 3.5 * k * Math.PI / 180;
    const a = [G(), G(), G(), G()].map(x => x * k), ph = [rng() * 6, rng() * 6], w = Math.min(1, len / 40);
    return resample(points, 30).map(([x, y], i) => {
      const dx = x - c[0], dy = y - c[1], u = i / 29 * Math.PI * 2;
      return [c[0] + z * (dx * Math.cos(q) - dy * Math.sin(q)) + move[0] + w * (a[0] * Math.sin(u + ph[0]) + a[1] * Math.sin(2 * u + ph[1])),
        c[1] + z * (dx * Math.sin(q) + dy * Math.cos(q)) + move[1] + w * (a[2] * Math.sin(u + ph[1]) + a[3] * Math.sin(2 * u + ph[0]))];
    });
  });
}
export const reverse = s => [...s].reverse();
export const shift = (strokes, dx, dy) => strokes.map(s => s.map(([x, y]) => [x + dx, y + dy]));
