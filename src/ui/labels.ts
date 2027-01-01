/** Where to write names on a pitch so that they stay clear of the markers and of each other. */
export interface Spot { x: number; y: number; text: string }
interface Box { l: number; t: number; r: number; b: number }
const over = (a: Box, b: Box): number => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

/** The middle of each name, worked through in the order given. `r` is the size of a marker, `size` of the writing, and `also` is anything else to keep off. */
export function placeLabels(men: Spot[], r: number, size: number, also: Array<{ x: number; y: number }> = []): Array<{ x: number; y: number }> {
  const round = (x: number, y: number): Box => ({ l: x - r, t: y - r, r: x + r, b: y + r }), marks = [...men, ...also].map((m) => round(m.x, m.y)), put: Box[] = [];
  return men.map((m) => {
    const w = m.text.length * size * 0.56, h = size * 1.1, up = r + size * 0.85, out = r + size * 0.35 + w / 2;
    // below is the usual place, and the rest are in order of how well they read
    const tries: Array<[number, number]> = [[0, up], [0, -up], [out, 0], [-out, 0], [w * 0.4, up], [-w * 0.4, up], [w * 0.4, -up], [-w * 0.4, -up]];
    let best = { x: m.x, y: m.y + up }, least = Infinity, box: Box | null = null;
    tries.forEach(([dx, dy], i) => {
      const x = m.x + dx, y = m.y + dy, b = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 };
      const off = Math.max(0, -b.l) + Math.max(0, b.r - 105) + Math.max(0, -b.t) + Math.max(0, b.b - 68);
      const cost = marks.reduce((a, q) => a + over(b, q), 0) * 3 + put.reduce((a, q) => a + over(b, q), 0) * 2 + off * 20 + i * 0.05 * w * h * 0.2;
      if (cost < least) { least = cost; best = { x, y }; box = b; }
    });
    put.push(box!);
    return best;
  });
}
