/** The stadium at night: grass, goals, boards, stands, a crowd that gets up for a goal, and the lights. */
import * as T from 'three';
import { mergeGeometries as merge } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';
import { TURF } from './turf.ts';

const SKY = '#070b20', CY = H / 2;
export interface Club { name: string; colours: [string, string]; /** how many his ground holds */ seats?: number }

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); return c; };
const picture = (c: HTMLCanvasElement): T.CanvasTexture => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
/** The same crowd every time for the same match. */
const dice = (seed: number): (() => number) => { let s = (seed * 7919 + 13) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

/** A line round the pitch this far out, square at the sides and round at the corners. Each point knows which way is in. */
function around(out: number, step = 9): Array<{ x: number; z: number; nx: number; nz: number }> {
  const r = Math.max(0.01, out - 3), pts: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  for (const [cx, cz, a0] of [[W + 3, H + 3, 0], [-3, H + 3, 1], [-3, -3, 2], [W + 3, -3, 3]] as const) for (let i = 0; i <= step; i++) { const a = (a0 + i / step) * (Math.PI / 2); pts.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, nx: -Math.cos(a), nz: -Math.sin(a) }); }
  return pts;
}
const TURN = 10, NEAR = 0;
/** Which bits of the way round: a side from 0 (nearest the camera) to 3, or the corner that comes before it. */
type Bits = (side: number, corner: boolean) => boolean;
/** A wall, floor or roof round the ground, from one line to another. */
function band(o1: number, y1: number, o2: number, y2: number, u = 0, want: Bits = () => true): T.BufferGeometry {
  const a = around(o1), b = around(o2), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let s = 0;
  for (let i = 0; i <= a.length; i++) { const p = a[i % a.length]!, q = b[i % b.length]!, l = a[(i + 1) % a.length]!; pos.push(p.x, y1, p.z, q.x, y2, q.z); uv.push(s * u, 0, s * u, 1); s += Math.hypot(l.x - p.x, l.z - p.z); if (i && want(Math.floor((i - 1) / TURN), (i - 1) % TURN !== TURN - 1)) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
type Tier = [out: number, up: number, back: number, top: number];
/** What a ground of this size looks like: four low stands and floodlights on poles, a full bowl, or two tiers. */
export function plan(seats: number): { tiers: Tier[]; corners: boolean; back: number; roof: number; lip: number } {
  const FIRST = 8, UP = 1.3, ROW = 0.8, WIDE = 0.5;
  /** how far back a block has to go to seat this many, starting here */
  const deep = (from: number, n: number, corners: boolean): number => { let d = 0; while (n > 0 && d < 60) { d += ROW; n -= (2 * (W + H + 12) + (corners ? Math.PI * 2 * (from + d - 3) : 0)) / WIDE * 0.92; } return d; };
  const corners = seats > 24000;
  if (seats <= 34000) { const d = Math.max(5, deep(FIRST, seats, corners)), top = UP + d * 0.5; return { tiers: [[FIRST, UP, FIRST + d, top]], corners, back: FIRST + d, roof: top + 4.5, lip: FIRST + d * 0.35 }; }
  const d = deep(FIRST, seats * 0.45, true), t1 = UP + d * 0.48, s = FIRST + d + 0.6, e = deep(s, seats * 0.55, true), top = t1 + 2.6 + e * 0.68;
  return { tiers: [[FIRST, UP, FIRST + d, t1], [s, t1 + 2.6, s + e, top]], corners, back: s + e, roof: top + 6, lip: FIRST + d * 0.75 };
}

/**
 * Somebody in the crowd, in a space 64 by 128. Red is how bright his shirt is, green his skin and blue his hair, so each can be given any colour.
 * 0 to 3 are sitting, 4 to 6 up on their feet, and 7 is an empty seat.
 */
function fan(c: CanvasRenderingContext2D, k: number): void {
  const red = (v: number): string => `rgb(${v},0,0)`, green = (v: number): string => `rgb(0,${v},0)`, across = (x0: number, x1: number, f: (v: number) => string, hi: number, lo: number): CanvasGradient => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, f(lo)); g.addColorStop(0.35, f(hi)); g.addColorStop(1, f(lo * 0.8)); return g; };
  const limb = (pts: Array<[number, number]>, f: (v: number) => string, v: number, w: number): void => { c.lineCap = c.lineJoin = 'round'; for (const [ww, vv] of [[w, v * 0.55], [w * 0.55, v]] as const) { c.lineWidth = ww; c.strokeStyle = f(vv); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } };
  if (k === 7) { c.fillStyle = across(14, 50, red, 120, 80); c.beginPath(); c.roundRect(15, 84, 34, 44, 5); c.fill(); c.fillStyle = red(55); c.fillRect(15, 112, 34, 4); return; }
  const up = k > 3, lean = [0, -2, 2, 0, 0, 1, -1][k]!, hx = 32 + lean, long = k === 1 || k === 5, hood = k === 2;
  // the seat back behind him, then his chest and shoulders, darker towards his lap
  if (!up) { c.fillStyle = red(48); c.fillRect(11, 92, 42, 36); }
  if (long) { c.fillStyle = 'rgb(0,0,200)'; c.beginPath(); c.ellipse(hx, 42, 12.5, 17, 0, 0, 7); c.fill(); }
  c.fillStyle = across(12, 52, red, 255, 130); c.beginPath(); c.moveTo(15, 128); c.lineTo(13, 76); c.quadraticCurveTo(15, 61, 27 + lean * 0.5, 57); c.lineTo(37 + lean * 0.5, 57); c.quadraticCurveTo(49, 61, 51, 76); c.lineTo(49, 128); c.fill();
  const low = c.createLinearGradient(0, 80, 0, 128); low.addColorStop(0, 'rgba(0,0,0,0)'); low.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = low; c.fillRect(13, 80, 38, 48);
  // neck, in the shade of his chin
  c.fillStyle = green(120); c.fillRect(hx - 4, 48, 8, 11); if (hood) { c.strokeStyle = red(150); c.lineWidth = 5; c.beginPath(); c.arc(32, 55, 8, 0.1, Math.PI - 0.1); c.stroke(); }
  // head: lit from above, with eyes and a mouth that are no more than shadows
  const face = c.createRadialGradient(hx - 2, 36, 2, hx, 40, 15); face.addColorStop(0, green(255)); face.addColorStop(0.6, green(215)); face.addColorStop(1, green(110)); c.fillStyle = face; c.beginPath(); c.ellipse(hx, 40, 9, 12, 0, 0, 7); c.fill();
  c.fillStyle = green(120); c.fillRect(hx - 6, 38, 4, 2); c.fillRect(hx + 2, 38, 4, 2); c.fillRect(hx - 1, 41, 2, 4); if (up) { c.fillStyle = green(50); c.beginPath(); c.ellipse(hx, 47.5, 2.6, 2.2, 0, 0, 7); c.fill(); } else c.fillRect(hx - 3, 47, 6, 1.4);
  if (k === 3) { c.fillStyle = red(215); c.beginPath(); c.ellipse(hx, 33, 10, 8.5, 0, Math.PI, 0); c.fill(); c.fillStyle = red(120); c.fillRect(hx - 10, 31, 20, 3); } // a hat
  else { c.fillStyle = 'rgb(0,0,255)'; c.beginPath(); c.ellipse(hx, 35, 10, 9, 0, Math.PI, 0); c.quadraticCurveTo(hx + 4, 30, hx - 10, 35); c.fill(); }
  if (k === 0) { limb([[16, 72], [13, 94], [27, 104]], red, 200, 8); limb([[48, 72], [51, 94], [37, 104]], red, 150, 8); limb([[27, 105], [32, 107]], green, 200, 6); }
  if (k === 1) { limb([[16, 72], [14, 92], [40, 91]], red, 210, 8); limb([[48, 72], [50, 92], [26, 96]], red, 165, 8); }
  if (k === 2) { limb([[16, 72], [11, 98], [18, 116]], red, 195, 8); limb([[48, 72], [53, 98], [46, 116]], red, 145, 8); limb([[18, 117], [20, 121]], green, 190, 6); limb([[46, 117], [44, 121]], green, 150, 6); }
  if (k === 3) { limb([[16, 72], [13, 90], [27, 78]], red, 200, 8); limb([[48, 72], [51, 90], [37, 78]], red, 150, 8); limb([[29, 76], [33, 72]], green, 215, 7); }
  if (k === 4) { limb([[17, 68], [8, 48], [11, 30]], red, 215, 8); limb([[47, 68], [56, 48], [53, 30]], red, 165, 8); limb([[11, 28], [13, 12]], green, 220, 6); limb([[53, 28], [51, 12]], green, 180, 6); }
  if (k === 5) { limb([[17, 68], [8, 46], [10, 22]], red, 215, 8); limb([[47, 68], [56, 46], [54, 22]], red, 165, 8); c.fillStyle = across(6, 58, red, 255, 170); c.fillRect(6, 8, 52, 9); c.fillStyle = red(90); for (const x of [14, 28, 42]) c.fillRect(x, 8, 6, 9); limb([[10, 17], [10, 14]], green, 220, 6); limb([[54, 17], [54, 14]], green, 180, 6); } // a scarf held out
  if (k === 6) { limb([[17, 68], [9, 46], [14, 26]], red, 215, 8); limb([[14, 24], [15, 12]], green, 220, 7); limb([[47, 72], [53, 90], [38, 82]], red, 160, 8); limb([[37, 81], [35, 78]], green, 190, 7); }
}

const DEEP = 2.0, HIGH = 2.44, HALF = 3.66;
/** How far behind the line the net hangs at a given height. The ball is stopped here too: see motion.ts. */
const hang = (y: number): number => DEEP - 0.36 * y;
function net(): T.BufferGeometry {
  const sheets: T.BufferGeometry[] = [], sheet = (nu: number, nv: number, at: (u: number, v: number) => [number, number, number], su: number, sv: number): void => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); uv.push((i / nu) * su, (j / nv) * sv); if (i && j) { const o = j * (nu + 1) + i; idx.push(o, o - 1, o - nu - 2, o, o - nu - 2, o - nu - 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); sheets.push(g);
  };
  sheet(36, 12, (u, v) => [hang(v * HIGH), v * HIGH, (u - 0.5) * 2 * HALF], 60, 21);
  sheet(36, 5, (u, v) => [v * hang(HIGH), HIGH, (u - 0.5) * 2 * HALF], 60, 9);
  for (const s of [-1, 1]) sheet(8, 10, (u, v) => [u * hang(v * HIGH), v * HIGH, s * HALF], 15, 21);
  return merge(sheets);
}

export class Ground {
  readonly root = new T.Group();
  readonly sun: T.DirectionalLight;
  private crowd!: T.ShaderMaterial;
  private boards: T.Texture[] = [];
  private nets: Array<{ mesh: T.Mesh; rest: Float32Array; bent: boolean }> = [];
  private near = new T.Group(); private cover = new T.Group();

  constructor(home: Club, away: Club, seed: number, few: boolean) {
    const g = this.root;
    g.add(new T.HemisphereLight('#b9ccff', '#2f7049', 1.3));
    this.sun = new T.DirectionalLight('#f6f4ff', 2.9); this.sun.position.set(-30, 48, 26); g.add(this.sun, this.sun.target);
    for (const [x, z, c, p] of [[40, -30, '#8fe9ff', 1.5], [20, 40, '#ffb3e6', 0.5]] as const) { const l = new T.DirectionalLight(c, p); l.position.set(x, 26, z); g.add(l); }
    this.sky();
    this.grass();
    this.lines();
    this.goals();
    this.stands(home, away, seed, few);
    this.lamps(plan(home.seats ?? 28000));
  }

  private sky(): void {
    const dome = new T.Mesh(new T.SphereGeometry(330, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main(){ float h = clamp(p.y, 0., 1.); vec3 c = mix(vec3(.022,.008,.055), vec3(.003,.005,.022), smoothstep(0., .5, h)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    dome.position.set(W / 2, 0, CY); this.root.add(dome);
  }

  private grass(): void {
    const r = dice(5), blades = picture(canvas(256, 256, (c) => { c.fillStyle = '#8f8f8f'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = Math.floor(70 + (i / 9000) * 70 + r() * 75); c.strokeStyle = `rgba(${v},${v},${v},0.62)`; const x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 4, y - 2 - r() * 5); c.stroke(); } }));
    blades.wrapS = blades.wrapT = T.RepeatWrapping; blades.anisotropy = 8;
    const m = new T.MeshLambertMaterial({ map: blades, color: '#ffffff' });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vAt;\n${TURF}`).replace('#include <map_fragment>', `#include <map_fragment>
        // up close there is a finer nap to it
        float off = length(vViewPosition), nap = texture2D(map, vAt * 1.9).r, patchy = textureLod(map, vAt * .021, 0.).r - .5;
        diffuseColor.rgb = turfAt(vAt, patchy) * (mix(diffuseColor.r, nap, .8 * smoothstep(34., 6., off)) * 2.7 + .1) * lightAt(vAt);
        // a wet pitch under lights has a pale sheen to it
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))) * vec3(.95, 1.02, 1.12), diffuseColor.rgb, .78);`);
    };
    const p = new T.PlaneGeometry(W + 24, H + 24), uv = p.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 50, uv.getY(i) * 36);
    const mesh = new T.Mesh(p, m); mesh.rotation.x = -Math.PI / 2; mesh.position.set(W / 2, 0, CY); mesh.receiveShadow = true; this.root.add(mesh);
  }

  private lines(): void {
    const parts: T.BufferGeometry[] = [], w = 0.13, flat = (x0: number, z0: number, x1: number, z1: number): void => { const q = new T.PlaneGeometry(Math.abs(x1 - x0) + w, Math.abs(z1 - z0) + w); q.rotateX(-Math.PI / 2); q.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); parts.push(q); };
    const arc = (x: number, z: number, r: number, a: number, len: number): void => { const q = new T.RingGeometry(Math.max(0, r - w / 2), r + w / 2, Math.max(20, Math.ceil(len * r * 2.5)), 1, a, len); q.rotateX(-Math.PI / 2); q.translate(x, 0, z); parts.push(q); };
    const box = (x0: number, z0: number, x1: number, z1: number): void => { flat(x0, z0, x1, z0); flat(x0, z1, x1, z1); flat(x0, z0, x0, z1); flat(x1, z0, x1, z1); };
    box(0, 0, W, H); flat(W / 2, 0, W / 2, H); arc(W / 2, CY, 9.15, 0, Math.PI * 2); arc(W / 2, CY, 0.1, 0, Math.PI * 2);
    for (const e of [0, 1]) { const d = e ? -1 : 1, x = e ? W : 0; box(x, CY - 20.16, x + d * 16.5, CY + 20.16); box(x, CY - 9.16, x + d * 5.5, CY + 9.16); arc(x + d * 11, CY, 9.15, e ? Math.PI - 0.925 : -0.925, 1.85); arc(x + d * 11, CY, 0.1, 0, Math.PI * 2); arc(x, 0, 1, e ? Math.PI : Math.PI * 1.5, Math.PI / 2); arc(x, H, 1, e ? Math.PI / 2 : 0, Math.PI / 2); }
    const m = new T.Mesh(merge(parts.map((p) => { p.deleteAttribute('uv'); return p; })), new T.MeshLambertMaterial({ color: '#f4fff2', emissive: '#9fe8c0', emissiveIntensity: 0.16, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.y = 0.012; m.receiveShadow = true; this.root.add(m);
    // flags
    for (const x of [0, W]) for (const z of [0, H]) { const pole = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 1.5, 6), new T.MeshStandardMaterial({ color: '#f5f7ff' })); pole.position.set(x, 0.75, z); const f = new T.Mesh(new T.PlaneGeometry(0.42, 0.3), new T.MeshStandardMaterial({ color: '#ffd23f', side: T.DoubleSide, emissive: '#ffb300', emissiveIntensity: 0.25 })); f.position.set(x + 0.22, 1.33, z); pole.castShadow = true; this.root.add(pole, f); }
  }

  private goals(): void {
    const mesh = picture(canvas(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = 'rgba(236,246,255,0.95)'; c.lineWidth = 7; c.strokeRect(0, 0, 64, 64); })); mesh.wrapS = mesh.wrapT = T.RepeatWrapping; mesh.anisotropy = 8;
    const white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, emissive: '#bfe9ff', emissiveIntensity: 0.22 }), string = new T.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0.62, side: T.DoubleSide, depthWrite: false }), thin = new T.MeshStandardMaterial({ color: '#aeb9d8', roughness: 0.5 });
    const bar = (len: number, r: number, m: T.Material): T.Mesh => { const b = new T.Mesh(new T.CylinderGeometry(r, r, len, 12), m); b.castShadow = true; return b; };
    for (const e of [0, 1]) {
      const g = new T.Group(); g.position.set(e ? W : 0, 0, CY); if (!e) g.rotation.y = Math.PI;
      for (const s of [-1, 1]) { const p = bar(HIGH + 0.06, 0.06, white); p.position.set(0.02, (HIGH + 0.06) / 2, s * (HALF + 0.06)); g.add(p); const q = bar(Math.hypot(hang(0) - hang(HIGH), HIGH), 0.025, thin); q.position.set((hang(0) + hang(HIGH)) / 2, HIGH / 2, s * (HALF + 0.03)); q.rotation.z = Math.atan2(hang(0) - hang(HIGH), HIGH); g.add(q); }
      const top = bar(HALF * 2 + 0.24, 0.06, white); top.rotation.x = Math.PI / 2; top.position.set(0.02, HIGH + 0.06, 0); g.add(top);
      const n = new T.Mesh(net(), string); n.frustumCulled = false; g.add(n); this.root.add(g);
      this.nets.push({ mesh: n, rest: (n.geometry.attributes.position!.array as Float32Array).slice(), bent: false });
    }
  }

  /** The ball is in this net: push it out there, by so much. */
  bulge(right: boolean, y: number, z: number, by: number): void {
    const n = this.nets[right ? 1 : 0]!;
    if (!by && !n.bent) return;
    n.bent = by !== 0;
    const p = n.mesh.geometry.attributes.position!, a = p.array as Float32Array, lz = right ? z - CY : CY - z;
    for (let i = 0; i < a.length; i += 3) { const x = n.rest[i]!, h = n.rest[i + 1]!, w = n.rest[i + 2]!, d = (h - y) ** 2 + (w - lz) ** 2, k = by * (Math.exp(-d * 1.1) * 0.75 + Math.exp(-d * 0.16) * 0.25) * Math.min(1, x / 1.2); a[i] = x + k; a[i + 1] = h - k * 0.12; }
    p.needsUpdate = true;
  }

  private stands(home: Club, away: Club, seed: number, few: boolean): void {
    const g = this.root, concrete = new T.MeshLambertMaterial({ color: '#141b3c', side: T.DoubleSide }), dark = new T.MeshLambertMaterial({ color: '#0b1029', side: T.DoubleSide }), glow = (c: string): T.MeshBasicMaterial => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });
    const { tiers, corners, back, roof, lip } = plan(home.seats ?? 28000), last = tiers[tiers.length - 1]!, bits: Bits = (_, corner) => corners || !corner;
    const add = (b: T.BufferGeometry, m: T.Material, into: T.Group = g): void => { into.add(new T.Mesh(b, m)); };
    add(band(13, 0.03, 7.9, 0.03), dark); add(band(70, -0.25, 11, -0.2), dark); add(band(8, 0, 8, 1.3, 0, bits), concrete);
    for (const [o1, y1, o2, y2] of tiers) add(band(o1, y1, o2, y2, 0, bits), concrete);
    const cyan = glow('#2fb9cf'), pink = glow('#c9327f'), steel = new T.MeshLambertMaterial({ color: '#232c55' });
    add(band(back, 0, back, roof, 0, bits), dark);
    // the roof on this side is lifted off when the camera is above it
    const mine: Bits = (side, corner) => (side === NEAR || (side === 1 && corner)) && bits(side, corner), rest: Bits = (side, corner) => bits(side, corner) && !mine(side, corner);
    for (const [w, into] of [[mine, this.cover], [rest, g]] as const) { add(band(back, roof, lip, roof - 1.6, 0, w), dark, into); add(band(lip, roof - 2, lip, roof - 1.6, 0, w), cyan, into); }
    g.add(this.cover);
    add(band(7.95, 1.22, 7.95, 1.32, 0, bits), pink);
    if (tiers[1]) { const [o, y] = tiers[1]; add(band(o, tiers[0]![3], o, y), dark); add(band(o - 0.1, y - 0.08, o - 0.1, y + 0.08), cyan); }
    if (!corners) for (const [x, z, dx, dz] of [[-3, -3, 0, -1], [W + 3, -3, 0, -1], [-3, H + 3, 0, 1], [W + 3, H + 3, 0, 1], [-3, -3, -1, 0], [-3, H + 3, -1, 0], [W + 3, -3, 1, 0], [W + 3, H + 3, 1, 0]] as const) {
      // the end of a stand
      const [o1, y1, o2, y2] = last, at = (o: number, y: number): number[] => [x + dx * (o - 3), y, z + dz * (o - 3)], e = new T.BufferGeometry();
      e.setAttribute('position', new T.Float32BufferAttribute([...at(o1, 0), ...at(o1, y1), ...at(o2, y2), ...at(o2, 0)], 3)); e.setIndex([0, 1, 2, 0, 2, 3]); e.computeVertexNormals(); add(e, concrete);
      if (z < CY) for (const o of [o1 + (o2 - o1) * 0.45]) { const h = roof - 1.4, p = new T.CylinderGeometry(0.12, 0.12, h, 6); const [a, , c] = at(o, 0); p.translate(a!, h / 2, c!); add(p, steel); }
    }
    // moving boards: round the pitch and along the front of the upper tier
    const say = (text: string, fg: string, bg: string): T.Texture => { const t = picture(canvas(2048, 64, (c) => { c.fillStyle = bg; c.fillRect(0, 0, 2048, 64); c.fillStyle = fg; c.font = '800 46px "Archivo Variable", sans-serif'; c.textBaseline = 'middle'; const w = c.measureText(text).width, n = Math.max(1, Math.round(2048 / w)); c.save(); c.scale(2048 / (w * n), 1); for (let i = 0; i < n; i++) c.fillText(text, i * w, 34); c.restore(); })); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; this.boards.push(t); return t; };
    const line = `FERGIE TIME   ◆   ${home.name.toUpperCase()}   ◆   `;
    if (tiers[1]) { const [o, y] = tiers[1]; add(band(o - 0.05, y - 1.9, o - 0.05, y - 0.3, 1 / 58), new T.MeshBasicMaterial({ map: say(line, '#4f9fb4', '#0a1236'), side: T.DoubleSide })); }
    const low = new T.MeshBasicMaterial({ map: say(line, '#ffffff', '#15206a'), side: T.DoubleSide }), alt = new T.MeshBasicMaterial({ map: say(`${home.name.toUpperCase()}  v  ${away.name.toUpperCase()}   ◆   EVERY SECOND COUNTS   ◆   `, '#0b1026', '#3fe3d0'), side: T.DoubleSide });
    const board = (len: number, x: number, z: number, turn: number, m: T.Material, into: T.Group): void => { const p = new T.PlaneGeometry(len, 0.95), uv = p.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 30)); const b = new T.Mesh(p, m); b.position.set(x, 0.5, z); b.rotation.y = turn; into.add(b); const back = new T.Mesh(new T.BoxGeometry(len, 0.98, 0.1), dark); back.position.set(x - Math.sin(turn) * 0.07, 0.49, z - Math.cos(turn) * 0.07); back.rotation.y = turn; into.add(back); };
    board(W + 4, W / 2, -5, 0, low, g); board(H + 2, -5.6, CY, Math.PI / 2, alt, g); board(H + 2, W + 5.6, CY, -Math.PI / 2, alt, g); board(W + 4, W / 2, H + 5, Math.PI, low, this.near); g.add(this.near);

    // supporters: one flat picture each, sitting or up with his arms in the air. The shading is in the picture, so that they look round and cost nothing more
    const r = dice(seed), at: number[] = [], shirt: number[] = [], skin: number[] = [], more: number[] = [], tones = ['#f0c8a8', '#d9a47c', '#a8714a', '#6d4429', '#f4d3b8', '#c98f66'].map((c) => new T.Color(c)), paint = (c: string): T.Color => new T.Color(c);
    const hc = [home.colours[0], home.colours[0], '#2c376a', '#1b2347', '#232a4a', '#3a4468', home.colours[1], '#596699'].map(paint), ac = [away.colours[0], away.colours[0], '#2c376a', '#1b2347', '#3a4468', away.colours[1]].map(paint);
    for (const [o1, y1, o2, y2] of tiers) {
      const rows = Math.round((o2 - o1) / (few ? 1.25 : 0.95)), seat = few ? 1 : 0.68;
      for (let k = 0; k < rows; k++) {
        const o = o1 + 0.5 + ((o2 - o1 - 0.7) * k) / rows, y = y1 + ((y2 - y1) * (o - o1)) / (o2 - o1), ring = around(o);
        for (let i = 0; i < ring.length; i++) {
          if (!bits(0, i % TURN !== TURN - 1)) continue;
          const a = ring[i]!, b = ring[(i + 1) % ring.length]!, len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(len / seat);
          for (let j = 0; j < n; j++) {
            if (len > 30 && Math.abs(((j + 0.5) * seat) % 21) < 1) { r(); continue; } // the stairs
            const empty = r() < 0.1;
            const u = (j + (empty ? 0.5 : 0.2 + 0.6 * r())) / n, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, theirs = x > W + 4 && z < CY - 8, c = empty ? hc[0]! : (theirs ? ac : hc)[Math.floor(r() ** 1.15 * (theirs ? ac : hc).length)]!, s = tones[Math.floor(r() * tones.length)]!, d = 0.6 + 0.5 * r();
            at.push(x, y, z); shirt.push(c.r * d, c.g * d, c.b * d); skin.push(s.r * d, s.g * d, s.b * d); more.push(Math.atan2(a.nx + (b.nx - a.nx) * u, a.nz + (b.nz - a.nz) * u), r(), empty ? 2 : theirs ? 1 : 0);
          }
        }
      }
    }
    const people = new T.CanvasTexture(canvas(1024, 256, (c) => { for (let k = 0; k < 8; k++) { c.save(); c.beginPath(); c.rect(k * 128, 0, 128, 256); c.clip(); c.translate(k * 128, 0); c.scale(2, 2); fan(c, k); c.restore(); } })), quad = new T.PlaneGeometry(1, 1.55); quad.translate(0, 0.62, 0); people.anisotropy = 4;
    const geo = new T.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position!); geo.setAttribute('uv', quad.attributes.uv!);
    for (const [k, v] of [['at', at], ['shirt', shirt], ['skin', skin], ['more', more]] as const) geo.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(v), 3));
    geo.instanceCount = at.length / 3;
    this.crowd = new T.ShaderMaterial({
      uniforms: { who: { value: people }, time: { value: 0 }, joy: { value: new T.Vector2() } }, alphaTest: 0.5, side: T.DoubleSide,
      vertexShader: `attribute vec3 at, shirt, skin, more; uniform float time; uniform vec2 joy; varying vec2 vUv; varying vec3 vShirt, vSkin; varying float vDim;
        void main(){ vDim = mix(1.15, .55, smoothstep(2., 26., at.y)); float j = more.z > .5 ? joy.y : joy.x, lively = step(more.y, j * j * .8) * step(more.z, 1.5), beat = abs(sin(time * (4.2 + more.y * 2.4) + more.y * 40.));
          vec3 p = position; if (more.z < 1.5) p.x *= fract(more.y * 53.) > .5 ? 1. : -1.; p.y += lively * (.12 + beat * .22) + (1. - lively) * .012 * sin(time * (1. + more.y) + more.y * 50.); p.x += .015 * sin(time * (.7 + more.y) + more.y * 90.);
          if (more.z > 1.5) p.y = position.y; float c = cos(more.x), s = sin(more.x); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + at;
          if (distance(at, cameraPosition) < 13.) p = at;
          vUv = vec2((uv.x + (more.z > 1.5 ? 7. : lively > .5 ? 4. + floor(fract(more.y * 37.) * 3.) : floor(fract(more.y * 91.) * 4.))) / 8., uv.y); vShirt = shirt; vSkin = skin;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D who; varying vec2 vUv; varying vec3 vShirt, vSkin; varying float vDim;
        void main(){ vec4 t = texture2D(who, vUv); if (t.a < .45) discard; vec3 c = vShirt * t.r + vSkin * t.g + vec3(.02,.018,.02) * t.b; 
          // they sit in the dark: the colours are there, but the pitch is what is lit
          float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, .62) / (1. + l * 1.6); c = (c * vec3(.21,.23,.34) + vec3(.006,.008,.02)) * vDim; gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(geo, this.crowd); mesh.frustumCulled = false; g.add(mesh);
  }

  private lamps(at: ReturnType<typeof plan>): void {
    const soft = new T.CanvasTexture(canvas(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.12, 'rgba(235,246,255,0.75)'); q.addColorStop(0.4, 'rgba(150,200,255,0.16)'); q.addColorStop(1, 'rgba(120,170,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); }));
    const glare = new T.SpriteMaterial({ map: soft, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4, fog: false }), lamp = new T.MeshBasicMaterial({ color: new T.Color(3.2, 3.6, 4.4), fog: false }), bulbs: T.BufferGeometry[] = [];
    const shine = (x: number, y: number, z: number, big: number): void => { const s = new T.Sprite(glare); s.position.set(x, y, z); s.scale.setScalar(big); this.root.add(s); };
    if (at.corners) {
      const y = at.roof - 1.4, o = at.lip + 0.5, put = (x: number, z: number, long: boolean): void => { shine(x, y, z, 10); for (let i = -2; i <= 2; i++) { const b = new T.BoxGeometry(0.7, 0.5, 0.7); b.translate(x + (long ? i : 0), y - 0.4, z + (long ? 0 : i)); bulbs.push(b); } };
      for (let i = 0; i < 6; i++) put((W * (i + 0.5)) / 6, -o, true);
      for (let i = 0; i < 4; i++) { const z = (H * (i + 0.5)) / 4; put(-o, z, false); put(W + o, z, false); }
    } else {
      // a pole in each corner
      const steel: T.BufferGeometry[] = [], o = at.back * 0.72, top = at.roof + 15;
      for (const x of [-o, W + o]) for (const z of [-o, H + o]) {
        const turn = Math.atan2(W / 2 - x, CY - z), p = new T.CylinderGeometry(0.28, 0.55, top, 8); p.translate(x, top / 2, z); steel.push(p);
        const frame = new T.BoxGeometry(5.4, 3.6, 0.3); frame.rotateY(turn); frame.translate(x, top, z); steel.push(frame);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const b = new T.BoxGeometry(1, 0.8, 0.3); b.translate(-1.95 + i * 1.3, top - 1.15 + k * 1.15, 0.25); b.rotateY(turn); b.translate(x - 0, 0, z); bulbs.push(b); }
        shine(x + Math.sin(turn), top, z + Math.cos(turn), 11);
      }
      this.root.add(new T.Mesh(merge(steel), new T.MeshLambertMaterial({ color: '#39436f' })));
    }
    this.root.add(new T.Mesh(merge(bulbs), lamp));
  }

  /** `from` is where the camera is: anything between it and the pitch is left out. */
  update(time: number, joy: [number, number], from: T.Vector3): void {
    this.crowd.uniforms.time!.value = time % 1000; (this.crowd.uniforms.joy!.value as T.Vector2).set(clamp(joy[0], 0, 1), clamp(joy[1], 0, 1));
    this.boards.forEach((b, i) => { b.offset.x = (time * (i ? 0.02 : 0.008)) % 1; });
    this.near.visible = from.z < H + 5 || from.y > 3; this.cover.visible = from.z < H + 6;
  }
}
export { SKY };
