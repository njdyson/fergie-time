/** The players themselves: one set of parts shared by everybody, and a shirt and a head of his own for each. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { apart, type Kit } from '../pitchview.ts';
import { J, type Body } from './body.ts';

/** What he looks like off the pitch. */
export interface Likeness { id: string; num: number; name: string; /** address of his portrait */ face: string | null; /** metres */ tall: number; foot: -1 | 1 }

const N = 22, AXES = { x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3() }, M = new T.Matrix4(), HIDE = new T.Matrix4().makeScale(0, 0, 0);

// ── Parts. Each is a bone long in y, with x towards the front of it ─────────

type Ring = [y: number, half: number, deep?: number, forward?: number];
/** Skin stretched over a list of rings. */
function limb(rings: Ring[], sides = 12): T.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = sides + 1, y0 = rings[0]![0], y1 = rings[rings.length - 1]![0];
  rings.forEach(([y, half, deep = half, forward = 0], j) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * deep + forward, y, s * half); uv.push(0.75 - a / (Math.PI * 2), (y - y0) / (y1 - y0)); if (i && j) { const o = j * n + i; idx.push(o, o - n, o - n - 1, o, o - n - 1, o - 1); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the two edges of the seam are one edge
  const q = g.attributes.normal!; for (let j = 0; j < rings.length; j++) { const a = j * n, b = a + sides, x = q.getX(a) + q.getX(b), y = q.getY(a) + q.getY(b), z = q.getZ(a) + q.getZ(b), d = Math.hypot(x, y, z) || 1; for (const o of [a, b]) q.setXYZ(o, x / d, y / d, z / d); }
  return g;
}
const PARTS = {
  thigh: () => limb([[-0.05, 0.02], [-0.03, 0.062], [0.03, 0.084], [0.14, 0.086, 0.09], [0.28, 0.07, 0.074], [0.39, 0.056, 0.06], [0.45, 0.053, 0.058, 0.004], [0.49, 0.036, 0.04], [0.505, 0.008]]),
  shin: () => limb([[-0.04, 0.012], [-0.02, 0.04], [0.03, 0.052, 0.054], [0.12, 0.06, 0.066, -0.014], [0.2, 0.055, 0.06, -0.012], [0.32, 0.04, 0.043], [0.41, 0.037, 0.04], [0.45, 0.03], [0.46, 0.006]]),
  sock: () => limb([[0.035, 0.05, 0.053], [0.045, 0.059, 0.062], [0.12, 0.065, 0.071, -0.014], [0.2, 0.06, 0.065, -0.012], [0.32, 0.045, 0.048], [0.42, 0.041, 0.045], [0.45, 0.02]]),
  shorts: () => limb([[-0.09, 0.03], [-0.07, 0.06, 0.075], [0, 0.09, 0.1], [0.12, 0.106, 0.114], [0.25, 0.115, 0.118], [0.255, 0.1, 0.1], [0.2, 0.075]]),
  seat: () => limb([[-0.13, 0.03], [-0.12, 0.12, 0.088], [-0.06, 0.165, 0.112], [0, 0.16, 0.106], [0.06, 0.13, 0.085], [0.07, 0.02]], 16),
  sleeve: () => limb([[-0.07, 0.0005], [-0.062, 0.03], [-0.035, 0.058], [0.01, 0.07], [0.08, 0.069], [0.175, 0.074], [0.18, 0.064], [0.14, 0.045]]),
  upper: () => limb([[0.1, 0.045], [0.2, 0.046], [0.27, 0.04], [0.31, 0.03], [0.32, 0.006]], 10),
  fore: () => limb([[-0.03, 0.006], [-0.02, 0.03], [0.02, 0.041], [0.08, 0.042], [0.2, 0.03], [0.27, 0.026], [0.28, 0.01]], 10),
  hand: () => limb([[-0.01, 0.01], [0.01, 0.03, 0.022], [0.06, 0.044, 0.024], [0.1, 0.041, 0.021], [0.14, 0.028, 0.015], [0.15, 0.0005]], 8),
  boot: () => mergeGeometries([limb([[-0.075, 0.008, 0.01], [-0.062, 0.034, 0.045, 0.012], [0, 0.04, 0.06, 0.014], [0.08, 0.045, 0.042, -0.006], [0.15, 0.045, 0.03, -0.016], [0.2, 0.03, 0.02, -0.022], [0.212, 0.006, 0.006, -0.024]], 10)])!,
  neck: () => limb([[-0.06, 0.085], [0, 0.068], [0.04, 0.06], [0.13, 0.056]], 12),
  ears: () => mergeGeometries([-1, 1].map((s) => { const g = new T.SphereGeometry(1, 8, 6); g.scale(0.022, 0.033, 0.01); g.rotateY(s * 0.35); g.translate(-0.008, -0.002, s * 0.084); return g; }))!,
  short: () => hair(1.06), big: () => hair(1.27),
};
type Part = keyof typeof PARTS;

/** How a skull is shaped, for a point on a ball. */
function skull(x: number, y: number, z: number): [number, number, number] {
  const jaw = y < 0 ? 1 - 0.34 * y * y * (1 + 0.25 * Math.abs(z)) : 1, back = x < 0 ? 1.1 : 1, chin = y < -0.3 && x > 0 ? 0.012 * (-0.3 - y) : 0;
  let fx = x * 0.094 * back * (x > 0 && y < 0 ? 1 - 0.1 * y * y : jaw) + chin;
  // a nose, and somewhere for the eyes to sit
  if (x > 0) { fx += 0.027 * Math.exp(-((z / 0.15) ** 2) - ((y + 0.17) / 0.15) ** 2) + 0.008 * Math.exp(-((z / 0.11) ** 2) - ((y - 0.02) / 0.16) ** 2); fx -= 0.007 * (Math.exp(-(((Math.abs(z) - 0.34) / 0.17) ** 2) - ((y - 0.07) / 0.1) ** 2)); }
  return [fx, y * 0.123, z * 0.083 * jaw];
}
function hair(big: number): T.BufferGeometry {
  const g = new T.SphereGeometry(1, 24, 18), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), line = x > 0 ? 0.68 - 0.76 * Math.abs(z) ** 2 * (1 - x * 0.4) : -0.05 + 0.45 * x - 0.1, over = Math.min(1, Math.max(0, (y - line) / 0.16)), lump = (Math.sin(x * 19 + z * 7) * Math.sin(y * 17 + x * 5) + Math.sin(z * 23 + y * 9)) * 0.016 * (big > 1.2 ? 2 : 1), k = 0.95 + (big - 0.95 + lump) * over, [a, b, c] = skull(x, y, z);
    p.setXYZ(i, a * k - (big - 1) * 0.02, b * k + (big - 1) * 0.02, c * k);
  }
  g.computeVertexNormals(); return g;
}
/** Two halves: his face looks at the left half of the picture, the back of his head at the right. */
function head(): T.BufferGeometry {
  const halves = [0, 1].map((h) => {
    const g = new T.SphereGeometry(1, 24, 26, h ? -Math.PI / 2 : Math.PI / 2, Math.PI), p = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) { const [a, b, c] = skull(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, a, b, c); uv.setXY(i, h * 0.5 + 0.25 + (-c / 0.29) * 0.5, 0.5 + b / 0.348 + 0.056); }
    return g;
  });
  const g = mergeGeometries(halves)!; g.deleteAttribute('normal');
  // one smooth skin across the join
  const p = g.attributes.position!, nor = new Float32Array(p.count * 3), e = 0.02;
  for (let i = 0; i < p.count; i++) {
    const src = halves[i < halves[0]!.attributes.position!.count ? 0 : 1]!, k = i < halves[0]!.attributes.position!.count ? i : i - halves[0]!.attributes.position!.count, n = src.attributes.normal!, d = new T.Vector3(n.getX(k), n.getY(k), n.getZ(k)).normalize();
    const u = new T.Vector3(0, 1, 0).cross(d); if (u.lengthSq() < 1e-6) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u), at = (q: T.Vector3): T.Vector3 => { q.normalize(); return new T.Vector3(...skull(q.x, q.y, q.z)); };
    const a = at(d.clone().addScaledVector(u, e)).sub(at(d.clone().addScaledVector(u, -e))), b = at(d.clone().addScaledVector(v, e)).sub(at(d.clone().addScaledVector(v, -e))), m = a.cross(b).normalize();
    nor.set([m.x, m.y, m.z], i * 3);
  }
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return g;
}
const shirt = (): T.BufferGeometry => limb([[-0.05, 0.15, 0.1], [-0.075, 0.19, 0.137], [-0.04, 0.188, 0.134], [0.03, 0.172, 0.122], [0.12, 0.155, 0.106], [0.22, 0.168, 0.112, 0.004], [0.32, 0.186, 0.122, 0.008], [0.4, 0.198, 0.12, 0.004], [0.455, 0.2, 0.104, -0.004], [0.5, 0.165, 0.086, -0.008], [0.53, 0.105, 0.072, -0.004], [0.555, 0.068, 0.064], [0.545, 0.05, 0.05]], 28);

// ── Paint ───────────────────────────────────────────────────────────────────

const sheet = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D, T.CanvasTexture] => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return [c, c.getContext('2d', { willReadFrequently: false })!, t]; };
function paintShirt(g: CanvasRenderingContext2D, k: Kit, num: number, name: string): void {
  const W = 1024, H = 512;
  g.fillStyle = k.body; g.fillRect(0, 0, W, H);
  // folds, a trim down each side, and a collar
  for (let i = 0; i < 16; i++) { const x = (i * 397) % W, y = 210 + ((i * 131) % 260), q = g.createLinearGradient(x, y, x + 50, y + 40); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,0.09)'); q.addColorStop(1, 'rgba(255,255,255,0.04)'); g.fillStyle = q; g.fillRect(x, y, 50, 120); }
  g.fillStyle = k.trim; for (const x of [0, W / 2, W]) g.fillRect(x - 13, 120, 26, H); g.fillRect(0, 0, W, 34);
  g.fillStyle = k.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 200px "Archivo Variable", sans-serif'; g.fillText(String(num), W * 0.25, 290);
  g.font = '750 54px "Archivo Variable", sans-serif'; const last = name.replace(/^\S+\.\s*/, '').toUpperCase(), w = g.measureText(last).width, fit = Math.min(1, 290 / w); g.save(); g.translate(W * 0.25, 152); g.scale(fit, 1); g.fillText(last, 0, 0); g.restore();
  g.font = '800 74px "Archivo Variable", sans-serif'; g.fillText(String(num), W * 0.75 - 62, 220);
  g.beginPath(); g.moveTo(W * 0.75 + 44, 176); g.lineTo(W * 0.75 + 92, 176); g.lineTo(W * 0.75 + 92, 212); g.quadraticCurveTo(W * 0.75 + 88, 236, W * 0.75 + 68, 246); g.quadraticCurveTo(W * 0.75 + 48, 236, W * 0.75 + 44, 212); g.closePath(); g.fill(); g.fillStyle = k.trim; g.fillRect(W * 0.75 + 56, 184, 24, 30);
}
type RGB = [number, number, number];
const css = (c: RGB, k = 1): string => `rgb(${c.map((v) => Math.round(Math.min(255, v * k))).join()})`;
export interface Look { skin: RGB; hair: RGB; cut: 'none' | 'short' | 'big' }
const PLAIN: Look[] = [{ skin: [214, 164, 130], hair: [70, 48, 32], cut: 'short' }, { skin: [120, 78, 54], hair: [22, 18, 17], cut: 'short' }, { skin: [190, 138, 104], hair: [30, 24, 22], cut: 'short' }, { skin: [226, 180, 150], hair: [150, 104, 60], cut: 'short' }];
/** Read his colouring off his portrait. They are all drawn square on, the same size and in the same place, which is what makes this work. */
export function study(px: Uint8ClampedArray, w: number): Look {
  const at = (x: number, y: number, r = 5): RGB => { const s = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const o = ((y + j) * w + x + i) * 4; for (let c = 0; c < 3; c++) s[c] = s[c]! + px[o + c]!; n++; } return s.map((v) => v / n) as RGB; };
  const mean = (cs: RGB[]): RGB => [0, 1, 2].map((c) => cs.reduce((a, x) => a + x[c]!, 0) / cs.length) as RGB, gap = (a: RGB, b: RGB): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), blue = (c: RGB): boolean => c[2] > c[0] + 18 && c[2] > c[1] + 10;
  const skin = mean([at(72, 128), at(128, 128), at(100, 66), at(86, 70)]), top = mean([at(100, 27), at(84, 31), at(116, 31)]), lum = (c: RGB): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const bald = blue(top) || (gap(top, skin) < 42 && lum(top) > lum(skin) * 0.72), wide = [at(38, 62, 3), at(162, 62, 3)].filter((c) => !blue(c) && lum(c) < 90).length === 2 && !blue(at(100, 9, 3));
  return { skin, hair: bald ? [skin[0] * 0.8, skin[1] * 0.78, skin[2] * 0.78] : top, cut: bald ? 'none' : wide ? 'big' : 'short' };
}
function paintHead(g: CanvasRenderingContext2D, l: Look, img: HTMLImageElement | null): void {
  const S = 256; // each half is a 200 by 240 portrait
  const back = g.createLinearGradient(0, 0, 0, S); back.addColorStop(0, css(l.hair)); back.addColorStop(0.56, css(l.hair)); back.addColorStop(0.7, css(l.skin, 0.86)); back.addColorStop(1, css(l.skin, 0.8));
  g.fillStyle = back; g.fillRect(S, 0, S, S);
  const side = g.createLinearGradient(0, 0, 0, S); side.addColorStop(0, css(l.hair)); side.addColorStop(0.3, css(l.hair)); side.addColorStop(0.42, css(l.skin, 0.9)); side.addColorStop(1, css(l.skin, 0.85));
  g.fillStyle = side; g.fillRect(0, 0, S, S);
  if (img) {
    // only his face: the edges would bring the backdrop with them
    const c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d')!; q.drawImage(img, 0, 0, S, S); q.globalCompositeOperation = 'destination-in'; q.translate(S / 2, S * 0.49); q.scale(0.29 * S, 0.37 * S); const m = q.createRadialGradient(0, 0, 0, 0, 0, 1); m.addColorStop(0.8, '#000'); m.addColorStop(1, 'transparent'); q.fillStyle = m; q.fillRect(-2, -2, 4, 4); g.drawImage(c, 0, 0);
  } else { g.fillStyle = css(l.hair, 0.8); for (const x of [-1, 1]) { g.fillRect(S / 2 + x * 29 - 13, 88, 26, 5); g.beginPath(); g.ellipse(S / 2 + x * 28, 102, 7, 4, 0, 0, 7); g.fill(); } g.fillStyle = css(l.skin, 0.62); g.fillRect(S / 2 - 15, 160, 30, 4); }
}

const GLOVES = ['#f6ff4d', '#ff7a2f', '#39e6ff'], KEEPERS: Kit[] = [{ body: '#d6ff3a', trim: '#0b1026', ink: '#0b1026' }, { body: '#ff8a1f', trim: '#0b1026', ink: '#0b1026' }, { body: '#b06bff', trim: '#0b1026', ink: '#ffffff' }, { body: '#35d6ff', trim: '#0b1026', ink: '#0b1026' }, { body: '#1a1d2b', trim: '#d6ff3a', ink: '#d6ff3a' }];
const BOOTS = ['#f7f9ff', '#ff4f8b', '#d9ff3f', '#15182a', '#ff7b2e', '#3fe9ff', '#f7f9ff', '#15182a'];

export class Men {
  readonly root = new T.Group();
  private parts = {} as Record<Part, T.InstancedMesh>;
  private shirts: Array<{ mesh: T.Mesh; g: CanvasRenderingContext2D; t: T.CanvasTexture }> = [];
  private heads: Array<{ mesh: T.Mesh; g: CanvasRenderingContext2D; t: T.CanvasTexture }> = [];
  private who: string[] = Array.from({ length: N }, () => '');
  private cut: Look['cut'][] = Array.from({ length: N }, () => 'short');
  private kits: Kit[];

  constructor(kits: [Kit, Kit]) {
    const [a, b] = kits, free = KEEPERS.filter((k) => apart(k.body, a.body) > 170 && apart(k.body, b.body) > 170 && apart(k.body, '#2f8a40') > 170), gk = [free[0] ?? KEEPERS[0]!, free[1] ?? KEEPERS[1]!];
    this.kits = Array.from({ length: N }, (_, i) => (i % 11 === 0 ? gk[i ? 1 : 0]! : kits[i < 11 ? 0 : 1]!));
    const matt = (): T.MeshStandardMaterial => edge(new T.MeshStandardMaterial({ roughness: 0.72 }));
    const shared = matt();
    for (const k of Object.keys(PARTS) as Part[]) { const two = !['seat', 'neck', 'ears', 'short', 'big'].includes(k), m = new T.InstancedMesh(PARTS[k](), shared, two ? N * 2 : N); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; for (let i = 0; i < m.count; i++) { m.setColorAt(i, new T.Color('#888')); m.setMatrixAt(i, HIDE); } this.parts[k] = m; this.root.add(m); }
    const torso = shirt(), face = head();
    for (let i = 0; i < N; i++) for (const [list, geo, w, h] of [[this.shirts, torso, 1024, 512], [this.heads, face, 512, 256]] as const) { const [, g, t] = sheet(w, h), m = new T.MeshStandardMaterial({ map: t, roughness: 0.74 }); edge(m); const mesh = new T.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; list.push({ mesh, g, t }); this.root.add(mesh); }
  }

  /** Put this man in shirt i. Does nothing if he is already in it. */
  dress(i: number, l: Likeness): void {
    const key = `${l.id}|${l.num}|${l.name}`;
    if (this.who[i] === key) return;
    this.who[i] = key;
    const k = this.kits[i]!, s = this.shirts[i]!, hash = [...l.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    paintShirt(s.g, k, l.num, l.name); s.t.needsUpdate = true;
    const both = (p: Part, c: string): void => { for (const q of [0, 1]) this.parts[p].setColorAt(i * 2 + q, new T.Color(c)); this.parts[p].instanceColor!.needsUpdate = true; };
    both('sleeve', k.body); both('shorts', k.trim); both('sock', k.body); both('boot', BOOTS[hash % BOOTS.length]!);
    this.parts.seat.setColorAt(i, new T.Color(k.trim)); this.parts.seat.instanceColor!.needsUpdate = true;
    const wear = (look: Look, img: HTMLImageElement | null): void => {
      if (this.who[i] !== key) return;
      const skin = css(look.skin, 1.04);
      for (const p of ['thigh', 'shin', 'upper', 'fore'] as const) both(p, p === 'upper' || p === 'fore' ? (i % 11 ? skin : k.body) : skin);
      both('hand', i % 11 ? skin : GLOVES[i % 3]!);
      for (const p of ['neck', 'ears'] as const) { this.parts[p].setColorAt(i, new T.Color(skin)); this.parts[p].instanceColor!.needsUpdate = true; }
      for (const p of ['short', 'big'] as const) { this.parts[p].setColorAt(i, new T.Color(css(look.hair))); this.parts[p].instanceColor!.needsUpdate = true; }
      this.cut[i] = look.cut;
      const h = this.heads[i]!; paintHead(h.g, look, img); h.t.needsUpdate = true;
    };
    wear(PLAIN[hash % PLAIN.length]!, null);
    if (l.face) {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { const c = document.createElement('canvas'); c.width = 200; c.height = 240; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, 200, 240); wear(study(g.getImageData(0, 0, 200, 240).data, 200), img); };
      img.src = l.face;
    }
  }

  /** Stand him where the body says. `blind` leaves his head off, for looking out of it. */
  stand(i: number, b: Body, size: number, blind: boolean): void {
    const P = this.parts, a = b.at, off = !b.here, set = (p: Part, k: number, m: T.Matrix4): void => { P[p].setMatrixAt(k, off ? HIDE : m); };
    const { x, y, z } = AXES;
    /** from one joint towards another, with the front of it facing f */
    const bone = (from: number, to: number, fx: number, fy: number, fz: number): T.Matrix4 => {
      const o = from * 3, e = to * 3; y.set(a[e]! - a[o]!, a[e + 1]! - a[o + 1]!, a[e + 2]! - a[o + 2]!).normalize(); x.set(fx, fy, fz); z.crossVectors(x, y); if (z.lengthSq() < 1e-5) z.set(-b.pelvis[2], 0, b.pelvis[0]); z.normalize(); x.crossVectors(y, z);
      return M.makeBasis(x, y, z).scale(SCALE.setScalar(size)).setPosition(a[o]!, a[o + 1]!, a[o + 2]!);
    };
    const [px, py, pz] = b.pelvis, [cx, cy, cz] = b.chest;
    for (const q of [0, 1]) {
      const k = i * 2 + q, h = J.hip + q, kn = J.knee + q, an = J.ankle + q;
      // the front of a leg is where the knee points
      const th = bone(h, kn, px, py, pz); set('thigh', k, th); set('shorts', k, th);
      const sh = bone(kn, an, px, py, pz); set('shin', k, sh); set('sock', k, sh);
      const o = an * 3, t = (J.toe + q) * 3; y.set(a[t]! - a[o]!, a[t + 1]! - a[o + 1]!, a[t + 2]! - a[o + 2]!).normalize(); x.set(a[kn * 3]! - a[o]!, a[kn * 3 + 1]! - a[o + 1]!, a[kn * 3 + 2]! - a[o + 2]!); z.crossVectors(x, y).normalize(); x.crossVectors(y, z); set('boot', k, M.makeBasis(x, y, z).scale(SCALE.setScalar(size)).setPosition(a[o]!, a[o + 1]!, a[o + 2]!));
      const s = J.shoulder + q, el = J.elbow + q, ha = J.hand + q, up = bone(s, el, cx, cy, cz); set('sleeve', k, up); set('upper', k, up); const fo = bone(el, ha, cx, cy, cz); set('fore', k, fo);
      const r = ha * 3; M.setPosition(a[r]! - y.x * 0.01, a[r + 1]! - y.y * 0.01, a[r + 2]! - y.z * 0.01); set('hand', k, M);
    }
    set('seat', i, bone(J.hips, J.neck, px, py, pz));
    const tor = this.shirts[i]!.mesh; tor.visible = !off; tor.matrix.copy(bone(J.hips, J.neck, cx, cy, cz)); tor.matrixWorldNeedsUpdate = true;
    const nk = bone(J.neck, J.head, cx, cy, cz); set('neck', i, blind ? HIDE : nk);
    y.set(...b.crown); x.set(...b.look); z.crossVectors(x, y).normalize(); const h = J.head * 3; M.makeBasis(x, y, z).scale(SCALE.setScalar(size * 1.08)).setPosition(a[h]!, a[h + 1]!, a[h + 2]!);
    const hd = this.heads[i]!.mesh; hd.visible = !off && !blind; hd.matrix.copy(M); hd.matrixWorldNeedsUpdate = true;
    set('ears', i, blind ? HIDE : M); set('short', i, !blind && this.cut[i] === 'short' ? M : HIDE); set('big', i, !blind && this.cut[i] === 'big' ? M : HIDE);
  }
  done(): void { for (const p of Object.values(this.parts)) p.instanceMatrix.needsUpdate = true; }
}
const SCALE = new T.Vector3();
/** A little light round the edge of everybody, so that they stand out against the night. */
function edge<X extends T.MeshStandardMaterial>(m: X): X {
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim = 1. - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += vec3(.42,.72,1.) * rim * rim * rim * .42 + diffuseColor.rgb * .06;'); };
  return m;
}
