/** The players themselves: one body between them, and a kit, a face and a head of hair of his own for each. */
import * as T from 'three';
import { apart, type Kit } from '../pitchview.ts';
import type { Body } from './body.ts';
import { BUMP, cloth } from './cloth.ts';
import { Bones, PART, type Figure } from './figure.ts';
import { Hair } from './hair.ts';
import type { Mood } from './motion.ts';

/** What he looks like off the pitch. */
export interface Likeness { id: string; num: number; name: string; /** address of his portrait */ face: string | null; /** metres */ tall: number; foot: -1 | 1 }

const N = 22;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const soft = (a: number, b: number, v: number): number => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ── Kit ─────────────────────────────────────────────────────────────────────

const sheet = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D, T.CanvasTexture] => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return [c, c.getContext('2d', { willReadFrequently: false })!, t]; };
/** The printing on a shirt: his back on the left half, his front on the right, 70 cm square each. */
function paintShirt(g: CanvasRenderingContext2D, k: Kit, num: number, name: string): void {
  const W = 1024, H = 512;
  g.fillStyle = k.body; g.fillRect(0, 0, W, H);
  // a pattern woven into the cloth, in the same colour: bands, hoops or a sash of pinstripes
  const kind = [...k.body + k.trim].reduce((a, c) => a + c.charCodeAt(0), 0) % 3; g.fillStyle = 'rgba(0,0,0,0.075)';
  if (kind === 0) for (let i = 0; i < W; i += 64) g.fillRect(i, 0, 32, H); else if (kind === 1) for (let i = 0; i < H; i += 58) g.fillRect(0, i, W, 29); else for (let i = 0; i < W; i += 16) g.fillRect(i, 0, 3, H);
  g.fillStyle = k.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 232px "Archivo Variable", sans-serif'; g.fillText(String(num), W * 0.25, 232);
  g.font = '750 50px "Archivo Variable", sans-serif'; const last = name.replace(/^\S+\.\s*/, '').toUpperCase(), w = g.measureText(last).width, fit = Math.min(1, 236 / w); g.save(); g.translate(W * 0.25, 112); g.scale(fit, 1); g.fillText(last, 0, 0); g.restore();
  g.font = '800 62px "Archivo Variable", sans-serif'; g.fillText(String(num), W * 0.75 - 58, 148);
  // his badge: an edge, a field, and a band across it
  const x = W * 0.75 + 58, y = 148, shield = (k_: number, c: string): void => { g.fillStyle = c; g.save(); g.translate(x, y); g.scale(k_, k_); g.beginPath(); g.moveTo(-22, -28); g.quadraticCurveTo(0, -36, 22, -28); g.lineTo(22, 2); g.quadraticCurveTo(18, 22, 0, 32); g.quadraticCurveTo(-18, 22, -22, 2); g.closePath(); g.fill(); g.restore(); };
  shield(1, k.ink); shield(0.84, k.body); g.save(); g.beginPath(); g.moveTo(x - 18, y - 4); g.lineTo(x, y - 16); g.lineTo(x + 18, y - 4); g.lineTo(x + 18, y + 7); g.lineTo(x, y - 5); g.lineTo(x - 18, y + 7); g.closePath(); g.fillStyle = k.ink; g.fill(); g.beginPath(); g.arc(x, y + 11, 5.5, 0, 7); g.fill(); g.restore();
}

/**
 * At the edge of a triangle a value can come out a little past either end of
 * what its corners say, so what should run from 0 to 1 can be just below 0.
 * Many graphics chips have no answer to pow() of that, and leave a black dot.
 */
const SQ = 'float sq(float v){ return v * v; }';
/** Cloth, leather and skin in one go: the shader knows which part it is on. */
function outfit(map: T.Texture): { m: T.MeshStandardMaterial; u: Record<string, T.IUniform> } {
  const m = new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide, alphaToCoverage: true });
  const u = { shirt: { value: map }, pal: { value: Array.from({ length: 6 }, () => new T.Color('#888')) }, trim: { value: new T.Color('#fff') }, ink: { value: new T.Color('#fff') }, keeper: { value: 0 }, sway: { value: new T.Vector3() }, flap: { value: new T.Vector2() }, build: { value: 0 }, crease: { value: cloth().crease }, weave: { value: cloth().weave }, pull: { value: new T.Vector3() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 meta; uniform vec3 sway; uniform vec2 flap; uniform float keeper, build; varying vec3 vRest, vFlat; varying vec4 vMeta;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vRest = position; vFlat = normal; vMeta = vec4(meta.x / 20., meta.y / 255., meta.z / 255., meta.w / 255. * .12 - .02);
      float hand = step(4.5, vMeta.x), thigh = step(3.5, vMeta.x) * (1. - hand) * smoothstep(.60, .66, position.y) * step(position.y, .85), sleeve = step(3.5, vMeta.x) * step(.85, position.y);
      // his arm keeps well inside his sleeve, and his leg inside his shorts
      transformed += normal * (-.014 * thigh - .02 * sleeve * (1. - hand) * smoothstep(.33, .26, abs(position.z)) + build * (1. - hand) * smoothstep(.1, .5, position.y) + keeper * (hand * .007 + (sleeve - hand * sleeve) * .008));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      // a shirt hangs outside the shorts, however high he lifts his knee
      if (vMeta.x < .5) { vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., .05 * smoothstep(1.08, .98, position.y), 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      transformed += vMeta.z * (sway + vec3(0., .25, 0.) * length(sway) + objectNormal * flap.y * sin(flap.x + position.y * 34. + position.z * 21. + position.x * 17.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D shirt; uniform vec3 pal[6]; uniform vec3 trim, ink; uniform float keeper; uniform sampler2D crease, weave; uniform vec3 pull; varying vec3 vRest, vFlat; varying vec4 vMeta; float rough; ${BUMP} ${SQ}
      // how high the cloth stands and, per metre, which way it leans: creases, and then the weave
      vec3 fold_, thread_;
      vec3 creases(vec2 p){ mat2 a = mat2(.88, .47, -.47, .88), b = mat2(.88, -.47, .47, .88); vec3 l = texture2D(crease, a * p * 1.7 + pull.y).rgb, r = texture2D(crease, b * p * 1.7 + .37 - pull.y).rgb; float k = .5 + pull.x; return vec3(mix((l.rg - .498) * a, (r.rg - .498) * b, k) * 72.5, mix(l.b, r.b, k)); }
      #define UNDER(a, b) (1. - smoothstep(b - fwidth(a), b + fwidth(a), a))`)
      .replace('#include <map_fragment>', `
      int part = int(vMeta.x + .5); float inside = vMeta.w, blur = fwidth(vMeta.w), ring = (min(length(vec2((vRest.x - .024) / (vRest.x > .024 ? .074 : .080), vRest.z / .083)), 1. + (1.552 - .27 * vRest.x - vRest.y) / .083 + smoothstep(.055, .085, abs(vRest.z))) - 1.) * .083 - .002, ringBlur = fwidth(ring);
      // the neck of a shirt is a clean curve, whatever the corners round it do
      if (part == ${PART.shirt} && vRest.y > 1.36 && abs(vRest.z) < .17) { inside = ring; blur = ringBlur; }
      float cut = clamp(inside / max(blur, 1e-5) + .5, 0., 1.); if (cut < .02) discard;
      vec2 lie = vec2(vRest.z + .6 * vRest.x, vRest.y - .5 * vRest.x); float fine = smoothstep(.0011, .0004, length(fwidth(lie))); fold_ = creases(lie); thread_ = mix(vec3(.498, .498, .5), texture2D(weave, lie * 13.).rgb, fine); vec3 c = pal[part], fl = normalize(vFlat); rough = .82;
      if (part == ${PART.shirt}) {
        float front = step(0., fl.x), u = mix(.25 + vRest.z / 1.4, .75 - vRest.z / 1.4, front);
        vec2 dx = vec2(dFdx(vRest.z) / 1.4 * mix(1., -1., front), dFdx(vRest.y) / .7), dy = vec2(dFdy(vRest.z) / 1.4 * mix(1., -1., front), dFdy(vRest.y) / .7);
        c = textureGrad(shirt, vec2(u, (vRest.y - .84) / .7), dx, dy).rgb;
        float hem = (1. - smoothstep(.013 - blur, .013 + blur, inside)) * step(1.1, vRest.y), side = step(.1, abs(vRest.z)) * step(abs(vRest.z), .24) * UNDER(abs(vRest.x - .027), .03) * (1. - smoothstep(1.2, 1.34, vRest.y + abs(vRest.x - .027) * 3.));
        c = mix(c, trim, max(hem, side));
      } else if (part == ${PART.shorts}) {
        c = mix(c, pal[0], UNDER(abs(vRest.x - .036), .024) * step(.13, abs(vRest.z)));
      } else if (part == ${PART.sock}) {
        float w_ = max(blur, 1e-5), band = clamp((.007 - abs(vMeta.w - .019)) / w_ + .5, 0., 1.) + clamp((.007 - abs(vMeta.w - .043)) / w_ + .5, 0., 1.); c = mix(c, trim, band); rough = .9;
      } else if (part == ${PART.boot}) {
        float sole = step(vRest.y, .014); c = mix(c, c * .22 + .02, sole); float lace = step(.045, vRest.x) * step(vRest.x, .115) * step(.55, fl.y); c = mix(c, mix(vec3(.9), c * .5, step(.5, fract(vRest.x * 90.))), lace); rough = .34;
      } else {
        rough = mix(.56, .8, keeper);
        if (keeper < .5) { float knee = exp(-sq((vRest.y - .525) / .035)) * step(.02, vRest.x) * step(vRest.y, .7); c *= mix(vec3(1.), vec3(1.02, .86, .82), max(knee, float(part == ${PART.hand}) * .55)); }
        else if (part == ${PART.hand}) c = mix(c, ink, step(.5, fract(vRest.y * 24.)) * .25);
      }
      float cloth = float(part <= ${PART.sock}); c *= mix(1., .84 + .24 * fold_.z, cloth * step(float(part), 1.5)) * mix(1., .9 + .2 * thread_.z, cloth);
      diffuseColor = vec4(c * mix(.34, 1., pow(max(vMeta.y, 0.), .8)), cut);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (part <= ${PART.sock}) { float deep = part == ${PART.sock} ? .0006 : .026 * (.5 + pull.z); vec2 g = fold_.xy * deep + (thread_.xy - .498) * 1664.0 * .0015; if (part == ${PART.sock}) g *= 0.; normal = tipped(-vViewPosition, normal, vec2(dot(g, dFdx(lie)), dot(g, dFdy(lie)))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;');
    rim(s);
  };
  m.customProgramCacheKey = () => 'outfit';
  return { m, u };
}
/** Cloth is cut long and trimmed as it is drawn. What is trimmed off must not throw a shadow on his neck. */
const hem = new T.MeshDepthMaterial({ side: T.DoubleSide });
hem.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 meta; varying vec3 vIn;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvIn = vec3(meta.w / 255. * .12 - .02, position.y > 1.36 && abs(position.z) < .17 && meta.x < 10. ? 1. : 0., 0.);`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <map_fragment>', 'if (vIn.x < .004 + .02 * vIn.y) discard;');
};
/** A little light round the edge of everybody, so that they stand out against the night. */
function rim(s: { fragmentShader: string }): void {
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat edge = 1. - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += (vec3(.42,.72,1.) * .28 + diffuseColor.rgb * .5) * edge * edge * edge * .6 + diffuseColor.rgb * .05;');
}

// ── Faces ───────────────────────────────────────────────────────────────────

type RGB = [number, number, number];
const css = (c: RGB, k = 1): string => `rgb(${c.map((v) => Math.round(Math.min(255, v * k))).join()})`;
export interface Look { skin: RGB; hair: RGB; cut: 'none' | 'short' | 'big'; /** 0 is straight, 1 is tight curls */ curl: number }
const PLAIN: Look[] = [{ skin: [214, 164, 130], hair: [70, 48, 32], cut: 'short', curl: 0.2 }, { skin: [120, 78, 54], hair: [22, 18, 17], cut: 'short', curl: 0.2 }, { skin: [190, 138, 104], hair: [30, 24, 22], cut: 'short', curl: 0.2 }, { skin: [226, 180, 150], hair: [150, 104, 60], cut: 'short', curl: 0.2 }];
/** Read his colouring off his portrait. They are all drawn square on, the same size and in the same place, which is what makes this work. */
export function study(px: Uint8ClampedArray, w: number): Look {
  const at = (x: number, y: number, r = 5): RGB => { const s = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const o = ((y + j) * w + x + i) * 4; for (let c = 0; c < 3; c++) s[c] = s[c]! + px[o + c]!; n++; } return s.map((v) => v / n) as RGB; };
  const mean = (cs: RGB[]): RGB => [0, 1, 2].map((c) => cs.reduce((a, x) => a + x[c]!, 0) / cs.length) as RGB, blue = (c: RGB): boolean => c[2] > c[0] + 18 && c[2] > c[1] + 10;
  // from just under the top of his head, wherever that comes
  let y0 = 0; while (y0 < 40 && blue(at(100, y0, 0))) y0++;
  const skin = mean([at(72, 128), at(128, 128), at(100, 66), at(86, 70)]), top = mean([at(100, y0 + 9, 4), at(86, y0 + 12, 4), at(114, y0 + 12, 4)]), lum = (c: RGB): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const bald = blue(top) || (y0 > 4 && lum(top) > lum(skin) * 0.72), wide = [at(38, 62, 3), at(162, 62, 3)].filter((c) => !blue(c) && lum(c) < 90).length === 2 && !blue(at(100, 9, 3));
  return { skin, hair: bald ? [skin[0] * 0.8, skin[1] * 0.78, skin[2] * 0.78] : mean([top, top, ...[at(70, y0 + 20, 4), at(130, y0 + 20, 4)].filter((c) => !blue(c))]), cut: bald ? 'none' : wide ? 'big' : 'short', curl: curls(px, w, y0) };
}
/** Straight hair runs one way, a patch at a time; curls run every way at once. */
function curls(px: Uint8ClampedArray, w: number, y0: number): number {
  const lum = (x: number, y: number): number => { const o = (y * w + x) * 4; return px[o]! * 0.3 + px[o + 1]! * 0.59 + px[o + 2]! * 0.11; }; let one = 0, all = 0;
  for (let cx = 64; cx < 140; cx += 12) for (let cy = y0 + 10; cy < y0 + 34; cy += 12) {
    let xx = 0, yy = 0, xy = 0; for (let y = cy - 6; y < cy + 6; y++) for (let x = cx - 6; x < cx + 6; x++) { const gx = lum(x + 1, y) - lum(x - 1, y), gy = lum(x, y + 1) - lum(x, y - 1); xx += gx * gx; yy += gy * gy; xy += gx * gy; }
    one += Math.hypot(xx - yy, 2 * xy); all += xx + yy;
  }
  return clamp((0.52 - one / (all || 1)) / 0.2, 0, 1);
}
/** Is that hair, or an ear? */
function hairy(px: Uint8ClampedArray, l: Look, x: number, y: number): boolean {
  const s = [0, 0, 0]; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const o = (Math.round(y + j) * 200 + Math.round(x + i)) * 4; for (let c = 0; c < 3; c++) s[c] = s[c]! + px[o + c]! / 49; }
  const off = (c: RGB): number => Math.hypot(s[0]! - c[0], s[1]! - c[1], s[2]! - c[2]); return off(l.hair) < off(l.skin);
}
/** How far down his portrait his eyes and his mouth are, out of 240. Everybody's are a little different. */
export function features(px: Uint8ClampedArray, w: number): { eyes: number; lips: number } {
  const lum = (x: number, y: number): number => { const o = (y * w + x) * 4; return px[o]! * 0.3 + px[o + 1]! * 0.59 + px[o + 2]! * 0.11; };
  // nothing else on a face goes from light to dark to light as sharply, along a row, as an eye
  const busy: number[] = []; for (let y = 64; y < 114; y++) { let s = 0; for (const x0 of [58, 118]) for (let x = x0; x < x0 + 22; x++) for (const d of [-1, 0, 1]) s += Math.abs(lum(x + 3, y + d) - lum(x, y + d)); busy.push(s); }
  const mean = (a: number[], i: number, r: number): number => { let s = 0, n = 0; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { s += a[k]!; n++; } return s / n; }, peak = (a: number[], from: number, to: number): number => { let b = from; for (let i = from; i < to; i++) if (a[i]! > a[b]!) b = i; return b; };
  const eyes = 64 + peak(busy.map((_, i) => mean(busy, i, 2)), 2, busy.length - 2);
  // the line between his lips is darker than what is above and below it
  const rows: number[] = []; for (let y = 124; y < 174; y++) { let s = 0; for (let x = 86; x < 115; x++) s += lum(x, y); rows.push(s); }
  const lips = 124 + peak(rows.map((v, i) => mean(rows, i, 6) - v), 10, 42), far = lips - eyes;
  return { eyes, lips: far < 42 || far > 68 ? eyes + 54 : lips };
}
/** Where a point on the body falls on his portrait, in its own 200 by 240. */
const along = (z: number): number => { const a = Math.abs(z), d = a < 0.031 ? a * 900 : 28 + (a - 0.031) * 660; return 100 - Math.sign(z) * d; };
const ROWS: Array<[number, number]> = [[1.5, 233], [1.56, 188], [1.611, 151], [1.645, 129], [1.687, 97], [1.83, -10]];
const down = (y: number): number => { let k = 0; while (k + 2 < ROWS.length && y > ROWS[k + 1]![0]) k++; const [a, b] = ROWS[k]!, [c, d] = ROWS[k + 1]!; return b + ((y - a) / (c - a)) * (d - b); };
const MID = { x: 0.045, y: 1.685 }, WAYS = 48;
/** How far his hair and head reach from between his eyes, in each direction, in portrait dots. */
type Outline = Float32Array;

/** The stadium lights him, so light that fell on one side of his face in the portrait is taken off: both halves end up as bright as each other, a patch at a time. */
function evenly(p: Uint8ClampedArray, w: number, h: number): void {
  const C = 20, nx = w / C, ny = h / C, l = new Float32Array(nx * ny);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; l[Math.floor(y / C) * nx + Math.floor(x / C)]! += p[o]! * 0.3 + p[o + 1]! * 0.59 + p[o + 2]! * 0.11; }
  const gain = l.map((v, i) => { const x = i % nx, m = l[i - x + nx - 1 - x]!; return clamp(((v + m) / 2 + 800) / (v + 800), 0.75, 1.4); });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = clamp((x + 0.5) / C - 0.5, 0, nx - 1.001), v = clamp((y + 0.5) / C - 0.5, 0, ny - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * nx + i, k = (gain[q]! * (1 - a) + gain[q + 1]! * a) * (1 - b) + (gain[q + nx]! * (1 - a) + gain[q + nx + 1]! * a) * b, o = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) p[o + c] = p[o + c]! * k;
  }
}
/** Cut him out of his backdrop: what is left of it is painted over with whatever is next to it. */
function lift(img: HTMLImageElement): { face: HTMLCanvasElement; px: Uint8ClampedArray; edge: Outline } {
  const w = 200, h = 240, face = document.createElement('canvas'); face.width = w; face.height = h;
  const g = face.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data, px = p.slice(), gone = (x: number, y: number): boolean => { const o = (y * w + x) * 4; return px[o + 2]! > px[o]! + 14 && px[o + 2]! > px[o + 1]! + 8 && px[o + 2]! > 40; };
  const edge = new Float32Array(WAYS);
  for (let k = 0; k < WAYS; k++) { const a = (k / WAYS) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a); let r = 118; for (; r > 40; r -= 1) { const x = Math.round(100 + c * r), y = Math.round(97 + s * r); if (x >= 0 && y > 0 && x < w && y < h && !gone(x, y)) break; } edge[k] = r; }
  for (let n = 0; n < 2; n++) { const was = edge.slice(); for (let k = 0; k < WAYS; k++) edge[k] = (was[(k + WAYS - 1) % WAYS]! + was[k]! * 2 + was[(k + 1) % WAYS]!) / 4; }
  for (let y = 0; y < h; y++) {
    let l = 0, r = w - 1; while (l < w && gone(l, y)) l++; while (r > l && gone(r, y)) r--;
    if (l >= r - 12) continue; l = Math.min(l + 5, 99); r = Math.max(r - 5, 100);
    for (let x = 0; x < w; x++) if (x < l || x > r) { const o = (y * w + x) * 4, q = (y * w + (x < l ? l + ((l - x) % 7) : r - ((x - r) % 7))) * 4; for (let c = 0; c < 3; c++) p[o + c] = px[q + c]!; }
  }
  // the top of a tall head of hair runs off the picture
  for (let y = 8; y >= 0; y--) for (let x = 0; x < w; x++) if (gone(x, y)) { const o = (y * w + x) * 4, q = o + w * 4; for (let c = 0; c < 3; c++) p[o + c] = p[q + c]!; }
  evenly(p, w, h); g.putImageData(d, 0, 0);
  return { face, px, edge };
}
/** Left half: his face, straight on. Right half: the rest of his head unrolled, with the back of it in the middle. */
function paintHead(g: CanvasRenderingContext2D, l: Look, face: HTMLCanvasElement | null, long: boolean, salt: number): void {
  const S = 512, H = 512, row = (y: number): number => ((1.83 - y) / 0.36) * H, r = (i: number): number => { const x = Math.sin(i * 127.1 + salt * 3.7) * 43758.5453; return x - Math.floor(x); };
  g.save(); g.beginPath(); g.rect(S, 0, S, H); g.clip(); g.fillStyle = css(l.skin); g.fillRect(S, 0, S, H);
  if (l.cut !== 'none' || long) {
    // the bottom of his hair, from one temple round the back to the other
    const mid = S * 1.5, at = (k: number): number => S / 2 * k, nape = long ? 1.585 : 1.606, edge: Array<[number, number]> = [[-1, 1.77], [-0.74, 1.762], [-0.68, 1.725], [-0.6, 1.715], [-0.575, 1.655], [-0.5, 1.655], [-0.47, 1.70], [-0.34, 1.70], [-0.27, 1.64], [-0.16, nape], [0.16, nape], [0.27, 1.64], [0.34, 1.70], [0.47, 1.70], [0.5, 1.655], [0.575, 1.655], [0.6, 1.715], [0.68, 1.725], [0.74, 1.762], [1, 1.77]];
    for (const [blur, k] of [[9, 0.55], [3, 1]] as const) { g.filter = `blur(${blur}px)`; g.globalAlpha = k; g.fillStyle = css(l.hair, 0.86); g.beginPath(); g.moveTo(mid - S, -20); for (const [a, y] of edge) g.lineTo(mid + at(a), row(y) + (blur > 5 ? 10 : 0)); g.lineTo(mid + S, -20); g.fill(); }
    g.filter = 'none';
    const lineAt = (a: number): number => { for (let i = 1; i < edge.length; i++) if (a <= edge[i]![0]) { const p = edge[i - 1]!, q = edge[i]!; return row(p[1] + ((a - p[0]) / (q[0] - p[0])) * (q[1] - p[1])); } return 0; };
    for (let i = 0; i < 2600; i++) { const a = r(i) * 2 - 1, y = r(i + 0.3) * (lineAt(a) - 4), k = r(i + 0.6), len = l.cut === 'big' ? 7 : 16; g.strokeStyle = k > 0.5 ? css(l.hair, 1.25) : css(l.hair, 0.6); g.globalAlpha = 0.34; g.lineWidth = 1.4; g.beginPath(); g.moveTo(mid + at(a), y); g.lineTo(mid + at(a) + (r(i + 0.8) - 0.5) * (l.cut === 'big' ? 12 : 5), y + len * (0.5 + k)); g.stroke(); }
  }
  g.restore();
  if (face) { g.imageSmoothingQuality = 'high'; g.drawImage(face, 0, 0, S, H); return; }
  // nobody has painted him: a plain face
  g.fillStyle = css(l.skin); g.fillRect(0, 0, S, H); g.fillStyle = css(l.hair, 0.9); if (l.cut !== 'none') g.fillRect(0, 0, S, H * 0.17);
  const X = (x: number): number => (x / 200) * S, Y = (y: number): number => (y / 240) * H;
  for (const s of [-1, 1]) { g.fillStyle = css(l.hair, 0.8); g.fillRect(X(100 + s * 28 - 12), Y(83), X(24), Y(4)); g.fillStyle = '#f2efe9'; g.beginPath(); g.ellipse(X(100 + s * 28), Y(97), X(9), Y(4.5), 0, 0, 7); g.fill(); g.fillStyle = '#2c2018'; g.beginPath(); g.ellipse(X(100 + s * 28), Y(97), X(4), Y(4.5), 0, 0, 7); g.fill(); }
  g.fillStyle = css(l.skin, 0.62); g.fillRect(X(86), Y(150), X(28), Y(3));
}
interface Feel { /** smile (or the other thing), mouth open, eyes shut */ feel: T.IUniform<T.Vector3>; skin: T.IUniform<T.Color>; rows: T.IUniform<T.Vector2> }
/** Where his eyes and mouth are in his portrait is known, so they can be moved by looking a little to one side of where they were painted. */
function visage(map: T.Texture): { m: T.MeshStandardMaterial; u: Feel } {
  const m = new T.MeshStandardMaterial({ map, roughness: 0.74 }), u: Feel = { feel: { value: new T.Vector3() }, skin: { value: new T.Color('#a87') }, rows: { value: new T.Vector2(97, 151) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 meta, where; varying vec4 vWhere; varying vec2 vSee; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWhere = where; vRest = position; vSee = vec2(meta.y / 255., position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 feel, skin; uniform vec2 rows; varying vec4 vWhere; varying vec2 vSee; varying vec3 vRest; float shine; ' + SQ).replace('#include <map_fragment>', `
      float round = atan(vWhere.w, -vWhere.z) / 6.2831853 + .5; vec2 a = vec2(.5 + clamp(round, .004, .996) * .5, 1. - (1.83 - vSee.y) / .36);
      // the seam at the front is never seen, but its blur would be
      vec2 ax = vec2(0., dFdx(a.y)), ay = vec2(0., dFdy(a.y));
      vec3 back = textureGrad(map, a, ax, ay).rgb; vec2 p = vec2(clamp(vWhere.x, .002, .998) * 200., vWhere.y * 240.), gx = dFdx(p), gy = dFdy(p), q = p;
      // a smile takes the corners of his mouth up and out, and his cheeks with them
      vec2 d = (p - vec2(100., 151.)) / vec2(30., 20.); float w = exp(-dot(d, d)); q.y += feel.x * 5.5 * (d.x * d.x * 2. - .45) * w; q.x -= feel.x * (p.x - 100.) * .16 * w;
      // open, his lips part and his chin goes down
      float half_ = 14. + 4. * max(0., feel.x), gap = feel.y * 6.2 * sqrt(max(0., 1. - sq((p.x - 100.) / half_))), low = 151. + gap * 1.5, high = 151. - gap * .5;
      float near = smoothstep(34., 20., abs(p.x - 100.)); q.y += p.y > 151. ? -gap * 1.5 * smoothstep(42., 0., p.y - low) * near : gap * .5 * smoothstep(16., 0., high - p.y) * near;
      // his own eyes and mouth go where the head has room for them
      q.y = q.y < 97. ? q.y + (rows.x - 97.) * smoothstep(15., 97., q.y) : q.y < 151. ? mix(rows.x, rows.y, (q.y - 97.) / 54.) : q.y + (rows.y - 151.) * smoothstep(205., 151., q.y);
      vec3 front = textureGrad(map, vec2(q.x / 400., 1. - q.y / 240.), gx / vec2(400., -240.), gy / vec2(400., -240.)).rgb;
      if (gap > .5) { float in_ = smoothstep(-.8, .8, min(p.y - high, low - p.y)); vec3 mouth = mix(vec3(.045, .008, .008), vec3(.5, .46, .41), smoothstep(.7, .3, (p.y - high) / max(gap * .9, 1.)) * smoothstep(half_ * .9, half_ * .6, abs(p.x - 100.))); front = mix(front, mouth, in_); }
      // eyelids
      vec2 e = vec2(abs(p.x - 100.) - 28., p.y - 97.); float eye = smoothstep(1.15, .85, length(e / vec2(13., 7.))), lid = mix(-7.5, 5.5, feel.z); front = mix(front, skin * .8 * mix(1., .35, smoothstep(1.8, 0., abs(e.y - lid))), eye * step(.02, feel.z) * smoothstep(.8, -.8, e.y - lid));
      // the top of his chest is under his shirt
      if (vRest.y < 1.545 && length(vec2((vRest.x - .024) / .079, vRest.z / .085)) > 1.02) discard;
      float k = smoothstep(.040, .095, vWhere.z) * smoothstep(1.535, 1.585, vSee.y) * mix(1., smoothstep(66., 48., abs(p.x - 100.)), smoothstep(62., 84., p.y));
      // forehead, nose and wet eyes catch the light
      shine = k * (.22 * exp(-sq((p.x - 100.) / 13.)) * smoothstep(150., 120., p.y) + .12 * smoothstep(34., 22., abs(p.x - 100.)) * smoothstep(80., 68., p.y) + .16 * eye * (1. - feel.z));
      diffuseColor.rgb = mix(back, front, k) * 1.28 * mix(.62, 1., pow(max(vSee.x, 0.), .7));`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .68 - shine;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// light goes a little way into skin and comes back red\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.085, .028, .018);');
    rim(s);
  };
  m.customProgramCacheKey = () => 'visage';
  return { m, u };
}
/** The same head with his own hair on it, as far out as his portrait has it. */
function crop(from: T.BufferGeometry, look: Look, edge: Outline | null, long: boolean): T.BufferGeometry {
  const g = new T.BufferGeometry(), p = from.attributes.position!, n = p.count, pos = new Float32Array(n * 3), where = new Float32Array(n * 4), grow = new Float32Array(n);
  for (const k of ['skinIndex', 'skinWeight', 'meta']) g.setAttribute(k, from.attributes[k]!);
  g.setIndex(from.index);
  const bare = new Float32Array(WAYS), ang = (x: number, y: number): number => ((Math.atan2(97 - y, x - 100) / (Math.PI * 2) + 1) % 1) * WAYS, pick = (a: Float32Array, k: number): number => { const i = Math.floor(k) % WAYS; return a[i]! + (a[(i + 1) % WAYS]! - a[i]!) * (k - Math.floor(k)); };
  for (let i = 0; i < n; i++) { if (p.getY(i) < 1.56) continue; const x = along(p.getZ(i)), y = down(p.getY(i)), r = Math.hypot(x - 100, y - 97), k = Math.round(ang(x, y)) % WAYS; if (Math.abs(p.getZ(i)) > 0.076 && p.getY(i) < 1.72) continue; for (const q of [k, (k + 1) % WAYS, (k + WAYS - 1) % WAYS]) bare[q] = Math.max(bare[q]!, r); }
  // without a portrait, an ordinary head of hair
  const out = new Float32Array(WAYS); let top = 0;
  for (let k = 0; k < WAYS; k++) { const up = Math.sin((k / WAYS) * Math.PI * 2), b = Math.max(40, bare[k]!); out[k] = look.cut === 'none' && !long ? 1 : clamp(edge && (up > 0.1 || long) ? edge[k]! / b : 1.05, 1, 1.75); if (up > 0.5) top += out[k]!; }
  top /= WAYS / 3;
  for (let i = 0; i < n; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ear = Math.abs(p.getZ(i)) > 0.0765 && p.getY(i) < 1.722 && p.getY(i) > 1.6 && p.getX(i) > -0.02 && p.getX(i) < 0.075;
    // where hair grows: over the forehead at the front, round the ears, down to the nape
    const line = x > 0.115 ? 1.768 : x > 0.075 ? 1.768 - ((0.115 - x) / 0.04) * 0.045 : x > 0.005 ? 1.716 : long ? 1.592 : 1.612, low = long ? 1 : soft(1.655, 1.775, y), m = soft(line - 0.006, line + 0.022, y) * (Math.abs(z) > 0.0775 && y < 1.722 && x > 0 && !long ? 0 : 1) * (ear ? 0 : 1);
    if (m > 0 && look.cut !== 'none') {
      const px = along(z), py = down(y), r = Math.hypot(px - 100, py - 97), b = Math.max(40, pick(bare, ang(px, py))), s = 1 + (top - 1) * 0.8 + (pick(out, ang(px, py)) - 1 - (top - 1) * 0.8) * soft(0.25, 0.85, r / b), lump = look.cut === 'big' ? (Math.sin(x * 210 + z * 90) * Math.sin(y * 190 + x * 60) + Math.sin(z * 230 + y * 110)) * 0.0028 * Math.min(1, (s - 1) * 6) * look.curl : 0, k = ((s - 1) * m + lump * 8 * m) * low;
      x = MID.x + (x - MID.x) * (1 + k * (x > MID.x ? 0.75 : 0.9)); y = MID.y + (y - MID.y) * (1 + k); z *= 1 + k;
    }
    grow[i] = look.cut === 'none' ? 0 : m * (0.3 + 0.7 * low);
    pos.set([x, y, z], i * 3); // an ear is skin, whatever grows round it
    where.set([along(z) / 200, down(y) / 240, ear ? 0.044 : p.getX(i) - 0.05, ear ? Math.sign(z) * 0.023 : p.getZ(i)], i * 4);
  }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('where', new T.BufferAttribute(where, 4)); g.setAttribute('grow', new T.BufferAttribute(grow, 1)); g.computeVertexNormals();
  return g;
}

const GLOVES = ['#f6ff4d', '#ff7a2f', '#39e6ff'], KEEPERS: Kit[] = [{ body: '#d6ff3a', trim: '#0b1026', ink: '#0b1026' }, { body: '#ff8a1f', trim: '#0b1026', ink: '#0b1026' }, { body: '#b06bff', trim: '#0b1026', ink: '#ffffff' }, { body: '#35d6ff', trim: '#0b1026', ink: '#0b1026' }, { body: '#1a1d2b', trim: '#d6ff3a', ink: '#d6ff3a' }];
const BOOTS = ['#f7f9ff', '#ff4f8b', '#d9ff3f', '#15182a', '#ff7b2e', '#3fe9ff', '#f7f9ff', '#15182a'];

interface Man { bones: Bones; kit: T.SkinnedMesh; head: T.SkinnedMesh; worn: ReturnType<typeof outfit>; shirt: [CanvasRenderingContext2D, T.Texture]; face: [CanvasRenderingContext2D, T.Texture]; who: string; heads: T.BufferGeometry[]; was: T.Vector3; go: T.Vector3; hair: Hair; feel: Feel }

export class Men {
  readonly root = new T.Group();
  /** draw hair strand by strand, on whoever is close */
  strands = true;
  /** goes up whenever somebody's looks change */
  fresh = 0;
  private men: Man[];
  private kits: Kit[];
  private fig: Figure;

  constructor(kits: [Kit, Kit], fig: Figure) {
    this.fig = fig;
    const [a, b] = kits, free = KEEPERS.filter((k) => apart(k.body, a.body) > 170 && apart(k.body, b.body) > 170 && apart(k.body, '#2f8a40') > 170), gk = [free[0] ?? KEEPERS[0]!, free[1] ?? KEEPERS[1]!];
    this.kits = Array.from({ length: N }, (_, i) => (i % 11 === 0 ? gk[i ? 1 : 0]! : kits[i < 11 ? 0 : 1]!));
    this.men = this.kits.map((): Man => {
      const bones = new Bones(), [, sg, st] = sheet(1024, 512), [, fg, ft] = sheet(1024, 512), worn = outfit(st), seen = visage(ft), hair = new Hair(bones), make = (g: T.BufferGeometry, m: T.Material): T.SkinnedMesh => { const x = new T.SkinnedMesh(g, m); x.bind(bones, new T.Matrix4()); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; x.matrixAutoUpdate = false; x.visible = false; if (g === fig.mesh.near) x.customDepthMaterial = hem; this.root.add(x); return x; };
      this.root.add(hair.mesh);
      return { bones, worn, hair, feel: seen.u, kit: make(fig.mesh.near, worn.m), head: make(fig.mesh.head, seen.m), shirt: [sg, st], face: [fg, ft], who: '', heads: [], was: new T.Vector3(), go: new T.Vector3() };
    });
  }

  /** Put this man in shirt i. Does nothing if he is already in it. */
  dress(i: number, l: Likeness): void {
    const key = `${l.id}|${l.num}|${l.name}`, man = this.men[i]!;
    if (man.who === key) return;
    man.who = key;
    const k = this.kits[i]!, keeper = i % 11 === 0, hash = [...l.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), u = man.worn.u, pal = u.pal!.value as T.Color[];
    paintShirt(man.shirt[0], k, l.num, l.name); man.shirt[1].needsUpdate = true;
    pal[PART.shirt]!.set(k.body); pal[PART.shorts]!.set(k.trim); pal[PART.sock]!.set(k.body); pal[PART.boot]!.set(BOOTS[hash % BOOTS.length]!); (u.trim!.value as T.Color).set(k.trim); (u.ink!.value as T.Color).set(k.ink); u.keeper!.value = keeper ? 1 : 0;
    u.build!.value = ((hash >>> 5) % 100) / 100 * 0.007 - 0.002;
    const wear = (look: Look, face: HTMLCanvasElement | null, edge: Outline | null, px?: Uint8ClampedArray): void => {
      if (man.who !== key) return;
      // wider than his ears, level with his mouth: it is down past his collar
      const long = !!edge && !!px && look.cut !== 'none' && [0.93, 0.57].every((q) => { const k = Math.round(WAYS * q), a = (k / WAYS) * Math.PI * 2; return edge[k]! > 82 && hairy(px, look, 100 + Math.cos(a) * (edge[k]! - 9), 97 - Math.sin(a) * (edge[k]! - 9)); }), skin = css(look.skin, 1.02);
      pal[PART.bare]!.set(keeper ? k.body : skin); pal[PART.hand]!.set(keeper ? GLOVES[i % 3]! : skin);
      paintHead(man.face[0], look, face, long, hash % 997); man.face[1].needsUpdate = true;
      for (const g of man.heads) g.dispose(); this.fresh++;
      man.heads = [crop(this.fig.mesh.head, look, edge, long), crop(this.fig.mesh.headfar, look, edge, long)]; man.head.geometry = man.heads[0]!;
      man.hair.wear(man.heads[0]!, css(look.hair, 1.3), look.cut === 'big', look.curl); man.feel.skin.value.set(skin);
    };
    man.feel.rows.value.set(97, 151); wear(PLAIN[hash % PLAIN.length]!, null, null);
    if (l.face) { const img = new Image(); img.decoding = 'async'; img.onload = () => { if (man.who !== key) return; const { face, px, edge } = lift(img), at = features(px, 200); man.feel.rows.value.set(at.eyes, at.lips); wear(study(px, 200), face, edge, px); }; img.src = l.face; }
  }

  /** Stand him where the body says. `blind` leaves his head off, for looking out of it; `big` is how tall he is on screen, in dots. */
  stand(i: number, b: Body, size: number, blind: boolean, big: number, dt: number, time: number, mood: Mood): void {
    const m = this.men[i]!; m.kit.visible = b.here; m.head.visible = b.here && !blind; m.hair.mesh.visible = m.head.visible && this.strands && m.hair.any && big > 260;
    if (!b.here) return;
    m.bones.bendTo(b, size);
    const { near, mid, far } = this.fig.mesh, was = m.kit.geometry; m.kit.geometry = big > (was === near ? 300 : 330) ? near : big > (was === far ? 125 : 110) ? mid : far; m.head.geometry = m.heads[big > (m.head.geometry === m.heads[0] ? 170 : 190) ? 0 : 1]!;
    // his shirt is always a moment behind him
    const u = m.worn.u, x = b.at[0]!, y = b.at[1]!, z = b.at[2]!;
    if (dt > 0) { AIM.set(x - m.was.x, y - m.was.y, z - m.was.z).divideScalar(dt); if (AIM.lengthSq() > 200) AIM.set(0, 0, 0); m.go.lerp(AIM, 1 - Math.exp(-dt * 9)); }
    m.was.set(x, y, z); const v = Math.hypot(m.go.x, m.go.z);
    (u.sway!.value as T.Vector3).copy(m.go).multiplyScalar(-0.0055).clampLength(0, 0.028); (u.flap!.value as T.Vector2).set((time * (5 + v * 1.6) + i * 2.1) % (Math.PI * 200), 0.0015 + Math.min(0.0065, v * 0.0009));
    // creases pull across him as his chest turns on his hips, and deepen as he bends
    const turn = b.chest[0] * b.pelvis[2] - b.chest[2] * b.pelvis[0], bent = Math.hypot(b.at[3]! - x, b.at[5]! - z) / size; (u.pull!.value as T.Vector3).set(clamp(turn * 1.3, -0.45, 0.45), Math.sin(time * 1.3 + i) * 0.004 + turn * 0.05, clamp(Math.abs(turn) * 0.9 + bent * 1.1, 0, 0.9));
    // what his face is doing
    const f = m.feel.feel.value, e = dt > 0 ? 1 - Math.exp(-dt * 7) : 1, shout = 0.5 + 0.5 * Math.sin(time * 2.1 + i * 1.7), wink = (time * 0.27 + i * 0.381) % 1;
    f.x += ((mood === 1 ? 1 : mood === 2 ? -0.7 : 0.22) - f.x) * e; f.y += ((mood === 1 ? 0.35 + 0.6 * shout : mood === 2 ? 0.06 : clamp((v - 3) / 9, 0, 0.35)) - f.y) * e; f.z = wink < 0.035 ? Math.sin((wink / 0.035) * Math.PI) : 0;
  }
  close(): void { for (const m of this.men) { for (const g of m.heads) g.dispose(); m.hair.mesh.geometry.dispose(); m.bones.dispose(); } }
}
const AIM = new T.Vector3();
