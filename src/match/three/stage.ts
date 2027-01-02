/**
 * The match in three dimensions. Shows any tick of any passage it is given,
 * from whichever camera is asked for, and knows nothing about the page.
 * It is loaded only when somebody asks for 3D, because the library is large.
 */
import * as T from 'three';
import { clamp, FULL_H as H, FULL_W as W } from '../../engine/pitch.ts';
import { manAt, type Passage } from '../film.ts';
import type { Kit } from '../pitchview.ts';
import { J, makeBody, pose } from './body.ts';
import { figure, type Figure } from './figure.ts';
import { Ground, SKY, type Club } from './ground.ts';
import { Lens } from './lens.ts';
import { Men, type Likeness } from './men.ts';
import { Flag } from './flags.ts';
import { CLOSE, Motion, OFFICIALS, REF, type Where } from './motion.ts';
import { Chip, Pace, STEPS } from './pace.ts';
import { Shade } from './shade.ts';
import { Turf } from './turf.ts';

export type Camera = 'auto' | 'tv' | 'goal' | 'close' | 'eyes' | 'replay' | 'reverse';
export type { Likeness };
const N = 22, CY = H / 2;

export interface About { kits: [Kit, Kit]; home: Club; away: Club; seed: number; /** his portrait, height and better foot */ who: (id: string, num: number, name: string) => Likeness }
export class Stage {
  static async open(cv: HTMLCanvasElement, about: About): Promise<Stage> { return new Stage(cv, await figure(), about); }
  private gl: T.WebGLRenderer;
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera(30, 1.6, 0.08, 700);
  private ground: Ground;
  private men: Men;
  private shade = new Shade(ALL);
  private turf: Turf;
  private lens: Lens; private soft = 0;
  private ball: T.Mesh;
  private ring: T.Mesh;
  private trail: T.Mesh;
  private tag: T.Sprite; private tagged = '';
  private bodies = Array.from({ length: ALL }, makeBody);
  private flags = [new Flag(['#ffe14a', '#ff3b30']), new Flag(['#ffe14a', '#ff3b30'])];
  private likes: Likeness[] = [];
  private motion: Motion | null = null;
  private film: Passage | null = null;
  private eye = new T.Vector3(W / 2, 20, H + 26); private aim = new T.Vector3(W / 2, 0, CY); private fov = 30;
  private shot = ''; private lastT = -1; private clock = 0;
  private cv: HTMLCanvasElement;
  private pace: Pace; private chip: Chip; private still = 0; private last = '';
  private seed: number;
  private who: (id: string, num: number, name: string) => Likeness;

  /** Use `open`: a stage cannot be set without its players. */
  constructor(cv: HTMLCanvasElement, fig: Figure, about: About) {
    this.cv = cv; this.who = about.who; this.seed = about.seed;
    const phone = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.gl = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
    const g2 = this.gl.getContext() as WebGL2RenderingContext; this.lens = new Lens(!!g2.getExtension('EXT_color_buffer_float')); this.chip = new Chip(g2); this.pace = new Pace(Pace.remembered(phone ? 3 : 2));
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFShadowMap; this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.12;
    this.scene.background = new T.Color(SKY); this.scene.fog = new T.Fog('#0d1236', 90, 330);
    this.ground = new Ground(about.home, about.away, about.seed, phone); this.scene.add(this.ground.root);
    const s = this.ground.sun; s.castShadow = true; s.shadow.mapSize.setScalar(phone ? 1024 : 2048); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.06; s.shadow.radius = 3; s.shadow.camera.near = 5; s.shadow.camera.far = 130;
    this.men = new Men(about.kits, fig); this.turf = new Turf(phone); this.scene.add(...this.flags.map((f) => f.root), this.men.root, this.shade.mesh, this.turf.mesh);
    this.ball = new T.Mesh(new T.SphereGeometry(0.125, 24, 18), new T.MeshStandardMaterial({ map: leather(), roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.1 })); this.ball.castShadow = true; this.scene.add(this.ball);
    this.ring = new T.Mesh(new T.RingGeometry(0.5, 0.58, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.scene.add(this.ring);
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(TRAIL * 6), 3)); tg.setAttribute('k', new T.BufferAttribute(new Float32Array(TRAIL * 2).map((_, i) => 1 - Math.floor(i / 2) / (TRAIL - 1)), 1)); tg.setAttribute('side', new T.BufferAttribute(new Float32Array(TRAIL * 2).map((_, i) => (i % 2 ? -1 : 1)), 1)); tg.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
    this.trail = new T.Mesh(tg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { on: { value: 0 } }, vertexShader: 'attribute float k, side; varying float f, edge, far; void main(){ f = k; edge = side; vec4 p = modelViewMatrix * vec4(position, 1.); far = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: // soft at the sides, and gone by the time it would be across somebody's face
      'uniform float on; varying float f, edge, far; void main(){ gl_FragColor = vec4(vec3(.55,.9,1.) * f * f * on * (1. - edge * edge) * 1.3 * smoothstep(5., 16., far), 1.); }' })); this.trail.frustumCulled = false; this.scene.add(this.trail);
    this.tag = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false, sizeAttenuation: false })); this.tag.renderOrder = 5; this.scene.add(this.tag);
  }

  private show(p: Passage): void {
    this.film = p; this.motion = new Motion(p); this.shot = ''; this.lastT = -1;
    this.dress(p.a);
  }
  /** Everybody in his own shirt. Substitutes change who is who. */
  private dress(t: number): void {
    for (let i = 0; i < N; i++) {
      const [num, name, id] = manAt(this.film!, t, i);
      if (this.likes[i]?.id === id && this.likes[i]?.num === num) continue;
      const l = this.who(id, num, name); this.likes[i] = l; this.men.dress(i, l);
    }
    if (!this.likes[N]) for (let n = 0; n < OFFICIALS; n++) this.men.dress(N + n, (this.likes[N + n] = { id: `ref${this.seed}${n ? `line${n}` : ''}`, num: 0, name: '', face: '', tall: [1.8, 1.77, 1.84][n]!, foot: 1 }));
    this.motion!.feet = this.likes.map((l) => l.foot);
  }

  /** The man these eyes belong to: the one asked for, or whoever matters most. */
  private star(t: number, focus: number): number {
    if (focus >= 0) return focus;
    const p = this.film!, m = this.motion!, g = p.goals.find((x) => x.t >= t - 62) ?? p.goals[p.goals.length - 1];
    if (g) return m.party(g.t)!.hero;
    const o = m.owner(t); if (o >= 0) this.held = o;
    return this.held;
  }
  private held = 9;

  /** `dt` is real seconds since the last picture; `focus` the man being followed, or -1. */
  draw(p: Passage, t: number, dt: number, view: Camera, focus: number): void {
    if (p !== this.film) this.show(p);
    const m = this.motion!, cw = this.cv.clientWidth, ch = this.cv.clientHeight;
    if (!cw || !ch) return;
    // nothing has moved for a moment: one picture with everything in it, and then a rest
    const same = `${t}|${view}|${focus}|${cw}|${ch}|${this.men.fresh}`; this.still = same === this.last && p === this.film ? this.still + dt : 0; this.last = same;
    if (this.still > 0.9) { if (this.rested) return; this.rested = true; } else this.rested = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1), full = (cw * ch * dpr * dpr) / 1e6, chip = this.chip.read(); if (!this.still) this.pace.tick(dt, chip, full);
    const fine = this.rested ? STEPS[0]! : STEPS[this.pace.step]!, scale = Math.min(1, Math.sqrt(fine.dots / full)); this.men.strands = fine.fine; this.ground.sun.castShadow = fine.fine; this.sharp = scale;
    const size = this.gl.getSize(SIZE);
    if (size.x !== cw || size.y !== ch || Math.abs(this.gl.getPixelRatio() - dpr) > 0.01) { this.gl.setPixelRatio(dpr); this.gl.setSize(cw, ch, false); this.cam.aspect = cw / ch; }
    this.clock += dt; this.dress(t);

    const star = this.star(t, focus), eyes = view === 'eyes', party = m.party(t), cut = Math.abs(t - this.lastT) > 12 || this.lastT < 0;
    for (let i = 0; i < ALL; i++) { const l = this.likes[i]!; pose(m, i >= N ? REF + i - N : i, t, l.tall, hash(l.id), this.bodies[i]!); const a = this.bodies[i]!.at, far = Math.hypot(a[0]! - this.cam.position.x, a[1]! - this.cam.position.y, a[2]! - this.cam.position.z); this.men.stand(i, this.bodies[i]!, l.tall / 1.8, this.near(i, far) ? 'out' : eyes && i === star ? 'eyes' : 'all', (ch * dpr * scale * 1.8) / (far * 2 * Math.tan((this.cam.fov * Math.PI) / 360)), cut ? 0 : dt, this.clock); this.shade.lay(i, this.bodies[i]!, l.tall / 1.8); }

    this.flags.forEach((f, n) => { const b = this.bodies[N + 1 + n]!; f.hold(b, Math.hypot(b.at[0]! - this.cam.position.x, b.at[2]! - this.cam.position.z) > 1.5, cut ? 0 : dt, this.clock); });

    // the ball: in somebody's hands, or where the tape has it
    const b = m.ball(t, BALL), h = this.holding(t);
    if (h) { const a = this.bodies[h.i]!.held; b[0] += (a[0] - b[0]) * h.k; b[1] += (a[2] - b[1]) * h.k; b[2] += (a[1] - 0.125 - b[2]) * h.k; }
    const was = m.ball(Math.max(p.a, t - 0.4), PAST), dx = b[0] - was[0], dy = b[1] - was[1], gone = Math.hypot(dx, dy);
    this.ball.position.set(b[0], b[2] + 0.125, b[1]);
    if (!cut && gone > 0.002 && gone < 2) { const roll = Math.hypot(b[0] - this.at.x, b[1] - this.at.z) / 0.125; this.ball.rotateOnWorldAxis(AXIS.set(dy / gone, 0, -dx / gone), Math.min(roll, 1.1)); }
    this.at.copy(this.ball.position);
    this.shade.lay(ALL, null, 1, this.ball.position); this.shade.done();
    this.streak(m, t, h ? 0 : clamp((gone / 0.04 - 13) / 9, 0, 1));
    this.net(t);

    // who has it
    const own = focus >= 0 ? focus : m.owner(t), ob = own >= 0 ? this.bodies[own]! : null, clear = (view === 'tv' || view === 'auto' || view === 'goal') && !party;
    this.ring.visible = !!ob?.here && clear; this.tag.visible = this.ring.visible;
    if (ob?.here && clear) { this.ring.position.set(ob.at[0]!, 0.02, ob.at[2]!); this.label(this.likes[own]!.name); this.tag.position.set(ob.at[J.head * 3]!, ob.at[J.head * 3 + 1]! + 0.42, ob.at[J.head * 3 + 2]!); const k = this.fov / 30, s = 0.017 * k * (cw < 700 ? 1.5 : 1); this.tag.scale.set(s * this.wide, s, 1); }

    this.look(p, t, dt, view, star, b, cut);
    const s = this.ground.sun, f = this.aim, box = view === 'tv' || view === 'auto' || view === 'goal' || view === 'replay' || view === 'reverse' ? 34 : 20; s.target.position.set(clamp(f.x, 0, W), 0, clamp(f.z, 0, H)); s.position.set(s.target.position.x - 24, 46, s.target.position.z + 20);
    if (s.shadow.camera.right !== box) { Object.assign(s.shadow.camera, { left: -box, right: box, top: box, bottom: -box }); s.shadow.camera.updateProjectionMatrix(); }
    const buzz = party ? clamp((t - party.t) / 5, 0, 1) : 0, hope = this.hope(t, b); const joy: [number, number] = [hope[0], hope[1]]; if (party) { joy[party.side] = buzz; joy[1 - party.side] = 0; }
    this.ground.update(this.clock, joy, this.cam.position);
    if (fine.frills) this.turf.grow(this.eye, this.aim); else this.turf.mesh.visible = false;
    this.chip.start(); this.lens.draw(this.gl, this.scene, this.cam, Math.max(1.5, this.eye.distanceTo(this.aim)), fine.frills ? this.soft : 0, this.clock, scale); this.chip.stop();
    this.lastT = t;
  }
  private rested = false; private sharp = 1;
  /** How it is getting on, for whoever wants to know: `sharp` is how much of the page's own sharpness it is drawn at, 0 to 1. */
  get state(): { ms: number; chip: number; sharp: number; frills: boolean; fine: boolean; resting: boolean } { const d = this.rested ? STEPS[0]! : STEPS[this.pace.step]!; return { ms: this.pace.ms, chip: this.pace.chip, sharp: this.sharp, frills: d.frills, fine: d.fine, resting: this.rested }; }
  private at = new T.Vector3();
  /** Somebody who has wandered right in front of a camera that is watching somebody else. */
  private near(i: number, far: number): boolean { return (this.shot === 'team' || this.shot === 'hero' || this.shot === 'beaten') && far < 3 && this.subject !== i; }
  private subject = -1;

  /** Both ends get to their feet as their side closes in. */
  private hope(t: number, b: [number, number, number]): [number, number] {
    const { tape } = this.film!, k = clamp(Math.floor(t), 1, tape.n), s = tape.poss(k), right = tape.homeRight(k) === (s === 0), x = right ? b[0] : W - b[0], near = clamp((x - 76) / 24, 0, 1) * 0.5;
    return s === 0 ? [near, 0] : [0, near];
  }
  private holding(t: number): { i: number; k: number } | null {
    const m = this.motion!, i = m.hands(t); if (i >= 0) { const out = m.moves(i, t).find((v) => v.punt && v.t > t - 2 && v.t < t + 4); return out ? (t < out.t ? { i, k: clamp((out.t - t - 0.6) / 2.6, 0, 1) } : null) : { i, k: 1 }; }
    for (let j = 0; j < N; j++) { const v = m.move(j, t); if (v?.kind === 'throw' && t <= v.t) return { i: j, k: clamp((t - Math.max(v.from + 4, v.t - 149)) / 3, 0, 1) }; }
    return null;
  }
  /** A goal goes into the net, and the net feels it. */
  private net(t: number): void {
    const g = this.film!.goals.find((x) => t >= x.t - 1 && t < x.t + 62), m = this.motion!;
    for (const right of [false, true]) {
      let by = 0, y = 0, z = 0;
      if (g) for (let k = g.t - 1; k < g.t + 14; k++) { const q = m.ball(k, PAST), deep = q[0] > W / 2 ? q[0] - W : -q[0]; if (deep > 1.85 - 0.3 * q[2] - 0.12) { if ((q[0] > W / 2) === right && t >= k) { const s = (t - k) / 10; by = 0.62 * Math.exp(-s * 2.6) * Math.cos(s * 8) * Math.min(1, s / 0.07 + 0.25); y = q[2]; z = q[1]; } break; } }
      this.ground.bulge(right, y, z, by);
    }
  }
  private streak(m: Motion, t: number, on: number): void {
    const u = this.trail.material as T.ShaderMaterial; u.uniforms.on!.value = on * 0.5; this.trail.visible = on > 0.02; if (!this.trail.visible) return;
    const a = this.trail.geometry.attributes.position!.array as Float32Array;
    for (let i = 0; i < TRAIL; i++) { const q = m.ball(Math.max(this.film!.a, t - i * 0.22), PAST); P.set(q[0], q[2] + 0.125, q[1]); D.copy(this.cam.position).sub(P); const w = 0.075 * (1 - i / TRAIL); const n = m.ball(Math.max(this.film!.a, t - i * 0.22 - 0.1), PAST); AXIS.set(P.x - n[0], P.y - n[2] - 0.125, P.z - n[1]).cross(D); if (AXIS.lengthSq() > 1e-9) AXIS.normalize(); a.set([P.x + AXIS.x * w, P.y + AXIS.y * w, P.z + AXIS.z * w, P.x - AXIS.x * w, P.y - AXIS.y * w, P.z - AXIS.z * w], i * 6); }
    this.trail.geometry.attributes.position!.needsUpdate = true;
  }
  private wide = 4;
  private label(name: string): void {
    if (name === this.tagged) return; this.tagged = name;
    const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '700 44px "Archivo Variable", sans-serif'; g.font = font; c.width = Math.ceil(g.measureText(name).width) + 36; c.height = 64; g.font = font; g.fillStyle = 'rgba(8,13,36,0.8)'; g.fillRect(0, 0, c.width, 64); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(name, 18, 34);
    this.tag.material.map?.dispose(); const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace; this.tag.material.map = x; this.tag.material.needsUpdate = true; this.wide = c.width / 64;
  }

  // ── Cameras ───────────────────────────────────────────────────────────────

  private look(p: Passage, t: number, dt: number, view: Camera, star: number, b: [number, number, number], cut: boolean): void {
    const m = this.motion!, party = m.party(t), tall = this.cam.aspect < 1.1 ? 1.25 : 1, E = WANT_E, A = WANT_A;
    let shot: string = view, soft = 2.6, fov = 30;
    const since = party ? t - party.t : 0, set = view === 'auto' && since < 9 ? m.setPiece(t) : null;
    // behind whoever takes it, then the scorer, the beaten keeper and the whole lot of them together
    if (view === 'auto') shot = since < 9 ? (set && t > set.t - 24 && set.t - p.a > 9 ? 'taker' : 'tv') : since < 31 ? 'hero' : since < 41 ? 'beaten' : 'team';
    // which goal it is about: the one it goes in, or the one being attacked
    const k = clamp(Math.floor(t), 1, p.tape.n), g = p.goals.find((x) => t < x.t + 62), end = g ? m.ball(g.t - 1, PAST)[0] > W / 2 : p.tape.poss(k) === 0 ? p.tape.homeRight(k) : !p.tape.homeRight(k), gx = end ? W : 0, d = end ? 1 : -1;
    if (shot === 'goal' || shot === 'replay') shot += end ? 'R' : 'L';
    switch (shot) {
      case 'tv': {
        const deep = clamp((Math.abs(b[0] - W / 2) - 18) / 30, 0, 1), dead = party ? m.man(party.hero, t, HIM) : null, x = dead ? dead.x : b[0], y = dead ? dead.y : b[1];
        E.set(W / 2 + (x - W / 2) * 0.62, 17.5 - deep * 2, H + 27); A.set(clamp(x, 6, W - 6), 0.6 + b[2] * 0.25, clamp(y * 0.8 + CY * 0.2, 6, H - 6)); fov = (27 - deep * 6.5) * tall * (this.cv.clientWidth < 700 ? 0.8 : 1); break;
      }
      case 'goalR': case 'goalL': E.set(gx + d * 7.6, 5.6, CY + (b[1] - CY) * 0.1); A.set(b[0] * 0.8 + gx * 0.2 - d * 2, 0.8, CY + (b[1] - CY) * 0.75); fov = 40 * tall; soft = 3.4; break;
      case 'replayR': case 'replayL': { const from = g ? g.t - 12 : t, q = m.ball(from, PAST), s = q[1] < CY ? 1 : -1; E.set(gx + d * 3.4, 1.9, CY + s * 7.6); A.set(end ? Math.min(b[0], W - 2) : Math.max(b[0], 2), Math.max(0.9, Math.min(2.2, b[2] * 0.7 + 0.35)), clamp(b[1], CY - 9, CY + 9)); if (Math.abs(b[1] - CY) > 9) A.x = gx - d * 8; fov = 36 * tall; soft = 7; break; }
      case 'close': { const o = m.owner(t), a = o >= 0 ? o : star, h = m.man(a, t, HIM), hx = party ? h.x : b[0], hy = party ? h.y : b[1]; E.set(hx - d * 8, 3.7, hy + 4.2); A.set(hx + d * 3.5, 0.7 + b[2] * 0.3, hy - 0.6); fov = 42 * tall; soft = 3.2; break; }
      case 'hero': { this.subject = party!.hero;
        // in front of him as he runs, then slowly round him
        const h = m.man(party!.hero, t, HIM), s = (t - party!.t - 9) / 10, a = h.face + 0.55 * (h.y < CY ? 1 : -1) + s * 0.1; E.set(h.x + Math.cos(a) * 4.4, 1.5, h.y + Math.sin(a) * 4.4); A.set(h.x, 1.12, h.y); fov = 38 * tall; soft = 3; break;
      }
      case 'taker': {
        // over his shoulder, looking where it is going
        const q = m.ball(set!.t, PAST), tx = gx - d * 7, ty = CY, l = Math.hypot(tx - q[0], ty - q[1]) || 1, ux = (tx - q[0]) / l, uy = (ty - q[1]) / l; E.set(q[0] - ux * 5.4 - uy * 1.5, 2.5, q[1] - uy * 5.4 + ux * 1.5); A.set(q[0] + ux * 11 + (b[0] - q[0]) * 0.5, 1 + b[2] * 0.3, q[1] + uy * 11 + (b[1] - q[1]) * 0.5); fov = 44 * tall; soft = 2.2; break;
      }
      case 'beaten': { this.subject = (1 - party!.side) * 11; const h = m.man((1 - party!.side) * 11, t, HIM); E.set(h.x - d * (3.9 - (since - 31) * 0.04), 0.95, h.y + (h.y < CY ? 1.7 : -1.7)); A.set(h.x, 0.72, h.y); fov = 36 * tall; break; }
      case 'team': { this.subject = party!.hero;
        // from in front of him, or a huddle with the crowd behind it
        const c = m.man(party!.hero, t, HIM), cx = c.x, cy = c.y; let x = 0, y = 0, n = 0; for (const i of [party!.hero, ...party!.mates.slice(0, CLOSE[party!.rite])]) { const h = m.man(i, t, HIM), k = i === party!.hero ? 3 : clamp((5 - Math.hypot(h.x - cx, h.y - cy)) / 2.5, 0, 1); /* whoever has got there */ x += h.x * k; y += h.y * k; n += k; } x /= n; y /= n;
        const out = y < CY ? -1 : 1, a = party!.rite === 'huddle' ? -out * Math.PI / 2 : m.man(party!.hero, t, HIM).face, v = a + 0.5 - (since - 41) * 0.022, far = party!.rite === 'line' ? 5 : 5.3; E.set(x + Math.cos(v) * far, 1.35, y + Math.sin(v) * far); A.set(x, 1.1, y); fov = 38 * tall; break;
      }
      case 'reverse': {
        // the finish as the man who took it saw it, or from inside the net when he was on top of the goal
        const hit = g ? m.moves(m.party(g.t)!.hero, g.t).filter((v) => v.t <= g.t && v.t > g.t - 30 && (v.kind === 'kick' || v.kind === 'head')).pop() : null, q = m.ball(hit?.t ?? t, PAST);
        if (!hit || Math.abs(hit.x - gx) < 7.5) { E.set(gx + d * 1.1, 2.1, CY + (q[1] < CY ? 1.5 : -1.5)); A.set(end ? Math.min(b[0], gx - 1) : Math.max(b[0], 1), Math.max(0.5, b[2]), b[1]); fov = 50 * tall; soft = 5; break; }
        const l = Math.hypot(gx - q[0], CY - q[1]), ux = (gx - q[0]) / l, uy = (CY - q[1]) / l, s = q[1] < CY ? -1 : 1; E.set(q[0] - ux * 5.2 - uy * 1.3 * s * d, 1.9, q[1] - uy * 5.2 + ux * 1.3 * s * d); A.set(gx + (b[0] - gx) * 0.35, 1.2 + b[2] * 0.25, CY + (b[1] - CY) * 0.5); fov = 36 * tall; soft = 4; break;
      }
      default: {
        const a = this.bodies[star]!, q = J.head * 3; if (!a.here) { shot = 'tv'; E.set(W / 2, 17, H + 27); A.set(b[0], 0, b[1]); break; }
        E.set(a.at[q]! + a.look[0] * 0.13, a.at[q + 1]! + 0.06, a.at[q + 2]! + a.look[2] * 0.13);
        const h = m.man(star, t, HIM), far = Math.hypot(b[0] - E.x, b[1] - E.z), near = clamp(1 - far / 3, 0, 1); // at his feet he looks up and where he is going
        A.set(E.x + Math.cos(h.face) * 9 * near + (b[0] - E.x) * (1 - near), E.y * near * 0.72 + b[2] * (1 - near), E.z + Math.sin(h.face) * 9 * near + (b[1] - E.z) * (1 - near)); if (party) A.set(E.x + Math.cos(h.face) * 9, E.y - 0.2, E.z + Math.sin(h.face) * 9); fov = 66; soft = 9;
      }
    }
    // never in among the seats
    if (shot !== 'tv') { E.x = clamp(E.x, -4, W + 4); E.z = clamp(E.z, -3.9, H + 3.9); }
    const jump = cut || shot !== this.shot, e = jump ? 1 : 1 - Math.exp(-dt * soft);
    this.shot = shot; const want = shot === 'hero' || shot === 'team' || shot === 'beaten' ? 0.17 : shot === 'close' ? 0.2 : shot.startsWith('replay') ? 0.2 : 0; this.soft = jump ? want : this.soft + (want - this.soft) * e;
    if (shot === 'eyes') this.eye.copy(E); else this.eye.lerp(E, e);
    // the aim is a direction when looking through somebody's eyes, so that turning is smooth however near the ball is
    if (shot === 'eyes') { D.copy(A).sub(E).normalize().multiplyScalar(10).add(E); this.aim.lerp(D, e); } else this.aim.lerp(A, e);
    this.fov += (fov - this.fov) * e;
    this.cam.position.copy(this.eye); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); this.cam.lookAt(this.aim);
  }

  close(): void {
    this.scene.traverse((o) => { const m = o as T.Mesh; m.geometry?.dispose(); for (const x of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) { (x as T.MeshStandardMaterial).map?.dispose(); x.dispose(); } });
    this.men.close(); this.shade.close(); this.turf.mesh.geometry.dispose(); this.lens.close(); this.gl.dispose(); this.gl.forceContextLoss();
  }
}
/** everybody on the pitch and beside it */
const ALL = N + OFFICIALS;
const TRAIL = 16, SIZE = new T.Vector2(), AXIS = new T.Vector3(), P = new T.Vector3(), D = new T.Vector3(), WANT_E = new T.Vector3(), WANT_A = new T.Vector3(), BALL: [number, number, number] = [0, 0, 0], PAST: [number, number, number] = [0, 0, 0], HIM: Where = { here: false, x: 0, y: 0, face: 0, phase: 0, v: 0, vx: 0, vy: 0, af: 0, ar: 0 };
const hash = (s: string): number => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 997; };

/** White with twelve dark patches, where the corners of an icosahedron are. */
function leather(): T.Texture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d')!, d = g.createImageData(256, 128), f = (1 + Math.sqrt(5)) / 2, spots = [[0, 1, f], [0, 1, -f], [0, -1, f], [0, -1, -f], [1, f, 0], [1, -f, 0], [-1, f, 0], [-1, -f, 0], [f, 0, 1], [f, 0, -1], [-f, 0, 1], [-f, 0, -1]].map(([x, y, z]) => new T.Vector3(x, y, z).normalize()), v = new T.Vector3();
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) { const a = (x / 256) * Math.PI * 2, b = (y / 128) * Math.PI; v.set(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)); const k = Math.max(...spots.map((s) => s.dot(v))) > 0.925 ? [22, 27, 60] : [250, 252, 255]; d.data.set([...k, 255], (y * 256 + x) * 4); }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
