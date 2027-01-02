/** The players themselves: one body between them, and a kit, a face and a head of hair of his own for each. */
import { OFFICIALS } from './motion.ts';
import * as T from 'three';
import { apart, type Kit } from '../pitchview.ts';
import type { Body } from './body.ts';
import { BUMP, cloth, GRAIN, grain } from './cloth.ts';
import { Bones, HEADS, PART, SHAPES, type Figure, type Shape } from './figure.ts';
import { Hair } from './hair.ts';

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
  if (!num) { // a referee: a badge on his chest, and no name or number
    g.fillStyle = k.ink; g.beginPath(); g.arc(W * 0.75 + 58, 148, 24, 0, 7); g.fill(); g.fillStyle = k.body; g.beginPath(); g.arc(W * 0.75 + 58, 148, 15, 0, 7); g.fill(); return;
  }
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
  const u = { shirt: { value: map }, pal: { value: Array.from({ length: 6 }, () => new T.Color('#888')) }, trim: { value: new T.Color('#fff') }, ink: { value: new T.Color('#fff') }, keeper: { value: 0 }, sway: { value: new T.Vector3() }, flap: { value: new T.Vector2() }, /** how much thicker than most: his chest and shoulders, his waist, his arms and his legs */ bulk: { value: new T.Vector4() }, crease: { value: cloth().crease }, weave: { value: cloth().weave }, pull: { value: new T.Vector3() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 meta; uniform vec3 sway; uniform vec2 flap; uniform float keeper; uniform vec4 bulk; varying vec3 vRest, vFlat; varying vec4 vMeta;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vRest = position; vFlat = normal; vMeta = vec4(meta.x / 20., meta.y / 255., meta.z / 255., meta.w / 255. * .12 - .02);
      float hand = step(4.5, vMeta.x), thigh = step(3.5, vMeta.x) * (1. - hand) * smoothstep(.60, .66, position.y) * step(position.y, .85), sleeve = step(3.5, vMeta.x) * step(.85, position.y);
      // his arm keeps well inside his sleeve, and his leg inside his shorts
      transformed += normal * (-.022 * thigh + (.0045 + bulk.z) * sleeve * (1. - hand) * smoothstep(.335, .375, abs(position.z)) * smoothstep(.50, .42, abs(position.z)) - .02 * sleeve * (1. - hand) * smoothstep(.345, .28, abs(position.z)) + (vMeta.x < .5 ? mix(bulk.y, bulk.x, smoothstep(1.02, 1.3, position.y)) : vMeta.x < 1.5 ? mix(bulk.w, bulk.y, smoothstep(.72, .95, position.y)) : position.y < .85 ? bulk.w * smoothstep(.08, .3, position.y) : 0.) + keeper * (hand * .007 + (sleeve - hand * sleeve) * .008));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      // a shirt hangs outside the shorts, however high he lifts his knee
      if (vMeta.x < .5) { vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., .05 * smoothstep(1.08, .98, position.y), 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }
      // and looking up the leg of his shorts, it is their lining you see, not his shirt tails
      else if (vMeta.x < 1.5) { vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., (.07 * smoothstep(.98, .92, position.y)) * smoothstep(.1, .5, dot(normalize(normalMatrix * objectNormal), normalize(mvPosition.xyz))), 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }`)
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
        c = gl_FrontFacing ? mix(c, pal[0], UNDER(abs(vRest.x - .036), .024) * step(.13, abs(vRest.z))) : c * .72;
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
const bright = (c: RGB): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** What is taken from his portrait. The face itself is modelled. */
export interface Look { skin: RGB; hair: RGB; /** eyebrows and beard */ brow: RGB; cut: 'none' | 'short' | 'big'; /** 0 is straight, 1 is tight curls */ curl: number; /** 0 is clean shaven, 1 is a full beard */ beard: number; /** how far apart his eyes and mouth are, next to most people: -1 to 1 */ long: number }
const PLAIN: Look[] = ([[[214, 164, 130], [70, 48, 32]], [[120, 78, 54], [22, 18, 17]], [[190, 138, 104], [30, 24, 22]], [[226, 180, 150], [150, 104, 60]]] as Array<[RGB, RGB]>).map(([skin, hair]) => ({ skin, hair, brow: hair, cut: 'short', curl: 0.2, beard: 0, long: 0 }));
/** Read his colouring off his portrait. They are all drawn square on, the same size and in the same place, which is what makes this work. */
export function study(px: Uint8ClampedArray, w: number): Look {
  const at = (x: number, y: number, r = 5): RGB => { const s = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const o = ((y + j) * w + x + i) * 4; for (let c = 0; c < 3; c++) s[c] = s[c]! + px[o + c]!; n++; } return s.map((v) => v / n) as RGB; };
  const mean = (cs: RGB[]): RGB => [0, 1, 2].map((c) => cs.reduce((a, x) => a + x[c]!, 0) / cs.length) as RGB, blue = (c: RGB): boolean => c[2] > c[0] + 18 && c[2] > c[1] + 10;
  // from just under the top of his head, wherever that comes
  let y0 = 0; while (y0 < 40 && blue(at(100, y0, 0))) y0++;
  const skin = mean([at(72, 128), at(128, 128), at(100, 66), at(86, 70)]), top = mean([at(100, y0 + 9, 4), at(86, y0 + 12, 4), at(114, y0 + 12, 4)]);
  const bald = blue(top) || (y0 > 4 && bright(top) > bright(skin) * 0.72), wide = [at(38, 62, 3), at(162, 62, 3)].filter((c) => !blue(c) && bright(c) < 90).length === 2 && !blue(at(100, 9, 3));
  const hair = bald ? [skin[0] * 0.8, skin[1] * 0.78, skin[2] * 0.78] as RGB : mean([top, top, ...[at(70, y0 + 20, 4), at(130, y0 + 20, 4)].filter((c) => !blue(c))]);
  // his eyebrows are the darkest thing a little above his eyes
  const { eyes, lips } = features(px, w), over: RGB[] = []; for (const x of [64, 70, 76, 124, 130, 136]) for (let y = eyes - 22; y < eyes - 8; y += 2) over.push(at(x, y, 1));
  const brow = mean(over.sort((a, b) => bright(a) - bright(b)).slice(0, 14));
  // and a beard is whatever makes his chin and his lip darker than his cheeks
  const jaw = [at(88, lips + 24, 3), at(112, lips + 24, 3), at(74, lips + 10, 3), at(126, lips + 10, 3)], lip = [at(88, lips - 11, 2), at(112, lips - 11, 2)], dark = (c: RGB): number => (bright(skin) - bright(c)) / Math.max(30, bright(skin) - bright(brow));
  const shade = [...jaw.map(dark).sort((a, b) => a - b).slice(0, 3), ...lip.map(dark)].reduce((a, v) => a + v, 0) / 5;
  return { skin, hair, brow, cut: bald ? 'none' : wide ? 'big' : 'short', curl: curls(px, w, y0), beard: clamp((shade - 0.2) / 0.5, 0, 1), long: clamp((lips - eyes - 54) / 12, -1, 1) };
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
const WAYS = 48;
/** How far his hair and head reach from between his eyes, in each direction, in portrait dots. */
function outline(px: Uint8ClampedArray): Float32Array {
  const w = 200, h = 240, gone = (x: number, y: number): boolean => { const o = (y * w + x) * 4; return px[o + 2]! > px[o]! + 14 && px[o + 2]! > px[o + 1]! + 8 && px[o + 2]! > 40; }, edge = new Float32Array(WAYS);
  for (let k = 0; k < WAYS; k++) { const a = (k / WAYS) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a); let r = 118; for (; r > 40; r -= 1) { const x = Math.round(100 + c * r), y = Math.round(97 + s * r); if (x >= 0 && y > 0 && x < w && y < h && !gone(x, y)) break; } edge[k] = r; }
  for (let n = 0; n < 2; n++) { const was = edge.slice(); for (let k = 0; k < WAYS; k++) edge[k] = (was[(k + WAYS - 1) % WAYS]! + was[k]! * 2 + was[(k + 1) % WAYS]!) / 4; }
  return edge;
}
interface Style { /** how much bigger his head is with his hair on, over the top and at the sides */ top: number; side: number; long: boolean; /** how far back it goes at the temples, and how short it is at the sides, 0 to 1 */ temple: number; fade: number; /** brushed forwards (1) or back (-1), and to one side */ comb: number; part: number }
const style = (look: Look, px: Uint8ClampedArray | null, seed: number): Style => {
  // what a portrait cannot say is his own all the same
  const one = (n: number): number => ((Math.imul(seed ^ (n * 0x9e3779b9), 0x2c1b3c6d) >>> 8) % 1000) / 1000, own = { temple: Math.max(0, one(1) * 1.5 - 0.6), fade: one(2) < 0.3 ? 0.1 : one(3), comb: one(4) < 0.55 ? 0.4 + one(5) * 0.6 : -0.3 - one(5) * 0.7, part: one(6) < 0.45 ? (one(7) < 0.5 ? -1 : 1) * (0.5 + one(8) * 0.5) : 0 };
  if (look.cut === 'none') return { top: 1, side: 1, long: false, ...own, fade: 0.2 };
  if (!px) return { top: 1.05, side: 1.04, long: false, ...own };
  const edge = outline(px), over = (from: number, to: number): number => { let s = 0, n = 0; for (let k = 0; k < WAYS; k++) { const a = (k / WAYS) * Math.PI * 2, up = Math.sin(a); if (up < from || up > to) continue; s += edge[k]! / (1 / Math.hypot(Math.cos(a) / 58, up / 86)); n++; } return clamp(s / n, 1.02, 1.5); };
  // wider than his ears, level with his mouth: it is down past his collar
  const long = [0.93, 0.57].every((q) => { const k = Math.round(WAYS * q), a = (k / WAYS) * Math.PI * 2; return edge[k]! > 82 && hairy(px, look, 100 + Math.cos(a) * (edge[k]! - 9), 97 - Math.sin(a) * (edge[k]! - 9)); });
  return { top: over(0.75, 1), side: over(0.2, 0.7), long, ...own, ...(long ? { fade: 0, comb: -1 } : look.cut === 'big' ? { fade: own.fade * 0.5 } : {}) };
};
/** His own face, for good: the same man always gets the same one. */
export function build(seed: number, look: Look): Shape {
  let n = seed; const roll = (): number => { n = (Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; const x = Math.imul(n ^ (n >>> 12), 0x297a2d39) >>> 0; return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
  // most people are near the middle, in most ways
  const s: Shape = {}; for (const k of SHAPES) s[k] = (roll() + roll() + roll() - 1.5) * 0.85;
  s.long = s.long! * 0.3 + look.long * 0.45; s.older = 0.15 + roll() * 0.45; s.wide! *= 0.6; s.deep! *= 0.5; s.neckwide! *= 0.4; s.full = s.full! * 0.5 - 0.35; s.cheek! -= 0.2; s.cheekbone! += 0.25; s.jaw! += 0.15; s.brow! += 0.35; s.nosewide = s.nosewide! * 0.7 - 0.15; s.square = roll() ** 2 * 0.7; s.oval = roll() ** 2 * 0.6; s.eyesize = s.eyesize! * 0.5 + 0.2; s.browhigh = s.browhigh! * 0.6 + 0.1; s.eyeslant! *= 0.7; s.forehead! *= 0.6; s.earsize! *= 0.6;
  return s;
}
interface Feel { /** smile (or the other thing), mouth open, eyes shut, frown */ feel: T.IUniform<T.Vector4>; /** where his eyes are turned */ gaze: T.IUniform<T.Vector2>; skin: T.IUniform<T.Color>; hair: T.IUniform<T.Color>; brow: T.IUniform<T.Color>; iris: T.IUniform<T.Color>; /** beard, thickness of his eyebrows, how straight his hair is */ hairy: T.IUniform<T.Vector3>; /** how high his hairline is, how low it goes at the back, and how much is there */ scalp: T.IUniform<T.Vector3>; /** how far back his hair goes at the temples, and how short it fades at the sides */ cut: T.IUniform<T.Vector2>; grain: T.IUniform<T.Texture> }
/**
 * Everything on a face is painted by where it is on the head everybody started
 * from, so it stays in place whatever shape his own has become.
 */
function visage(): { m: T.MeshStandardMaterial; u: Feel } {
  const m = new T.MeshStandardMaterial({ roughness: 0.6 }), tone = (): T.IUniform<T.Color> => ({ value: new T.Color('#a87') }), u: Feel = { feel: { value: new T.Vector4() }, gaze: { value: new T.Vector2() }, skin: tone(), hair: tone(), brow: tone(), iris: tone(), hairy: { value: new T.Vector3(0, 1, 1) }, scalp: { value: new T.Vector3(1.757, 1.612, 1) }, cut: { value: new T.Vector2() }, grain: { value: grain() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 meta; attribute vec3 rest, blink, smile, open, frown; uniform vec4 feel; varying vec3 vIs, vRest;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      // his sky, the edge of his eyelids, and what it is (skin, eye, teeth)
      vIs = vec3(meta.y / 255., meta.z / 255., meta.w / 255. * 4.); vRest = rest;
      transformed += smile * feel.x + open * feel.y + blink * feel.z + frown * feel.w + normal * .0012 * sin(feel.z * 3.14159) * step(1.668, rest.y) * step(rest.y, 1.71) * step(vIs.z, .5) * step(.13, rest.x);
      // the lining of his cheeks stays inside them, however wide he grins
      float lining = step(vIs.x, .03) * step(vIs.z, .5) * step(1.555, rest.y) * step(rest.y, 1.645) * step(.03, rest.x) * step(abs(rest.z), .05) * smoothstep(.016, .026, abs(rest.z)) * min(1., feel.y * 4. + abs(feel.x)); transformed.z *= 1. - .22 * lining; transformed.x -= .005 * lining;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 feel; uniform vec2 gaze; uniform vec3 skin, hair, brow, iris, hairy, scalp; uniform vec2 cut; varying vec3 vIs, vRest; float rough, bump, inner; ${BUMP} ${SQ}
      ${GRAIN}
      // down in front of his ears, up past his temples and round at the corners, which are further back on some than on others
      float hairline(float x, float az, float top){ return mix(mix(1.648, 1.704, smoothstep(.087, .099, x)), top, sqrt(max(0., 1. - sq(1. - clamp((x - .092) / .038, 0., 1.))))) + cut.x * .016 * exp(-sq((az - .047) / .017)); }
      float spot(vec2 p, vec2 at, vec2 size){ vec2 d = (p - at) / size; return exp(-dot(d, d)); }`)
      .replace('#include <map_fragment>', `
      vec3 r = vRest, c = skin; float az = abs(r.z), sky = max(vIs.x, 0.), fine = smoothstep(.0016, .0004, length(fwidth(r))), front = smoothstep(.07, .11, r.x); vec2 f = vec2(az, r.y); bump = 0.; rough = .58; inner = 0.;
      // the top of his chest is under his shirt
      if (r.y < 1.545 && length(vec2((r.x - .024) / .079, r.z / .085)) > 1.02) discard;
      if (vIs.z > .5 && vIs.z < 1.5) {
        vec2 l = (vec2(r.z - sign(r.z) * .0305, r.y - 1.6874)) / .0165 - gaze; float d = length(l), soft_ = max(fwidth(d), .02);
        vec3 ring = iris * (.55 + .8 * smoothstep(.12, .33, d)) * (.8 + .4 * cloud(vec2(atan(l.y, l.x + 1e-5) * 9., d * 3.)) * fine);
        c = mix(ring, vec3(.56, .47, .42) * mix(vec3(1.), vec3(.74, .5, .45), smoothstep(.55, 1.05, d)) * (1. - .1 * smoothstep(.5, .75, cloud(vec2(atan(l.y, l.x + 1e-5) * 5., d * 2.))) * fine), smoothstep(.37 - soft_, .37 + soft_, d)); c *= mix(1., .35, smoothstep(.09, .0, abs(d - .37)) * .8); c = mix(vec3(.006), c, smoothstep(.155 - soft_, .155 + soft_, d));
        // his upper lid shades it
        c *= mix(1., .45, smoothstep(.02, .45, l.y + gaze.y)) * .9; rough = .12; sky = 1.;
        // wet: the floodlights are in them, and there is a line of water along the lower lid
        vec2 shine = (l + gaze - vec2(-.16, .2)) / .085; c += vec3(.9) * exp(-dot(shine, shine)) + vec3(.03) * smoothstep(-.42, -.56, l.y + gaze.y); rough = mix(.12, .45, smoothstep(.4, .5, d));
      } else if (vIs.z > 1.5) { c = vec3(.66, .58, .46) * mix(1., .72 + .28 * smoothstep(0., .22, abs(fract(az / .0078 + .5) - .5) * 2.), fine) * smoothstep(.05, .3, feel.y + feel.x * .15) * smoothstep(.026, .012, az); sky = .7; rough = .6; inner = mix(1.17, 1.17 - .64 * smoothstep(.06, .3, feel.y + feel.x * .15), 1. - smoothstep(.013, .023, az)); }
      else {
        // skin is never all one colour: blood near the surface, thin and dark round the eyes, rough all over
        vec2 on = vec2(az - .8 * r.x, r.y); float blotch = cloud(on * 48.) * .6 + cloud(on * 130.) * .4, ear = step(.0765, az) * step(1.6, r.y) * step(r.y, 1.722);
        float warm = .8 * spot(f, vec2(.044, 1.648), vec2(.017, .016)) * front + .7 * spot(f, vec2(0., 1.647), vec2(.014, .011)) * front + .6 * ear;
        c *= .92 + .16 * blotch; c *= mix(vec3(1.), vec3(1.05, .86, .82), warm * .7); c *= mix(vec3(1.), vec3(.80, .74, .76), .6 * front * spot(f, vec2(.029, 1.684), vec2(.021, .013)));
        // pores, the grain between them, and lines across his forehead and out from his eyes
        float pore = cloud(on * 900.), grit = cloud(on * 310.), lines = cloud(vec2(az * 30., r.y * 230.)) * spot(f, vec2(0., 1.738), vec2(.05, .018)) + cloud(vec2(az * 160., (r.y - 1.686) * 420. / (1. + 30. * max(0., az - .045)))) * spot(f, vec2(.058, 1.686), vec2(.012, .014));
        bump = (pore * .00016 + grit * .00022 + lines * .0005 * front) * fine; c *= 1. + fine * ((grit - .5) * .11 + (pore - .5) * .07); c *= mix(vec3(1.), vec3(1.06, .9, .88), fine * smoothstep(.62, .8, cloud(on * 150.)) * .5);
        float oil = front * (.16 * spot(f, vec2(0., 1.75), vec2(.045, .025)) + .2 * spot(f, vec2(0., 1.66), vec2(.009, .03)) + .1 * spot(f, vec2(.045, 1.665), vec2(.014, .01)));
        // lips, with a darker line where they meet and little creases down them
        float u_ = min(az / .0262, 1.), half_ = sqrt(max(0., 1. - u_ * u_)), lip = smoothstep(-.0012, .0012, min(1.6138 + .0094 * mix(half_, 1. - u_, .45) + .0014 * spot(f, vec2(.0055, 1.622), vec2(.004, .02)) - r.y, r.y - 1.6132 + .0128 * half_)) * smoothstep(1., .9, u_) * front; c = mix(c, c * vec3(.88, .64, .64) * (.94 + .12 * cloud(vec2(r.z * 900., r.y * 60.))), lip * .85); oil += lip * .16; rough = .6 - oil * (.55 + .9 * mix(.5, grit, fine)) + (pore - .5) * .14 * fine;
        float seam = exp(-sq((r.y - 1.6133) / .0014)) * smoothstep(.029, .024, az) * front; c *= 1. - .6 * seam; inner = .6 * seam;
        c *= mix(1., mix(.72, .1, smoothstep(1.685, 1.688, r.y)), smoothstep(.15, .85, vIs.y) * front);
        // inside his mouth
        float in_ = smoothstep(.2, .05, sky) * step(1.555, r.y) * step(r.y, 1.645) * step(az, .05) * step(.03, r.x); c = mix(c, vec3(.13, .022, .022), in_); inner = max(inner, in_);
        // eyebrows: thick by his nose, arched, and thin at the end
        float t = (az - .0115) / .0365, arch = 1.7062 + .0042 * sin(clamp(t, 0., 1.15) * 2.5) - .002 * t, thick = .0066 * hairy.y * (1. - .55 * clamp(t * t, 0., 1.)) , hairs = mix(.72, smoothstep(.1, .7, cloud(vec2((r.y - az * .5) * 1500., (az + r.y * .5) * 190.))), fine);
        float b = smoothstep(1.1, .2, abs(r.y - arch) / thick) * smoothstep(-.06, .10, t) * smoothstep(1.12, .8, t) * front; c = mix(c, brow * .62, clamp(b * (.35 + .8 * hairs), 0., .94));
        // beard: along his jaw, over his chin and round his mouth
        float cheek = mix(1.606, 1.668, smoothstep(.030, .074, az)) - .002 + .010 * (cloud(on * 90.) - .3), under = mix(1.552, 1.592, smoothstep(.02, .085, .125 - r.x)), chin = smoothstep(cheek + .011, cheek - .015, r.y) * smoothstep(under - .008, under + .008, r.y) * smoothstep(.018, .046, r.x);
        float tash = spot(f, vec2(.012, 1.6325), vec2(.022, .0062)) * front * 1.5 + spot(f, vec2(.0335, 1.613), vec2(.007, .016)) * front; float grows = clamp(max(chin, tash), 0., 1.) * (1. - lip) * (1. - in_), bristle = mix(.6, smoothstep(.1, .8, cloud(on * vec2(1300., 900.))), fine);
        c = mix(c, brow * .7, grows * clamp(hairy.x * (.35 + .85 * bristle) * mix(.72, 1.1, max(hairy.x * hairy.x, smoothstep(.055, .03, az))), 0., .9)); rough += grows * hairy.x * .25; bump += bristle * grows * hairy.x * .0006 * fine;
        // the hair on his head, for when it is not being drawn strand by strand
        float round_ = atan(r.z, r.y - 1.68501), strand = mix(.5, cloud(mix(on * 500., vec2(r.x * 60., round_ * 75.), hairy.z)), fine) * .6 + .4 * cloud(mix(on * 110., vec2(r.x * 26., round_ * 11.), hairy.z));
        float line = r.x > .0615 ? hairline(r.x + .005 * (cloud(vec2(r.y * 210., scalp.x * 700.)) - .5), az, scalp.x) + .006 * (cloud(vec2(r.z * 130., scalp.x * 900.)) - .5) * front : r.x > .02 ? mix(1.66, 1.672, (r.x - .02) / .042) : mix(scalp.y, 1.66, clamp((r.x + .02) / .04, 0., 1.));
        float h = smoothstep(-.005, .013, r.y - line + (strand - .5) * .012) * (1. - ear) * mix(.78 - .6 * cut.y, 1., smoothstep(1.645, 1.70 + .03 * cut.y, r.y)) * scalp.z; h *= mix(1., mix(.72, .3 + .95 * smoothstep(.2, .7, cloud(vec2((r.x + r.y * .25) * 1500., r.y * 260.))), fine), smoothstep(.062, .084, r.x) * smoothstep(1.75, 1.735, r.y)); c = mix(c, hair * (.6 + .6 * strand), h * .96); rough = mix(rough, .85, h); bump *= 1. - h; rough = mix(rough, 1., in_);
      }
      diffuseColor.rgb = c * 1.2 * mix(.5, 1., pow(max(sky, 0.), .7));`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (fine > 0.) normal = tipped(-vViewPosition, normal, vec2(dFdx(bump), dFdy(bump)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// light goes a little way into skin and comes back red\nif (vIs.z < .5) totalEmissiveRadiance += diffuseColor.rgb * vec3(.085, .028, .018);');
    rim(s);
    // an eye sits back in his head, where the light round his edge does not reach. Nor does it pick out his brow and eyelids when he looks down, like a pair of glasses
    s.fragmentShader = s.fragmentShader.replace('* edge * edge * edge', '* (vIs.z > .5 ? 0. : 1. - vIs.y) * (1. - .85 * smoothstep(.02, .06, vRest.x) * smoothstep(1.57, 1.6, vRest.y)) * edge * edge * edge');
    // no light gets in behind his lips
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1. - .85 * inner;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'visage';
  return { m, u };
}
const mixed = (x: number, l: Array<[number, number]>): number => { if (x <= l[0]![0]) return l[0]![1]; for (let i = 1; i < l.length; i++) if (x <= l[i]![0]) { const [a, b] = l[i - 1]!, [c, d] = l[i]!; return b + ((x - a) / (c - a)) * (d - b); } return l[l.length - 1]![1]; };
const EYES = { x: 0.045, y: 1.685 };
/** One of the heads, made his: his own shape, and his hair on it. */
function crop(from: T.BufferGeometry, his: Float32Array, look: Look, hair: Style, hairline: number): T.BufferGeometry {
  const g = new T.BufferGeometry(), p = from.attributes.position!, n = p.count, grow = new Float32Array(n);
  for (const k of ['skinIndex', 'skinWeight', 'meta', 'blink', 'smile', 'open', 'frown']) g.setAttribute(k, from.attributes[k]!);
  g.setAttribute('rest', p); g.setIndex(from.index);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(z);
    if (from.attributes.meta!.getW(i) > 20) continue;
    // where hair grows: over the forehead at the front, round the ears, down to the nape
    const ear = a > 0.0772 && y < 1.715 && y > 1.6 && x > -0.02 && x < 0.075, front = 1.757 + hairline + Math.sin(z * 190 + hairline * 900) * 0.0022, arc = (q: number): number => { const low = 1.648 + 0.056 * soft(0.087, 0.099, q); return low + (front - low) * Math.sqrt(Math.max(0, 1 - (1 - clamp((q - 0.092) / 0.038, 0, 1)) ** 2)) + hair.temple * 0.016 * Math.exp(-(((a - 0.047) / 0.017) ** 2)); };
    const line = x > 0.0615 ? arc(x) : mixed(x, [[-0.02, hair.long ? 1.592 : 1.612], [0.02, 1.66], [0.062, 1.672]]);
    // clipped short at the sides, and longer on top
    const low = hair.long ? soft(1.6, 1.7, y) * 0.5 + soft(1.69, 1.775, y) * 0.5 : soft(1.635 + 0.035 * hair.fade, 1.775, y), m = ear ? 0 : soft(line - 0.004, line + 0.03, y);
    if (m <= 0) continue;
    const up = soft(0.25, 0.8, (y - EYES.y) / Math.hypot(z, y - EYES.y, 1e-6)), lump = look.cut === 'big' ? (Math.sin(x * 210 + z * 90) * Math.sin(y * 190 + x * 60) + Math.sin(z * 230 + y * 110)) * 0.016 * look.curl : 0, k = (hair.side + (hair.top - hair.side) * up - 1 + lump) * m * low * (look.cut === 'big' || hair.long ? 1 : 0.7), o = i * 3;
    his[o] = EYES.x + (his[o]! - EYES.x) * (1 + k * (x > EYES.x ? 0.75 : 0.9)); his[o + 1] = EYES.y + (his[o + 1]! - EYES.y) * (1 + k); his[o + 2] = his[o + 2]! * (1 + k);
    grow[i] = m * (0.34 * (1 - hair.fade) + (0.66 + 0.34 * hair.fade) * low) * (look.cut === 'none' ? 0.45 : 1);
  }
  g.setAttribute('position', new T.BufferAttribute(his, 3)); g.setAttribute('grow', new T.BufferAttribute(grow, 1)); g.computeVertexNormals();
  return g;
}
const IRIS = ['#3a2112', '#2c180d', '#4a2c17', '#5d3b1e', '#3f5a6e', '#55755f', '#4f6f8f'];

const REFS: Kit[] = [{ body: '#15171f', trim: '#15171f', ink: '#e8ecf5' }, { body: '#ffe14a', trim: '#15171f', ink: '#15171f' }, { body: '#37d6e6', trim: '#15171f', ink: '#15171f' }, { body: '#ff5fa2', trim: '#15171f', ink: '#15171f' }];
const GLOVES = ['#f6ff4d', '#ff7a2f', '#39e6ff'], KEEPERS: Kit[] = [{ body: '#d6ff3a', trim: '#0b1026', ink: '#0b1026' }, { body: '#ff8a1f', trim: '#0b1026', ink: '#0b1026' }, { body: '#b06bff', trim: '#0b1026', ink: '#ffffff' }, { body: '#35d6ff', trim: '#0b1026', ink: '#0b1026' }, { body: '#1a1d2b', trim: '#d6ff3a', ink: '#d6ff3a' }];
const BOOTS = ['#f7f9ff', '#ff4f8b', '#d9ff3f', '#15182a', '#ff7b2e', '#3fe9ff', '#f7f9ff', '#15182a'];

interface Man { bones: Bones; kit: T.SkinnedMesh; head: T.SkinnedMesh; worn: ReturnType<typeof outfit>; shirt: [CanvasRenderingContext2D, T.Texture]; who: string; heads: T.BufferGeometry[]; was: T.Vector3; go: T.Vector3; hair: Hair; feel: Feel; /** how far his eyes are shut, blinking apart */ lid: number }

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
    // the referee wears whatever nobody else on the pitch is in
    const near = (k: Kit): number => Math.min(...[a, b, gk[0]!, gk[1]!].map((q) => apart(k.body, q.body))), ref = REFS.reduce((p, q) => (near(p) > 150 || near(p) >= near(q) ? p : q));
    this.kits = Array.from({ length: N + OFFICIALS }, (_, i) => (i >= N ? ref : i % 11 === 0 ? gk[i ? 1 : 0]! : kits[i < 11 ? 0 : 1]!));
    this.men = this.kits.map((): Man => {
      const bones = new Bones(), [, sg, st] = sheet(1024, 512), worn = outfit(st), seen = visage(), hair = new Hair(bones), make = (g: T.BufferGeometry, m: T.Material): T.SkinnedMesh => { const x = new T.SkinnedMesh(g, m); x.bind(bones, new T.Matrix4()); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; x.matrixAutoUpdate = false; x.visible = false; if (g === fig.mesh.near) x.customDepthMaterial = hem; this.root.add(x); return x; };
      this.root.add(hair.mesh);
      return { bones, worn, hair, feel: seen.u, kit: make(fig.mesh.near, worn.m), head: make(fig.mesh.head, seen.m), shirt: [sg, st], who: '', heads: [], was: new T.Vector3(), go: new T.Vector3(), lid: 0 };
    });
  }

  /** Put this man in shirt i; 22 is the referee's, and the next two his assistants'. Does nothing if he is already in it. */
  dress(i: number, l: Likeness): void {
    const key = `${l.id}|${l.num}|${l.name}`, man = this.men[i]!;
    if (man.who === key) return;
    man.who = key;
    const k = this.kits[i]!, keeper = i % 11 === 0 && i < N, hash = [...l.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), u = man.worn.u, pal = u.pal!.value as T.Color[];
    paintShirt(man.shirt[0], k, l.num, l.name); man.shirt[1].needsUpdate = true;
    pal[PART.shirt]!.set(k.body); pal[PART.shorts]!.set(k.trim); pal[PART.sock]!.set(k.body); pal[PART.boot]!.set(i >= N ? BOOTS[3]! : BOOTS[hash % BOOTS.length]!); (u.trim!.value as T.Color).set(k.trim); (u.ink!.value as T.Color).set(k.ink); u.keeper!.value = keeper ? 1 : 0;
    // tall men tend to be leaner; after that it is how he was made
    const big = ((hash >>> 5) % 100) / 100 - (l.tall - 1.8) * 1.5, odd = (n: number): number => ((Math.imul(hash, 0x2c1b3c6d) >>> n) % 100) / 100 - 0.5; (u.bulk!.value as T.Vector4).set(-0.004 + big * 0.013 + odd(3) * 0.006, -0.003 + big * 0.008 + odd(9) * 0.01, -0.002 + big * 0.006 + odd(15) * 0.004, -0.002 + big * 0.007 + odd(21) * 0.008);
    const wear = (look: Look, px: Uint8ClampedArray | null): void => {
      if (man.who !== key) return;
      const skin = css(look.skin, 1.02), cut = style(look, px, hash), f = man.feel, pale = bright(look.skin) > 150 && bright(look.brow) > 45;
      pal[PART.bare]!.set(keeper ? k.body : skin); pal[PART.hand]!.set(keeper ? GLOVES[i % 3]! : skin);
      f.skin.value.set(skin); f.hair.value.set(css(look.hair)); f.brow.value.set(css(look.brow)); f.iris.value.set(IRIS[(hash >>> 4) % (pale ? IRIS.length : 3)]!); f.hairy.value.set(look.beard, 0.8 + ((hash >>> 9) % 100) / 180, 1 - look.curl);
      for (const g of man.heads) g.dispose(); this.fresh++;
      const own = this.fig.shape(build(hash, look)), line = ((hash >>> 13) % 100) / 100 * 0.012 - 0.005; f.scalp.value.set(1.757 + line, cut.long ? 1.592 : 1.612, look.cut === 'none' ? 0.5 : 1); f.cut.value.set(cut.temple, cut.fade);
      man.heads = HEADS.map((h, q) => crop(this.fig.mesh[h], own[q]!, look, cut, line)); man.head.geometry = man.heads[0]!;
      man.hair.wear(man.heads[1]!, css(look.hair, 1.3), look.cut === 'big', look.curl, cut.comb, cut.part); if (look.cut === 'none') man.hair.any = false;
    };
    wear(PLAIN[hash % PLAIN.length]!, null);
    if (l.face) { const img = new Image(); img.decoding = 'async'; img.onload = () => { if (man.who !== key) return; const [, g] = sheet(200, 240); g.drawImage(img, 0, 0, 200, 240); const px = g.getImageData(0, 0, 200, 240).data; wear(study(px, 200), px); }; img.src = l.face; }
  }

  /** Stand him where the body says. `blind` leaves his head off, for looking out of it; `big` is how tall he is on screen, in dots. */
  /** `show` is all of him, all but his head when we look out through his eyes, or none of him when he is in the way. */
  stand(i: number, b: Body, size: number, show: 'all' | 'eyes' | 'out', big: number, dt: number, time: number): void {
    const m = this.men[i]!; m.kit.visible = b.here && show !== 'out'; m.head.visible = b.here && show === 'all'; m.hair.mesh.visible = m.head.visible && this.strands && m.hair.any && big > 260;
    if (!b.here) return;
    m.bones.bendTo(b, size);
    const { near, mid, far } = this.fig.mesh, was = m.kit.geometry; m.kit.geometry = big > (was === near ? 300 : 330) ? near : big > (was === far ? 125 : 110) ? mid : far; m.head.geometry = m.heads[big > (m.head.geometry === m.heads[0] ? 560 : 620) ? 0 : big > (m.head.geometry === m.heads[2] ? 190 : 170) ? 1 : 2]!;
    // his shirt is always a moment behind him
    const u = m.worn.u, x = b.at[0]!, y = b.at[1]!, z = b.at[2]!;
    if (dt > 0) { AIM.set(x - m.was.x, y - m.was.y, z - m.was.z).divideScalar(dt); if (AIM.lengthSq() > 200) AIM.set(0, 0, 0); m.go.lerp(AIM, 1 - Math.exp(-dt * 9)); }
    m.was.set(x, y, z); const v = Math.hypot(m.go.x, m.go.z);
    (u.sway!.value as T.Vector3).copy(m.go).multiplyScalar(-0.0055).clampLength(0, 0.028); (u.flap!.value as T.Vector2).set((time * (5 + v * 1.6) + i * 2.1) % (Math.PI * 200), 0.0015 + Math.min(0.0065, v * 0.0009));
    // creases pull across him as his chest turns on his hips, and deepen as he bends
    const turn = b.chest[0] * b.pelvis[2] - b.chest[2] * b.pelvis[0], bent = Math.hypot(b.at[3]! - x, b.at[5]! - z) / size; (u.pull!.value as T.Vector3).set(clamp(turn * 1.3, -0.45, 0.45), Math.sin(time * 1.3 + i) * 0.004 + turn * 0.05, clamp(Math.abs(turn) * 0.9 + bent * 1.1, 0, 0.9));
    // what his face is doing
    const f = m.feel.feel.value, e = dt > 0 ? 1 - Math.exp(-dt * 11) : 1, [smile, open, shut, frown] = b.mien;
    f.x += (smile - f.x) * e; f.y += (open - f.y) * e; f.w += (frown - f.w) * e; m.lid += (shut - m.lid) * e;
    // he blinks when he likes, and now and then twice
    const turn_ = time * 0.31 + i * 0.381, nth = Math.floor(turn_), own = (k: number): number => { const q = Math.sin((nth + i * 31) * k) * 43758.5453; return q - Math.floor(q); }, at = (turn_ - nth - own(12.9) * 0.7) / 0.31, blink = Math.max(0, 1 - Math.abs(at - 0.08) / 0.08, own(78.2) > 0.8 ? 1 - Math.abs(at - 0.34) / 0.08 : 0);
    // his eyes are on the ball, and go ahead of his head; his lids come down with them
    const look = Math.floor(time * 0.9 + i * 0.37), dart = (k: number): number => { const q = Math.sin(look * k + i * 7.3) * 43758.5453; return q - Math.floor(q) - 0.5; }, g = m.feel.gaze.value, fast = dt > 0 ? 1 - Math.exp(-dt * 24) : 1;
    g.x += (b.eyes[0] + dart(12.9) * 0.14 - g.x) * fast; g.y += (b.eyes[1] + dart(78.2) * 0.06 - g.y) * fast;
    f.z = Math.max(blink, clamp(m.lid + clamp(-g.y, 0, 0.26) * 0.8, 0, 1));
  }
  close(): void { for (const m of this.men) { for (const g of m.heads) g.dispose(); m.hair.mesh.geometry.dispose(); m.bones.dispose(); } }
}
const AIM = new T.Vector3();
