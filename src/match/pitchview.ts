/** The pitch under the lights. Draws whatever tick it is told to and knows nothing about the score. */
import { Act, type Side, type Thought } from '../engine/types.ts';
import { clamp, H, W } from '../engine/pitch.ts';
import { COLS, ROWS } from './hisday.ts';
import { META, POS } from './live.ts';
import type { Tape } from './tape.ts';
import { fresh } from '../world/fresh.ts';

export interface Kit { body: string; trim: string; ink: string }
export interface Look {
  kits: [Kit, Kit];
  names: (i: number) => { num: number; name: string };
  /** show what the man on the ball is thinking */
  minds: boolean;
  /** just this man's thoughts, by his place among the twenty-two */
  mind?: number;
  /** the outline of each side as they stand */
  shape?: boolean;
  /** where somebody spent the match, laid on the grass */
  heat?: Heat | null;
  /** rings show how much is left in the legs */
  legs: ((i: number) => number) | null;
  /** 1 while watching properly, 0 while the clock is running on */
  watch: number;
  focus: number;
  /** where to look, when that is not at the ball */
  at?: [number, number];
  /** a drill, not a match: how much closer to stand, with everyone's name showing */
  near?: number;
  /** a small pitch marked out in the middle of the big one */
  small?: Marked;
  /** too many men for all their names: only the one on the ball has his */
  busy?: boolean;
  /** stood on end, for a screen held upright: what was left to right now runs up the screen */
  upright?: boolean;
}
/** Seconds in each square, `COLS` by `ROWS`, as if his side always attacked left to right. */
export interface Heat { where: number[]; side: Side }
export interface Marked { w: number; h: number; goal: number }

const OUT = 5.2;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Where the grass, the lines and the crowd are painted once. */
function backdrop(scale: number, colours: [string, string], seed: number, crowd: boolean, small?: Marked): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil((W + OUT * 2) * scale); c.height = Math.ceil((H + OUT * 2) * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale); g.translate(OUT, OUT);
  g.fillStyle = '#0a0f26'; g.fillRect(-OUT, -OUT, W + OUT * 2, H + OUT * 2);
  // supporters, a few pixels each
  let s = seed;
  const r = (): number => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const cols = [colours[0], colours[0], colours[1], '#2b3768', '#39477f', '#1c2650', '#d9a066'];
  const px = 0.62;
  if (crowd) for (let x = -OUT; x < W + OUT; x += px + 0.16) for (let y = -OUT; y < H + OUT; y += px + 0.2) {
    if (x > -2.9 && x < W + 2.4 && y > -2.9 && y < H + 2.4) continue;
    if (r() < 0.16) continue;
    g.globalAlpha = 0.35 + 0.55 * r(); g.fillStyle = cols[Math.floor(r() * cols.length)]!; g.fillRect(x, y, px, px * 0.8);
  }
  g.globalAlpha = 1;
  // hoardings
  g.fillStyle = '#101a44'; g.fillRect(-2.7, -2.7, W + 5.4, H + 5.4);
  g.strokeStyle = '#3fd6e4'; g.lineWidth = 0.14; g.globalAlpha = 0.8; g.strokeRect(-2.7, -2.7, W + 5.4, H + 5.4); g.globalAlpha = 1;
  g.fillStyle = '#1d6b34'; g.fillRect(-2, -2, W + 4, H + 4);
  // mown stripes, brighter where the lights meet
  for (let i = 0; i < 15; i++) { g.fillStyle = i % 2 ? '#2a8a3d' : '#24793a'; g.fillRect((i * W) / 15, 0, W / 15 + 0.05, H); }
  const lg = g.createRadialGradient(W / 2, H / 2, 6, W / 2, H / 2, 66);
  lg.addColorStop(0, 'rgba(172,230,86,0.30)'); lg.addColorStop(0.55, 'rgba(120,205,80,0.10)'); lg.addColorStop(1, 'rgba(6,20,44,0.42)');
  g.fillStyle = lg; g.fillRect(-2, -2, W + 4, H + 4);
  // lines
  const lines = (): void => {
    g.strokeRect(0, 0, W, H);
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 9.15, 0, Math.PI * 2); g.stroke();
    for (const e of [0, 1]) {
      const d = e ? -1 : 1, x0 = e ? W : 0;
      g.strokeRect(Math.min(x0, x0 + d * 16.5), H / 2 - 20.16, 16.5, 40.32);
      g.strokeRect(Math.min(x0, x0 + d * 5.5), H / 2 - 9.16, 5.5, 18.32);
      g.beginPath(); g.arc(x0 + d * 11, H / 2, 9.15, e ? Math.PI - 0.925 : -0.925, e ? Math.PI + 0.925 : 0.925); g.stroke();
      g.beginPath(); g.arc(x0 + d * 11, H / 2, 0.22, 0, 7); g.fill();
      for (const y of [0, H]) { g.beginPath(); const a = e ? (y ? Math.PI : Math.PI / 2) : (y ? -Math.PI / 2 : 0); g.arc(x0, y, 1, a, a + Math.PI / 2); g.stroke(); }
    }
    g.beginPath(); g.arc(W / 2, H / 2, 0.25, 0, 7); g.fill();
  };
  if (small) {
    // the big pitch fades, and cones and tape mark out the little one
    g.strokeStyle = 'rgba(240,255,235,0.2)'; g.fillStyle = 'rgba(240,255,235,0.2)'; g.lineWidth = 0.14; lines();
    const x = (W - small.w) / 2, y = (H - small.h) / 2;
    g.fillStyle = 'rgba(160,240,120,0.13)'; g.fillRect(x, y, small.w, small.h);
    g.strokeStyle = 'rgba(255,240,160,0.95)'; g.lineWidth = 0.18; g.strokeRect(x, y, small.w, small.h);
    g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W / 2, y + small.h); g.stroke();
    g.fillStyle = '#ff9f1c'; for (let i = 0; i <= 8; i++) for (const q of [y, y + small.h]) { g.beginPath(); g.arc(x + (i * small.w) / 8, q, 0.32, 0, 7); g.fill(); }
  } else {
    g.strokeStyle = 'rgba(140,255,170,0.22)'; g.fillStyle = 'rgba(240,255,235,0.9)'; g.lineWidth = 0.62; lines();
    g.strokeStyle = 'rgba(240,255,235,0.88)'; g.lineWidth = 0.16; lines();
  }
  // goals
  for (const e of [0, 1]) {
    const wide = small?.goal ?? 7.32, half = wide / 2, off = small ? (W - small.w) / 2 : 0, x = e ? W - off : off - 2;
    g.fillStyle = 'rgba(120,240,255,0.14)'; g.fillRect(x, H / 2 - half, 2, wide);
    g.strokeStyle = 'rgba(150,245,255,0.45)'; g.lineWidth = 0.05;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(x, H / 2 - half + (i * wide) / 8); g.lineTo(x + 2, H / 2 - half + (i * wide) / 8); g.stroke(); }
    g.strokeStyle = '#b8f8ff'; g.lineWidth = 0.2; g.strokeRect(x, H / 2 - half, 2, wide);
  }
  return c;
}

/** the page's own good, amber and bad, for the canvas */
const LEGS = { good: '#62e08d', amber: '#ffc061', bad: '#ff7391' };

export class PitchView {
  private g: CanvasRenderingContext2D;
  private back: HTMLCanvasElement | null = null;
  private backKey = '';
  private cam = { x: W / 2, y: H / 2, z: 1 };
  private soft = new Float32Array(44);
  private softBall = [W / 2, H / 2];
  private softOn = false;
  private trail: Array<[number, number]> = [];
  private lastT = -1;
  private shake = 0;
  private cv: HTMLCanvasElement;
  /** how the last picture was laid out, to tell who is under a finger */
  private laid = { sc: 1, x: 0, y: 0, up: false, men: [] as Array<[number, number, number]> };
  private warm: { of: Heat; cv: HTMLCanvasElement } | null = null;
  colours: [string, string] = ['#e23b4a', '#ffffff'];
  seed = 7;
  constructor(cv: HTMLCanvasElement) { this.cv = cv; this.g = cv.getContext('2d')!; }

  private read(tape: Tape, t: number, i: number): [number, number] {
    const a = clamp(Math.floor(t), 1, Math.max(1, tape.n)), b = Math.min(tape.n, a + 1), k = t - Math.floor(t);
    const o = a * POS + 3 + i * 2, q = b * POS + 3 + i * 2;
    const x0 = tape.pos[o]! / 100, y0 = tape.pos[o + 1]! / 100, x1 = tape.pos[q]! / 100, y1 = tape.pos[q + 1]! / 100;
    if (Math.abs(x1 - x0) + Math.abs(y1 - y0) > 3) return k < 0.5 ? [x0, y0] : [x1, y1];
    return [mix(x0, x1, k), mix(y0, y1, k)];
  }

  draw(tape: Tape, t: number, dt: number, look: Look): void {
    const g = this.g, cv = this.cv;
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cw === 0 || ch === 0) return;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    // on end, touchline to touchline fills the width, and a short window follows the play up and down
    const up = !!look.upright, fit = up ? cv.width / (H + OUT * 2) : Math.min(cv.width / (W + OUT * 2), cv.height / (H + OUT * 2));
    const near = look.near ?? 1, key = `${Math.round(fit * 10)}|${this.colours.join()}|${near}|${look.small?.w ?? ''}`;
    if (key !== this.backKey) { this.back = backdrop(fit * (cw < 700 && !up ? 2 : 1.35) * Math.min(1.6, near), this.colours, this.seed, !look.near, look.small); this.backKey = key; }
    if (tape.n < 2) { g.fillStyle = '#0a0f26'; g.fillRect(0, 0, cv.width, cv.height); return; }
    const ti = clamp(Math.floor(t), 1, tape.n), jumped = Math.abs(t - this.lastT) > 30 && look.watch > 0;
    this.lastT = t;

    // the ball
    const o = ti * POS, q = Math.min(tape.n, ti + 1) * POS, k = t - Math.floor(t);
    let bx = tape.pos[o]! / 100, by = tape.pos[o + 1]! / 100, bz = tape.pos[o + 2]! / 100;
    const nx = tape.pos[q]! / 100, ny = tape.pos[q + 1]! / 100;
    if (Math.abs(nx - bx) + Math.abs(ny - by) < 8) { bx = mix(bx, nx, k); by = mix(by, ny, k); bz = mix(bz, tape.pos[q + 2]! / 100, k); }

    // while the clock runs on, show the shape of the two teams, not twenty-two blurs
    const running = look.watch < 0.5;
    if (running) {
      const f = this.softOn ? 1 - Math.exp(-dt * 5) : 1;
      for (let i = 0; i < 22; i++) { const [x, y] = this.read(tape, t, i); if (x < -10) { this.soft[i * 2] = -30; continue; } this.soft[i * 2] = mix(this.soft[i * 2]! < -10 ? x : this.soft[i * 2]!, x, f); this.soft[i * 2 + 1] = mix(this.soft[i * 2 + 1]!, y, f); }
      this.softBall[0] = mix(this.softBall[0]!, bx, this.softOn ? 1 - Math.exp(-dt * 9) : 1); this.softBall[1] = mix(this.softBall[1]!, by, this.softOn ? 1 - Math.exp(-dt * 9) : 1);
      this.softOn = true;
    } else this.softOn = false;
    if (jumped || running) this.trail.length = 0;

    // camera
    const small = cw < 700, zw = running ? 1 : (up ? 1.2 : small ? 1.75 : 1.3) * near;
    const cxT = running && !(up && cv.height / fit < W) ? W / 2 : clamp(look.at?.[0] ?? bx, 0, W), cyT = running ? H / 2 : clamp(look.at?.[1] ?? by, 0, H);
    const e = jumped ? 1 : 1 - Math.exp(-dt * (running ? 3 : 2.4));
    this.cam.z = mix(this.cam.z, zw, 1 - Math.exp(-dt * 2.5)); this.cam.x = mix(this.cam.x, cxT, e); this.cam.y = mix(this.cam.y, cyT, e);
    const sc = fit * this.cam.z, vw = (up ? cv.height : cv.width) / sc, vh = (up ? cv.width : cv.height) / sc;
    const cx = vw >= W + OUT * 2 ? W / 2 : clamp(this.cam.x, vw / 2 - OUT, W + OUT - vw / 2);
    const cy = vh >= H + OUT * 2 ? H / 2 : clamp(this.cam.y, vh / 2 - OUT, H + OUT - vh / 2);
    this.shake = Math.max(0, this.shake - dt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0a0f26'; g.fillRect(0, 0, cv.width, cv.height);
    const left = cv.width / 2 - (up ? cy : cx) * sc, top = cv.height / 2 + (up ? cx : -cy) * sc, jolt = this.shake > 0 ? Math.sin(t * 9) * sc * 0.25 * this.shake : 0;
    if (up) g.setTransform(0, -sc, sc, 0, left, top + jolt); else g.setTransform(sc, 0, 0, sc, left, top + jolt);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.back!, -OUT, -OUT, W + OUT * 2, H + OUT * 2);

    const pt = (i: number): [number, number] => (running ? [this.soft[i * 2]!, this.soft[i * 2 + 1]!] : this.read(tape, t, i));
    const own = tape.owner(ti);
    const R = (small ? 1.55 : 1.22) / Math.sqrt(near);

    this.laid = { sc, x: left, y: top, up, men: [] };
    if (look.heat) this.heat(look.heat, tape.homeRight(ti));
    if (running || look.shape) this.shape(pt, look);
    const seen = !running && (look.minds || (look.mind ?? -1) >= 0) ? tape.thoughtAt(ti) : null, th = seen && (look.minds || seen.p === look.mind) ? seen : null;
    if (th && (own === th.p || ti - th.t < 4)) this.mind(th, pt);

    // where the ball has just been
    if (!running) {
      this.trail.push([bx, by]); if (this.trail.length > 26) this.trail.shift();
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1]!, b = this.trail[i]!;
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 6) continue;
        g.strokeStyle = `rgba(255,255,255,${(0.4 * i) / this.trail.length})`; g.lineWidth = 0.34 * (i / this.trail.length); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    }

    for (let i = 0; i < 22; i++) {
      const [x, y] = pt(i), act = tape.meta[ti * META + i]!;
      if (act === 255 || x < -10) continue;
      this.laid.men.push([i, x, y]);
      const kit = look.kits[i < 11 ? 0 : 1]!, down = act === Act.DOWN, has = i === own && !running;
      g.fillStyle = 'rgba(2,10,24,0.42)'; g.beginPath(); g.ellipse(x + 0.35, y + 0.5, R, R * 0.8, 0, 0, 7); g.fill();
      if (has) { g.strokeStyle = '#ffffff'; g.lineWidth = 0.22; g.beginPath(); g.arc(x, y, R + 0.55, 0, 7); g.stroke(); }
      if (!running && look.minds && act === Act.RUN) { const [x2, y2] = this.read(tape, Math.min(tape.n, t + 9), i); g.strokeStyle = 'rgba(255,184,77,0.9)'; g.lineWidth = 0.24; g.setLineDash([0.9, 0.6]); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x2 - x) * 1.5, y + (y2 - y) * 1.5); g.stroke(); g.setLineDash([]); }
      if (i === look.mind) { g.strokeStyle = '#64f0f4'; g.lineWidth = 0.3; g.beginPath(); g.arc(x, y, R + 0.95, 0, 7); g.stroke(); }
      g.save(); g.translate(x, y); if (down) g.scale(1.25, 0.65);
      g.fillStyle = kit.trim; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.fillStyle = kit.body; g.beginPath(); g.arc(0, 0, R * 0.8, 0, 7); g.fill();
      g.restore();
      const l = look.legs ? look.legs(i) : 0;
      if (look.legs) { g.strokeStyle = LEGS[fresh(l)]; g.lineWidth = 0.3; g.beginPath(); g.arc(x, y, R + 0.3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * l); g.stroke(); }
      const info = look.names(i);
      g.fillStyle = kit.ink; g.font = `700 ${R * 1.02}px "Archivo Variable", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; this.level(x, y, () => g.fillText(String(info.num), 0, R * 0.07));
      if (has || i === look.focus || (look.near && info.name && !look.busy)) {
        const fs = (small ? 2 : 1.6) / Math.sqrt(near); g.font = `650 ${fs}px "Archivo Variable", sans-serif`;
        const w = g.measureText(info.name).width + 1;
        const over = look.near && i > 10 ? -R - 0.6 - fs * 1.3 : R + 0.6; // close up, the two sides' names must not cover each other
        this.level(x, y, () => { g.fillStyle = 'rgba(8,13,36,0.82)'; g.fillRect(-w / 2, over, w, fs * 1.3); g.fillStyle = '#ffffff'; g.fillText(info.name, 0, over + fs * 0.7); });
      }
    }

    // ball on top, bigger the higher it is
    const [ux, uy] = running ? [this.softBall[0]!, this.softBall[1]!] : [bx, by];
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(ux + 0.15 + bz * 0.25, uy + 0.2 + bz * 0.35, 0.5, 0.38, 0, 0, 7); g.fill();
    const br = (small ? 0.72 : 0.56) * (1 + Math.min(bz, 14) * 0.07);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#0a0f26'; g.lineWidth = 0.12; g.beginPath(); g.arc(ux + (up ? bz * 0.42 : 0), uy - (up ? 0 : bz * 0.42), br, 0, 7); g.fill(); g.stroke();
  }

  /** Draw something at a spot on the pitch that reads level, whichever way the pitch lies. */
  private level(x: number, y: number, f: () => void): void { const g = this.g; g.save(); g.translate(x, y); if (this.laid.up) g.rotate(Math.PI / 2); f(); g.restore(); }

  cheer(): void { this.shake = 1; }

  /** Who is at this spot on the screen, or -1. Generous, because thumbs are. */
  manAt(clientX: number, clientY: number): number {
    const b = this.cv.getBoundingClientRect(), k = this.cv.width / Math.max(1, b.width), { sc, x, y, up, men } = this.laid, h = ((clientX - b.left) * k - x) / sc, v = ((clientY - b.top) * k - y) / sc, [px, py] = up ? [-v, h] : [h, v];
    let best = -1, near = Math.max(2, (22 * k) / sc);
    for (const [i, mx, my] of men) { const d = Math.hypot(mx - px, my - py); if (d < near) { near = d; best = i; } }
    return best;
  }

  private heat(h: Heat, homeRight: boolean): void {
    if (this.warm?.of !== h) {
      const c = document.createElement('canvas'); c.width = COLS; c.height = ROWS;
      const q = c.getContext('2d')!, im = q.createImageData(COLS, ROWS), at = (a: number, b: number): number => (a < 0 || b < 0 || a >= COLS || b >= ROWS ? 0 : h.where[a * ROWS + b] ?? 0);
      const soft = Array.from({ length: COLS * ROWS }, (_, i) => { let v = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) v += at((i % COLS) + a, Math.floor(i / COLS) + b) * Math.exp(-(a * a + b * b) / 2.4); return v; }), top = Math.max(0.1, ...soft);
      soft.forEach((v, i) => im.data.set([255, 176, 60, Math.round(205 * (v / top) ** 0.8)], i * 4));
      q.putImageData(im, 0, 0); this.warm = { of: h, cv: c };
    }
    const g = this.g;
    g.save();
    if ((h.side === 0) !== homeRight) { g.translate(W, H); g.rotate(Math.PI); }
    g.drawImage(this.warm.cv, 0, 0, W, H);
    g.restore();
  }

  /** The hull of each side, breathing as the ball moves. */
  private shape(pt: (i: number) => [number, number], look: Look): void {
    const g = this.g;
    for (const side of [0, 1] as Side[]) {
      const ps: Array<[number, number]> = [];
      for (let i = side * 11 + 1; i < side * 11 + 11; i++) { const p = pt(i); if (p[0] > -10) ps.push(p); }
      const h = hull(ps); if (h.length < 3) continue;
      g.beginPath(); h.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.globalAlpha = 0.16; g.fillStyle = look.kits[side].body; g.fill(); if (look.shape) { g.globalAlpha = 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 0.62; g.stroke(); } g.globalAlpha = look.shape ? 1 : 0.55; g.strokeStyle = look.kits[side].body; g.lineWidth = 0.3; g.stroke(); g.globalAlpha = 1;
    }
  }

  /** What he could do, how likely he thinks it is, and what he chose. */
  private mind(th: Thought, pt: (i: number) => [number, number]): void {
    const g = this.g, [x, y] = pt(th.p);
    if (th.pressure > 0.25) { g.strokeStyle = `rgba(255,90,122,${Math.min(0.85, th.pressure)})`; g.lineWidth = 0.3; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.stroke(); }
    const seen: Array<[number, number]> = [];
    th.options.forEach((o, i) => {
      if (o.kind === 'hold' || o.kind === 'clear') return;
      // on a run, `who` is the man in the way
      const to = o.who >= 0 && o.kind !== 'carry' && o.kind !== 'takeOn', tx = to ? pt(o.who)[0] : o.x, ty = to ? pt(o.who)[1] : o.y;
      const best = i === 0, shot = o.kind.startsWith('shoot');
      const ex = best && !shot ? o.x : tx, ey = best && !shot ? o.y : ty;
      g.strokeStyle = best ? '#ffe08a' : 'rgba(214,232,255,0.42)'; g.lineWidth = best ? 0.42 : 0.2; if (!best) g.setLineDash([1, 0.8]);
      g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      if (o.kind === 'carry' || i > 3) return;
      const mx = mix(x, ex, 0.58), my = mix(y, ey, 0.58);
      if (seen.some((s) => Math.hypot(s[0] - mx, s[1] - my) < 3)) return;
      seen.push([mx, my]);
      const s = `${Math.round(o.ok * 100)}%`; g.font = '700 1.7px "Archivo Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(s).width + 1; this.level(mx, my, () => { g.fillStyle = best ? '#ffe08a' : 'rgba(10,15,38,0.85)'; g.fillRect(-w / 2, -1.1, w, 2.2); g.fillStyle = best ? '#1a1503' : '#dbe6ff'; g.fillText(s, 0, 0.1); });
    });
  }
}

function hull(p: Array<[number, number]>): Array<[number, number]> {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: [number, number], a: [number, number], b: [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (xs: Array<[number, number]>): Array<[number, number]> => { const h: Array<[number, number]> = []; for (const q of xs) { while (h.length > 1 && cr(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(s), ...half([...s].reverse())];
}

// ── Kits ────────────────────────────────────────────────────────────────────

const rgb = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const lum = (h: string): number => { const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const inkOn = (h: string): string => (lum(h) > 0.32 ? '#0b1026' : '#ffffff');
export const apart = (a: string, b: string): number => { const x = rgb(a), y = rgb(b), m = (x[0] + y[0]) / 2; return Math.sqrt((2 + m / 256) * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + (2 + (255 - m) / 256) * (x[2] - y[2]) ** 2); };
const GRASS = '#2f8a40';
/** Home wear their own; the visitors wear whatever can be told apart from it. */
export function kitsFor(home: [string, string], away: [string, string]): [Kit, Kit] {
  const kit = (b: string, t: string): Kit => ({ body: b, trim: apart(b, t) < 110 ? (lum(b) > 0.4 ? '#0b1026' : '#f4f7ff') : t, ink: inkOn(b) });
  const h = apart(home[0], GRASS) < 120 ? kit(home[1], home[0]) : kit(home[0], home[1]);
  const opts: Array<[string, string]> = [[away[0], away[1]], [away[1], away[0]], ['#f4f7ff', away[0]], ['#151a33', away[0]], ['#ffd23f', away[0]]];
  const ok = opts.find(([b]) => apart(b, h.body) > 230 && apart(b, GRASS) > 150) ?? opts.sort((a, b) => apart(b[0], h.body) - apart(a[0], h.body))[0]!;
  return [h, kit(ok[0], ok[1])];
}
