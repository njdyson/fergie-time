/** The stadium at night: grass, goals, boards, stands, a crowd that gets up for a goal, and the lights. */
import * as T from 'three';
import { mergeGeometries as merge } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';

const SKY = '#070b20', CY = H / 2;
export interface Club { name: string; colours: [string, string] }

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
/** A wall, floor or roof all the way round, from one line to another. */
function band(o1: number, y1: number, o2: number, y2: number, u = 0): T.BufferGeometry {
  const a = around(o1), b = around(o2), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let s = 0;
  for (let i = 0; i <= a.length; i++) { const p = a[i % a.length]!, q = b[i % b.length]!, l = a[(i + 1) % a.length]!; pos.push(p.x, y1, p.z, q.x, y2, q.z); uv.push(s * u, 0, s * u, 1); s += Math.hypot(l.x - p.x, l.z - p.z); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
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
  private near: T.Group = new T.Group();

  constructor(home: Club, away: Club, seed: number, few: boolean) {
    const g = this.root;
    g.add(new T.HemisphereLight('#b9ccff', '#1d5a34', 1.15));
    this.sun = new T.DirectionalLight('#f3f7ff', 2.5); this.sun.position.set(-30, 48, 26); g.add(this.sun, this.sun.target);
    for (const [x, z, c, p] of [[40, -30, '#8fe9ff', 0.9], [20, 40, '#ffb3e6', 0.35]] as const) { const l = new T.DirectionalLight(c, p); l.position.set(x, 26, z); g.add(l); }
    this.sky();
    this.grass();
    this.lines();
    this.goals();
    this.stands(home, away, seed, few);
    this.lamps(home);
  }

  private sky(): void {
    const dome = new T.Mesh(new T.SphereGeometry(330, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main(){ float h = clamp(p.y, 0., 1.); vec3 c = mix(vec3(.17,.07,.30), vec3(.02,.03,.11), smoothstep(0., .5, h)); gl_FragColor = vec4(c, 1.); }' }));
    dome.position.set(W / 2, 0, CY); this.root.add(dome);
  }

  private grass(): void {
    const r = dice(5), blades = picture(canvas(256, 256, (c) => { c.fillStyle = '#8f8f8f'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = Math.floor(105 + r() * 80); c.strokeStyle = `rgba(${v},${v},${v},0.5)`; const x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 4, y - 2 - r() * 5); c.stroke(); } }));
    blades.wrapS = blades.wrapT = T.RepeatWrapping; blades.anisotropy = 8;
    const m = new T.MeshStandardMaterial({ map: blades, color: '#ffffff', roughness: 0.95 });
    // mown one way and then the other, and brightest where the lights meet
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <map_fragment>', `#include <map_fragment>
        float on = step(0., vAt.x) * step(vAt.x, ${W}.) * step(0., vAt.y) * step(vAt.y, ${H}.);
        float row = smoothstep(-.06, .06, sin(vAt.x * ${(Math.PI / (W / 18)).toFixed(5)}));
        vec3 turf = mix(vec3(.022,.135,.030), vec3(.036,.19,.042), mix(.35, row, on));
        float far = length((vAt - vec2(${W / 2}, ${CY}.)) / vec2(64., 46.));
        diffuseColor.rgb = turf * (diffuseColor.r * 2.7 + .1) * mix(1.22, .72, smoothstep(.1, 1.15, far));`);
    };
    const p = new T.PlaneGeometry(W + 24, H + 24), uv = p.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 50, uv.getY(i) * 36);
    const mesh = new T.Mesh(p, m); mesh.rotation.x = -Math.PI / 2; mesh.position.set(W / 2, 0, CY); mesh.receiveShadow = true; this.root.add(mesh);
  }

  private lines(): void {
    const parts: T.BufferGeometry[] = [], w = 0.13, flat = (x0: number, z0: number, x1: number, z1: number): void => { const q = new T.PlaneGeometry(Math.abs(x1 - x0) + w, Math.abs(z1 - z0) + w); q.rotateX(-Math.PI / 2); q.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); parts.push(q); };
    const arc = (x: number, z: number, r: number, a: number, len: number): void => { const q = new T.RingGeometry(Math.max(0, r - w / 2), r + w / 2, Math.max(8, Math.ceil(len * r * 2.5)), 1, a, len); q.rotateX(-Math.PI / 2); q.translate(x, 0, z); parts.push(q); };
    const box = (x0: number, z0: number, x1: number, z1: number): void => { flat(x0, z0, x1, z0); flat(x0, z1, x1, z1); flat(x0, z0, x0, z1); flat(x1, z0, x1, z1); };
    box(0, 0, W, H); flat(W / 2, 0, W / 2, H); arc(W / 2, CY, 9.15, 0, Math.PI * 2); arc(W / 2, CY, 0.1, 0, Math.PI * 2);
    for (const e of [0, 1]) { const d = e ? -1 : 1, x = e ? W : 0; box(x, CY - 20.16, x + d * 16.5, CY + 20.16); box(x, CY - 9.16, x + d * 5.5, CY + 9.16); arc(x + d * 11, CY, 9.15, e ? Math.PI - 0.925 : -0.925, 1.85); arc(x + d * 11, CY, 0.1, 0, Math.PI * 2); arc(x, 0, 1, e ? Math.PI : Math.PI * 1.5, Math.PI / 2); arc(x, H, 1, e ? Math.PI / 2 : 0, Math.PI / 2); }
    const m = new T.Mesh(merge(parts.map((p) => { p.deleteAttribute('uv'); return p; })), new T.MeshStandardMaterial({ color: '#f4fff2', emissive: '#9fe8c0', emissiveIntensity: 0.16, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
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
    const g = this.root, concrete = new T.MeshStandardMaterial({ color: '#141b3c', roughness: 0.95, side: T.DoubleSide }), dark = new T.MeshStandardMaterial({ color: '#0b1029', roughness: 1, side: T.DoubleSide }), glow = (c: string): T.MeshBasicMaterial => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });
    const tiers: Array<[number, number, number, number]> = [[8, 1.3, 23, 9.2], [23.6, 11.8, 42, 25.5]];
    g.add(new T.Mesh(band(11.9, 0.001, 7.9, 0.002), dark), new T.Mesh(band(8, 0, 8, 1.3), concrete));
    for (const [o1, y1, o2, y2] of tiers) { const m = new T.Mesh(band(o1, y1, o2, y2), concrete); g.add(m); }
    g.add(new T.Mesh(band(42, 25.5, 42, 34), dark), new T.Mesh(band(42, 34, 21, 31), dark), new T.Mesh(band(23.6, 9.2, 23.6, 11.8), dark));
    // neon along the edge of each tier and the roof
    const cyan = glow('#39e6ff'), pink = glow('#ff3fa4');
    g.add(new T.Mesh(band(20.95, 30.7, 20.95, 31.15), cyan), new T.Mesh(band(7.95, 1.22, 7.95, 1.34), pink), new T.Mesh(band(23.5, 11.72, 23.5, 11.9), cyan));
    // moving boards: round the pitch and along the front of the upper tier
    const say = (text: string, fg: string, bg: string): T.Texture => { const t = picture(canvas(2048, 64, (c) => { c.fillStyle = bg; c.fillRect(0, 0, 2048, 64); c.fillStyle = fg; c.font = '800 46px "Archivo Variable", sans-serif'; c.textBaseline = 'middle'; const w = c.measureText(text).width, n = Math.max(1, Math.round(2048 / w)); c.save(); c.scale(2048 / (w * n), 1); for (let i = 0; i < n; i++) c.fillText(text, i * w, 34); c.restore(); })); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; this.boards.push(t); return t; };
    const line = `FERGIE TIME   ◆   ${home.name.toUpperCase()}   ◆   `;
    g.add(new T.Mesh(band(23.55, 9.6, 23.55, 11.4, 1 / 58), new T.MeshBasicMaterial({ map: say(line, '#8df2ff', '#0a1440'), side: T.DoubleSide })));
    const low = new T.MeshBasicMaterial({ map: say(line, '#ffffff', '#15206a'), side: T.DoubleSide }), alt = new T.MeshBasicMaterial({ map: say(`${home.name.toUpperCase()}  v  ${away.name.toUpperCase()}   ◆   EVERY SECOND COUNTS   ◆   `, '#0b1026', '#3fe3d0'), side: T.DoubleSide });
    const board = (len: number, x: number, z: number, turn: number, m: T.Material, into: T.Group): void => { const p = new T.PlaneGeometry(len, 0.95), uv = p.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 30)); const b = new T.Mesh(p, m); b.position.set(x, 0.5, z); b.rotation.y = turn; into.add(b); const back = new T.Mesh(new T.BoxGeometry(len, 0.98, 0.1), dark); back.position.set(x - Math.sin(turn) * 0.07, 0.49, z - Math.cos(turn) * 0.07); back.rotation.y = turn; into.add(back); };
    board(W + 4, W / 2, -5, 0, low, g); board(H + 2, -5.6, CY, Math.PI / 2, alt, g); board(H + 2, W + 5.6, CY, -Math.PI / 2, alt, g); board(W + 4, W / 2, H + 5, Math.PI, low, this.near); g.add(this.near);

    // supporters: one flat picture each, sitting or with his arms in the air
    const r = dice(seed), at: number[] = [], shirt: number[] = [], skin: number[] = [], more: number[] = [], tones = ['#f0c8a8', '#d9a47c', '#a8714a', '#6d4429', '#f4d3b8', '#c98f66'].map((c) => new T.Color(c)), paint = (c: string): T.Color => new T.Color(c);
    const hc = [home.colours[0], home.colours[0], home.colours[0], home.colours[1], '#2c376a', '#1b2347', '#596699', '#cfd8f2'].map(paint), ac = [away.colours[0], away.colours[0], away.colours[0], away.colours[1], '#2c376a', '#cfd8f2'].map(paint);
    for (const [o1, y1, o2, y2] of tiers) {
      const rows = Math.round((o2 - o1) / (few ? 1.25 : 0.95)), seat = few ? 1 : 0.68;
      for (let k = 0; k < rows; k++) {
        const o = o1 + 0.5 + ((o2 - o1 - 0.7) * k) / rows, y = y1 + ((y2 - y1) * (o - o1)) / (o2 - o1), ring = around(o);
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]!, b = ring[(i + 1) % ring.length]!, len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(len / seat);
          for (let j = 0; j < n; j++) {
            if (r() < 0.07 || (len > 30 && Math.abs(((j + 0.5) * seat) % 21) < 1)) continue; // empty seats, and the stairs
            const u = (j + 0.2 + 0.6 * r()) / n, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, theirs = x > W + 4 && z < CY - 8, c = (theirs ? ac : hc)[Math.floor(r() ** 1.15 * (theirs ? ac : hc).length)]!, s = tones[Math.floor(r() * tones.length)]!, d = 0.6 + 0.5 * r();
            at.push(x, y, z); shirt.push(c.r * d, c.g * d, c.b * d); skin.push(s.r * d, s.g * d, s.b * d); more.push(Math.atan2(a.nx + (b.nx - a.nx) * u, a.nz + (b.nz - a.nz) * u), r(), theirs ? 1 : 0);
          }
        }
      }
    }
    const body = (c: CanvasRenderingContext2D, x: number, up: boolean): void => {
      // red is shirt, green is skin, blue is hair
      c.fillStyle = '#f00'; c.beginPath(); c.moveTo(x + 14, 128); c.lineTo(x + 12, 74); c.quadraticCurveTo(x + 14, 58, x + 32, 56); c.quadraticCurveTo(x + 50, 58, x + 52, 74); c.lineTo(x + 50, 128); c.fill();
      c.lineWidth = 8; c.lineCap = 'round';
      if (up) { c.strokeStyle = '#f00'; c.beginPath(); c.moveTo(x + 16, 66); c.lineTo(x + 9, 38); c.moveTo(x + 48, 66); c.lineTo(x + 55, 38); c.stroke(); c.strokeStyle = '#0f0'; c.beginPath(); c.moveTo(x + 9, 36); c.lineTo(x + 12, 12); c.moveTo(x + 55, 36); c.lineTo(x + 52, 12); c.stroke(); }
      c.fillStyle = '#0f0'; c.beginPath(); c.ellipse(x + 32, 40, 10, 13, 0, 0, 7); c.fill(); c.fillRect(x + 28, 48, 8, 11); c.fillStyle = '#00f'; c.beginPath(); c.ellipse(x + 32, 33, 11, 9, 0, Math.PI, 0); c.fill();
    };
    const people = new T.CanvasTexture(canvas(128, 128, (c) => { body(c, 0, false); body(c, 64, true); })), quad = new T.PlaneGeometry(1, 1.55); quad.translate(0, 0.62, 0);
    const geo = new T.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position!); geo.setAttribute('uv', quad.attributes.uv!);
    for (const [k, v] of [['at', at], ['shirt', shirt], ['skin', skin], ['more', more]] as const) geo.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(v), 3));
    geo.instanceCount = at.length / 3;
    this.crowd = new T.ShaderMaterial({
      uniforms: { who: { value: people }, time: { value: 0 }, joy: { value: new T.Vector2() } }, alphaTest: 0.5, side: T.DoubleSide,
      vertexShader: `attribute vec3 at, shirt, skin, more; uniform float time; uniform vec2 joy; varying vec2 vUv; varying vec3 vShirt, vSkin; varying float vSpark;
        void main(){ float j = more.z > .5 ? joy.y : joy.x, lively = step(more.y, j * .92), beat = abs(sin(time * (4.2 + more.y * 2.4) + more.y * 40.));
          vec3 p = position; p.y += lively * (.16 + beat * .34) + (1. - lively) * .035 * sin(time * (1. + more.y) + more.y * 50.); p.x += .04 * sin(time * (.7 + more.y) + more.y * 90.);
          float c = cos(more.x), s = sin(more.x); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + at;
          if (distance(at, cameraPosition) < 13.) p = at;
          vUv = vec2(uv.x * .5 + lively * .5, uv.y); vShirt = shirt; vSkin = skin; vSpark = step(.985, fract(more.y * 91.7)) * step(.985, sin(time * (1.1 + more.y * 3.) + more.y * 300.));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D who; varying vec2 vUv; varying vec3 vShirt, vSkin; varying float vSpark;
        void main(){ vec4 t = texture2D(who, vUv); if (t.a < .45) discard; vec3 c = vShirt * t.r + vSkin * t.g + vec3(.02,.018,.02) * t.b; c = c * vec3(.36,.40,.62) + vSpark * 1.6; gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(geo, this.crowd); mesh.frustumCulled = false; g.add(mesh);
  }

  private lamps(home: Club): void {
    const soft = new T.CanvasTexture(canvas(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.12, 'rgba(235,246,255,0.75)'); q.addColorStop(0.4, 'rgba(150,200,255,0.16)'); q.addColorStop(1, 'rgba(120,170,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); }));
    const glare = new T.SpriteMaterial({ map: soft, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), lamp = new T.MeshBasicMaterial({ color: '#ffffff' }), bulbs: T.BufferGeometry[] = [];
    const put = (x: number, z: number): void => { const s = new T.Sprite(glare); s.position.set(x, 31.4, z); s.scale.setScalar(13); this.root.add(s); for (let i = -2; i <= 2; i++) { const b = new T.BoxGeometry(0.7, 0.5, 0.7); b.translate(x + (z < 0 || z > H ? i : 0), 31, z + (z < 0 || z > H ? 0 : i)); bulbs.push(b); } };
    for (let i = 0; i < 6; i++) { const x = (W * (i + 0.5)) / 6; put(x, -20.5); put(x, H + 20.5); }
    for (let i = 0; i < 4; i++) { const z = (H * (i + 0.5)) / 4; put(-20.5, z); put(W + 20.5, z); }
    this.root.add(new T.Mesh(merge(bulbs), lamp));
    void home;
  }

  /** `from` is where the camera is: anything between it and the pitch is left out. */
  update(time: number, joy: [number, number], from: T.Vector3): void {
    this.crowd.uniforms.time!.value = time % 1000; (this.crowd.uniforms.joy!.value as T.Vector2).set(clamp(joy[0], 0, 1), clamp(joy[1], 0, 1));
    this.boards.forEach((b, i) => { b.offset.x = (time * (i ? 0.02 : 0.008)) % 1; });
    this.near.visible = from.z < H + 5 || from.y > 3;
  }
}
export { SKY };
