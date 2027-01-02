import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { LiveMatch } from '../live.ts';
import { Tape } from '../tape.ts';
import { commentate } from '../words.ts';
import { openReel, packReel, passages, wholeMatch, type Passage, type Played } from '../film.ts';
import { J, makeBody, pose } from '../three/body.ts';
import { Bones, BONES, HEADS, read } from '../three/figure.ts';
import { build, features, study } from '../three/men.ts';
import { plan } from '../three/ground.ts';
import { Motion, REF, type Move, type Where } from '../three/motion.ts';
import { H, W } from '../../engine/pitch.ts';
import { Pace, STEPS } from '../three/pace.ts';

const where = (): Where => ({ here: false, x: 0, y: 0, face: 0, phase: 0, v: 0, vx: 0, vy: 0, af: 0, ar: 0 });
const TALL = 1.8;

describe('the match in 3D', () => {
  let p: Played, film: Passage[], three: Played[];
  const play = (seed: string): Played => {
    const m = labMatch(seed, labTeam('fa', 0.7, '4-3-3'), labTeam('fb', 0.55, '4-4-2')), tape = new Tape(), out = new LiveMatch(m).play((c) => tape.add(c));
    return { tape, words: commentate(tape.events, m, out.half, out.report.flow, out.report), half: out.half, ticks: out.ticks };
  };
  beforeAll(() => {
    p = play('f1');
    // one match has only two or three saves in it, and in about one dive in twenty the glove is not where the ball is
    three = [p, ...['f2', 'f3', 'f4', 'f5', 'f6'].map(play)];
    // off the shelf, where there is nothing to go on but positions
    film = openReel(packReel({ half: p.half, kits: [{ body: '#f00', trim: '#fff', ink: '#fff' }, { body: '#00f', trim: '#fff', ink: '#fff' }], seed: 1, passages: passages(p, 'extended') })).passages;
  }, 60_000);
  const every = (f: (mo: Motion, i: number, m: Move, x: Passage) => void): void => { for (const x of film) { const mo = new Motion(x); for (let i = 0; i < 22; i++) for (const m of mo.moves(i, x.a)) if (m.t >= x.a && m.t <= x.b) f(mo, i, m, x); } };

  it('finds who struck every shot, from the positions alone', () => {
    let n = 0, found = 0;
    for (const x of film) {
      const mo = new Motion(x);
      for (const e of p.tape.events) {
        const t = e.t - x.at;
        if (e.kind !== 'shot' || t < x.a || t > x.b) continue;
        const i = p.tape.sampleAt(e.t)!.men.findIndex((q) => q.id === e.id); if (i < 0) continue;
        n++; if (mo.moves(i, t).some((m) => Math.abs(m.t - t) <= 1 && (m.kind === 'kick' || m.kind === 'head'))) found++;
      }
    }
    expect(n).toBeGreaterThan(15);
    // two men going up together can be told apart by nobody
    expect(found / n).toBeGreaterThan(0.9);
  });

  it('puts a boot, a head or a glove where the ball is', () => {
    const off: Record<string, number[]> = {}, b = makeBody();
    every((mo, i, m) => {
      if (!m.got || !['kick', 'head', 'dive'].includes(m.kind)) return;
      pose(mo, i, m.t, TALL, 1, b);
      const at = (j: number): number => Math.hypot(b.at[j * 3]! - m.x, b.at[j * 3 + 1]! - m.z, b.at[j * 3 + 2]! - m.y);
      (off[m.kind] ??= []).push(m.kind === 'head' ? at(J.head) : m.kind === 'dive' ? Math.min(at(J.hand), at(J.hand + 1)) : Math.min(at(J.toe), at(J.toe + 1), at(J.ankle), at(J.ankle + 1)));
    });
    const dives: number[] = [];
    for (const p of three) { const all = new Motion(wholeMatch(p)), seen = new Set<string>(); for (let a = 1; a < p.ticks; a += 600) for (const i of [0, 11]) for (const m of [...all.moves(i, a)]) {
      if (m.kind !== 'dive' || !m.got || seen.has(`${i}:${m.t}`)) continue;
      seen.add(`${i}:${m.t}`); pose(all, i, m.t, TALL, 1, b);
      dives.push(Math.min(...[J.hand, J.hand + 1].map((j) => Math.hypot(b.at[j * 3]! - m.x, b.at[j * 3 + 1]! - m.z, b.at[j * 3 + 2]! - m.y))));
    } }
    const typical = (xs: number[]): number => xs.sort((x, y) => x - y)[Math.floor(xs.length * 0.8)]!;
    expect(typical(off.kick!)).toBeLessThan(0.3);
    expect(typical(off.head!)).toBeLessThan(0.45);
    expect(typical(dives)).toBeLessThan(0.45);
  });

  it('keeps boots still on the grass while a man runs', () => {
    const b = makeBody(), c = makeBody(), w = where(), slid: number[] = [];
    for (const x of film.slice(0, 8)) {
      const mo = new Motion(x);
      for (let t = x.a + 5; t < x.b - 5; t += 3.3) for (let i = 1; i < 22; i++) {
        if (i === 11 || mo.move(i, t) || mo.mood(i, t) || !mo.man(i, t, w).here || w.v < 2.5 || Math.hypot(w.af, w.ar) > 2) continue;
        pose(mo, i, t, TALL, 1, b); pose(mo, i, t + 0.2, TALL, 1, c);
        for (const j of [J.ankle, J.ankle + 1]) if (b.at[j * 3 + 1]! < 0.085 && c.at[j * 3 + 1]! < 0.085) slid.push(Math.hypot(c.at[j * 3]! - b.at[j * 3]!, c.at[j * 3 + 2]! - b.at[j * 3 + 2]!) / 0.02 / w.v);
      }
    }
    slid.sort((x, y) => x - y);
    expect(slid.length).toBeGreaterThan(100);
    // as a share of how fast he is going
    expect(slid[slid.length >> 1]!).toBeLessThan(0.15);
  });

  it('has whoever takes a dead ball stand back from it, looking where it will go', () => {
    const whole = wholeMatch(p), mo = new Motion(whole), w = where(), gap: number[] = [], off: number[] = [], on: number[] = [];
    for (let a = 1; a < 20000; a += 600) for (let i = 0; i < 22; i++) for (const m of mo.moves(i, a)) {
      if (m.kind !== 'kick' || m.t < a || m.t >= a + 600 || m.t - m.from < 60) continue;
      mo.man(i, m.t - 20, w); gap.push(Math.hypot(w.x - m.x, w.y - m.y)); off.push(Math.abs(Math.atan2(Math.sin(w.face - m.face), Math.cos(w.face - m.face))));
      mo.man(i, m.t, w); on.push(Math.hypot(w.x - m.x, w.y - m.y));
    }
    expect(gap.length).toBeGreaterThan(8);
    expect(Math.min(...gap)).toBeGreaterThan(0.7); expect(Math.max(...off)).toBeLessThan(0.3); expect(Math.max(...on)).toBeLessThan(0.6);
  });

  it('takes a throw with a hand on each side of the ball, from behind his head', () => {
    const whole = wholeMatch(p), mo = new Motion(whole), b = makeBody(), w = where(); let n = 0;
    for (let a = 1; a < 20000; a += 600) for (let i = 0; i < 22; i++) for (const m of mo.moves(i, a)) {
      if (m.kind !== 'throw' || m.t < a || m.t >= a + 600 || m.t - m.from < 40) continue;
      n++;
      for (const t of [m.t - 25, m.t - 8, m.t - 3.6, m.t]) { pose(mo, i, t, TALL, i, b); for (const q of [0, 1]) { const d = Math.hypot(...[0, 1, 2].map((c) => b.at[(J.hand + q) * 3 + c]! - b.held[c]!)); expect(d).toBeGreaterThan(0.12); expect(d).toBeLessThan(0.24); } }
      pose(mo, i, m.t - 3.6, TALL, i, b); mo.man(i, m.t - 3.6, w);
      expect((b.held[0] - b.at[J.head * 3]!) * Math.cos(w.face) + (b.held[2] - b.at[J.head * 3 + 2]!) * Math.sin(w.face)).toBeLessThan(-0.05);
      // and it leaves his hands where the tape picks it up
      const ball = mo.ball(m.t); pose(mo, i, m.t, TALL, i, b); expect(Math.hypot(b.held[0] - ball[0], b.held[1] - 0.125 - ball[2], b.held[2] - ball[1])).toBeLessThan(0.25);
    }
    expect(n).toBeGreaterThan(5);
  });

  it('has a man on the run push the ball on and catch it up, and never lose it', () => {
    const mo = new Motion(wholeMatch(p)), w = where(), all: number[] = [];
    for (let t = 200; t < 12000; t++) {
      const i = p.tape.owner(t); if (i < 0 || !p.tape.playing(t) || [-6, -3, 3, 6].some((d) => p.tape.owner(t + d) !== i) || mo.moves(i, t).some((m) => Math.abs(m.t - t) < 7)) continue;
      mo.man(i, t, w); const b = mo.ball(t); if (w.v > 5.5 && b[2] < 0.05) all.push(Math.hypot(b[0] - w.x, b[1] - w.y));
    }
    all.sort((x, y) => x - y); const at = (k: number): number => all[Math.floor(all.length * k)]!;
    expect(all.length).toBeGreaterThan(60); expect(at(0.9) - at(0.1)).toBeGreaterThan(0.15); expect(at(0.02)).toBeGreaterThan(0.35); expect(at(0.98)).toBeLessThan(2.1); // further ahead of him the faster he is going
  });

  it('slides into a tackle only at a run, and only if he has time to get up', () => {
    const mo = new Motion(wholeMatch(p)), w = where(), b = makeBody(); let slid = 0, stood = 0;
    for (let a = 1; a < p.ticks; a += 600) for (let i = 0; i < 22; i++) for (const m of [...mo.moves(i, a)]) {
      if (m.kind !== 'lunge' || m.t < a || m.t >= a + 600) continue;
      if (!m.fast) { stood++; continue; }
      slid++; mo.man(i, m.t - 4, w); expect(w.v).toBeGreaterThan(3); expect(mo.moves(i, a).some((n) => n.t > m.t && n.t < m.t + 10)).toBe(false);
      pose(mo, i, m.t + 1, TALL, i, b); expect(b.at[J.hips * 3 + 1]!).toBeLessThan(0.5); pose(mo, i, m.t + 14, TALL, i, b); expect(b.at[J.hips * 3 + 1]!).toBeGreaterThan(0.75);
    }
    expect(slid).toBeGreaterThan(0); expect(stood).toBeGreaterThan(slid);
  });

  it('moves every limb smoothly from one moment to the next', () => {
    const quick: number[] = [];
    for (const x of film.slice(0, 8)) {
      const mo = new Motion(x), end = (x.goals[0]?.t ?? x.b) - 1;
      for (let i = 0; i < 22; i++) {
        let a = makeBody(), b = makeBody();
        for (let t = x.a; t < end; t += 0.25, [a, b] = [b, a]) {
          pose(mo, i, t, TALL, i, b);
          if (t > x.a && a.here && b.here) for (const j of [J.head, J.knee, J.knee + 1, J.ankle, J.ankle + 1, J.hand, J.hand + 1]) quick.push(Math.hypot(...[0, 1, 2].map((c) => b.at[j * 3 + c]! - b.at[c]! - a.at[j * 3 + c]! + a.at[c]!)) / 0.025);
        }
      }
    }
    quick.sort((x, y) => x - y);
    // metres a second, next to his hips: a hard kick is about fifteen
    expect(quick[Math.floor(quick.length * 0.999)]!).toBeLessThan(13);
    expect(quick[quick.length - 1]!).toBeLessThan(32);
  });

  it('leaves everybody close to where he really was until a goal is scored', () => {
    const w = where(); let far = 0, n = 0;
    for (const x of film) { const mo = new Motion(x), end = x.goals[0]?.t ?? x.b; for (let t = x.a; t < end; t += 5) for (let i = 0; i < 22; i++) { if (!mo.man(i, t, w).here) continue; n++; if (Math.hypot(w.x - x.tape.pos[t * 47 + 3 + i * 2]! / 100, w.y - x.tape.pos[t * 47 + 4 + i * 2]! / 100) > 1.6) far++; } }
    expect(far / n).toBeLessThan(0.01);
  });

  it('puts a goal in the net and keeps it there', () => {
    let n = 0;
    for (const x of film) for (const g of x.goals) { const mo = new Motion(x), [bx, by, bz] = mo.ball(Math.min(x.b, g.t + 20)); n++; expect(bx < 0 || bx > 105).toBe(true); expect(Math.abs(by - 34)).toBeLessThan(3.7); expect(bz).toBeLessThan(2.44); }
    expect(n).toBeGreaterThan(2);
  });

  it('gets the team round the scorer before the picture ends, without anybody jerking about', () => {
    const w = where(), h = where(), quick: number[] = []; let n = 0, there = 0;
    for (const x of film) for (const g of x.goals) {
      const mo = new Motion(x), party = mo.party(g.t)!, end = Math.min(x.b, g.t + 58); if (end < g.t + 50) continue;
      n++; mo.man(party.hero, end, h);
      there += party.mates.filter((i) => mo.man(i, end, w).here && Math.hypot(w.x - h.x, w.y - h.y) < 1.7).length;
      for (const i of [party.hero, ...party.mates.slice(0, 4), (1 - party.side) * 11]) {
        let a = makeBody(), b = makeBody();
        for (let t = g.t + 3; t < end; t += 0.25, [a, b] = [b, a]) { pose(mo, i, t, TALL, i, b); if (t > g.t + 3 && a.here && b.here) for (const j of [J.head, J.knee, J.knee + 1, J.hand, J.hand + 1]) quick.push(Math.hypot(...[0, 1, 2].map((c) => b.at[j * 3 + c]! - b.at[c]! - a.at[j * 3 + c]! + a.at[c]!)) / 0.025); }
      }
    }
    expect(n).toBeGreaterThan(2); expect(there / n).toBeGreaterThan(2);
    quick.sort((x, y) => x - y); expect(quick[Math.floor(quick.length * 0.998)]!).toBeLessThan(13);
  });

  it('keeps his arms out of his own shirt, and out of everybody else', () => {
    const b = makeBody(), men = Array.from({ length: 22 }, where); let poses = 0, through = 0, pictures = 0, shared = 0;
    for (const x of film) {
      const mo = new Motion(x);
      for (let t = x.a; t < x.b; t += 9) {
        let close = false; men.forEach((m, i) => { mo.man(i, t, m); for (let j = 0; j < i; j++) if (m.here && men[j]!.here && Math.hypot(m.x - men[j]!.x, m.y - men[j]!.y) < 0.4) close = true; }); pictures++; if (close) shared++;
        for (let i = 1; i < 22; i += 2) {
          if (mo.move(i, t)?.kind === 'dive') continue;
          pose(mo, i, t, TALL, i, b); if (!b.here) continue;
          const at = (j: number): Vector3 => new Vector3(b.at[j * 3], b.at[j * 3 + 1], b.at[j * 3 + 2]), hips = at(J.hips), up = at(J.neck).sub(hips).normalize(), F = new Vector3(...b.chest), R = new Vector3().crossVectors(F, up);
          // a shirt is about 26 cm from front to back and 36 across
          for (const q of [0, 1]) { poses++; if ([at(J.elbow + q), at(J.hand + q), at(J.elbow + q).lerp(at(J.hand + q), 0.5)].some((p) => { p.sub(hips); const h = p.dot(up); return h > 0 && h < 0.45 && Math.hypot((p.dot(F) - 0.024) / 0.13, p.dot(R) / 0.18) < 1; })) through++; }
        }
      }
    }
    expect(poses).toBeGreaterThan(1000); expect(through / poses).toBeLessThan(0.01); expect(shared / pictures).toBeLessThan(0.05);
  });

  it('works each stretch of a match out once, even where two of them meet', () => {
    const x = wholeMatch(p), mo = new Motion(x), b = makeBody(); let n = 0; const way = mo as unknown as { build: (a: number, b: number) => unknown }, build = way.build.bind(mo); way.build = (q, w) => { n++; return build(q, w); };
    // the ball leaves a trail behind it, so a picture asks about a moment ago as well as now
    for (let t = x.a + 590; t < x.a + 610; t += 0.2) { pose(mo, 5, t, TALL, 1, b); for (let k = 0; k < 8; k++) mo.ball(t - k * 0.3); }
    expect(n).toBeLessThan(4);
  });

  it('runs through a whole match without a stumble', () => {
    const x = wholeMatch(p), mo = new Motion(x), b = makeBody(), c = makeBody();
    for (let t = 595; t < 7000; t += 600) for (const i of [3, 9, 15, 20]) {
      // either side of where one stretch is swapped for the next
      for (let k = t; k < t + 12; k += 0.5) { pose(mo, i, k, TALL, 1, b); if (b.here) for (const v of b.at) expect(Number.isFinite(v)).toBe(true); }
      pose(mo, i, t + 5.98, TALL, 1, b); pose(mo, i, t + 6.02, TALL, 1, c);
      if (b.here && c.here) expect(Math.hypot(...[J.ankle * 3, J.ankle * 3 + 1, J.ankle * 3 + 2].map((q) => b.at[q]! - c.at[q]!))).toBeLessThan(0.35);
    }
  });

  it('keeps every limb on the bone it belongs to, whatever he is doing', () => {
    const raw = readFileSync(new URL('../three/player.bin', import.meta.url)), g = read(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer).mesh.near, pos = g.attributes.position!, ix = g.attributes.skinIndex!, wt = g.attributes.skinWeight!;
    const bones = new Bones(), b = makeBody(), m = new Matrix4(), v = new Vector3(), sum = new Vector3(); let worst = 0, seen = 0;
    for (let i = 0; i < pos.count; i++) { expect(ix.getX(i)).toBeLessThan(BONES); expect(wt.getX(i) + wt.getY(i) + wt.getZ(i) + wt.getW(i)).toBeCloseTo(1, 2); }
    every((mo, i, mv) => {
      if (seen > 60) return;
      pose(mo, i, mv.t, TALL, 1, b); if (!b.here) return; seen++; bones.bendTo(b, 1);
      for (let k = 0; k < pos.count; k += 7) {
        const bone = ix.getX(k); if (wt.getX(k) < 0.9 || bone < 8 || bone > 15 || (bone > 9 && bone < 14)) continue;
        sum.set(0, 0, 0); for (let q = 0; q < 4; q++) { const w = wt.getComponent(k, q); if (w) sum.addScaledVector(v.fromBufferAttribute(pos, k).applyMatrix4(m.fromArray(bones.boneMatrices!, ix.getComponent(k, q) * 16)), w); }
        const j = (bone < 10 ? J.hand + bone - 8 : J.ankle + bone - 14) * 3; worst = Math.max(worst, Math.hypot(sum.x - b.at[j]!, sum.y - b.at[j + 1]!, sum.z - b.at[j + 2]!));
      }
    });
    expect(seen).toBeGreaterThan(30);
    expect(worst).toBeLessThan(0.27);
  });

  it('finds eyes and a mouth wherever a portrait has them', () => {
    const w = 200, h = 240, draw = (eyes: number, lips: number): Uint8ClampedArray => {
      const p = new Uint8ClampedArray(w * h * 4).fill(170), dot = (x: number, y: number, v: number): void => { p.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); };
      for (let y = -3; y <= 3; y++) for (const c of [72, 128]) for (let x = -9; x <= 9; x++) dot(c + x, eyes + y, Math.abs(x) < 4 ? 30 : 235);
      for (const c of [72, 128]) for (let x = -14; x <= 14; x++) for (let y = -17; y < -13; y++) dot(c + x, eyes + y, 60); // eyebrows are not eyes
      for (let x = 84; x < 117; x++) for (let y = -1; y <= 1; y++) dot(x, lips + y, 70);
      return p;
    };
    for (const [e, l] of [[97, 151], [84, 136], [103, 160]] as const) { const f = features(draw(e, l), w); expect(Math.abs(f.eyes - e)).toBeLessThan(4); expect(Math.abs(f.lips - l)).toBeLessThan(4); }
    // no mouth to be found: where one usually is
    expect(features(draw(97, 100), w).lips - 97).toBeCloseTo(54, -1);
  });

  it('gives every man a face of his own, and lets it move without coming apart', () => {
    const raw = readFileSync(new URL('../three/player.bin', import.meta.url)), fig = read(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer), look = { skin: [200, 150, 120], hair: [40, 30, 20], brow: [40, 30, 20], cut: 'short', curl: 0, beard: 0, long: 0 } as Parameters<typeof build>[1];
    const faces = [11, 12, 13, 14].map((n) => fig.shape(build(n, look))), apart = (a: Float32Array, b: Float32Array): number => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0);
    expect(apart(faces[0]![0]!, fig.shape(build(11, look))[0]!)).toBe(0);
    for (let i = 1; i < faces.length; i++) { expect(apart(faces[0]![0]!, faces[i]![0]!)).toBeGreaterThan(0.002); expect(apart(faces[0]![0]!, faces[i]![0]!)).toBeLessThan(0.03); }
    // from nearer or further off he is the same man: his lips part, and his lids close, on every copy
    for (const k of HEADS) for (const w of ['open', 'smile', 'blink', 'frown']) { const d = fig.mesh[k].attributes[w]!; let most = 0; for (let i = 0; i < d.count; i++) most = Math.max(most, Math.hypot(d.getX(i), d.getY(i), d.getZ(i))); expect(most, `${k} ${w}`).toBeGreaterThan(0.004); expect(most).toBeLessThan(0.06); }
  });

  it('tells a beard from a bare chin in a portrait', () => {
    const paint = (beard: boolean): number => { const px = new Uint8ClampedArray(200 * 240 * 4); for (let y = 0; y < 240; y++) for (let x = 0; x < 200; x++) { const hair = y < 45 || (y > 76 && y < 84 && Math.abs(Math.abs(x - 100) - 28) < 14) || (beard && y > 156) || (beard && y > 134 && y < 147 && Math.abs(x - 100) < 24), v = hair ? 40 : 190; px.set([v, v * 0.8, v * 0.65, 255], (y * 200 + x) * 4); } return study(px, 200).beard; };
    expect(paint(false)).toBeLessThan(0.1); expect(paint(true)).toBeGreaterThan(0.6);
  });

  it('gives a slow device less to draw, and lets it back up when it has time to spare', () => {
    // what a picture takes on a device that can draw so many million dots in a 60th of a second
    const run = (p: Pace, might: number, seconds: number, chip: boolean): number[] => { const seen: number[] = []; for (let s = 0; s < seconds;) { const d = STEPS[p.step]!, busy = (Math.min(3.4, d.dots) * (d.frills ? 1.25 : 1) * 16 / might), ms = Math.max(16.7, busy); if (p.tick(ms / 1000, chip ? busy : null, 3.4)) seen.push(p.step); s += ms / 1000; } return seen; };
    for (const chip of [true, false]) {
      const weak = new Pace(2); run(weak, 1, 30, chip); expect(STEPS[weak.step]!.dots).toBeLessThan(1.3); expect(STEPS[weak.step]!.fine).toBe(true);
      const strong = new Pace(4); run(strong, 12, 60, chip); expect(strong.step).toBe(0);
      // and does not go up and down for ever
      const middling = new Pace(2); run(middling, 2, 60, chip); expect(run(middling, 2, 60, chip).length).toBeLessThan(5);
    }
    // a chip that slows itself down when it has little to do still says it is busy
    const dozing = new Pace(5); for (let i = 0; i < 1500; i++) dozing.tick(0.0167, 12.4, 0.86); expect(STEPS[dozing.step]!.frills).toBe(true);
    // and one that slows down until thirty a second is just what it can do gets out of it again
    { const p = new Pace(6); let clock = 0.35, last = 0; for (let n = 0, s = 0; n < 4000; n++) { const d = STEPS[p.step]!, work = (4 + Math.min(1.98, d.dots) * 3.2 * (d.frills ? 1.2 : 1) * (d.fine ? 1.15 : 1)), busy = work / clock, ms = Math.ceil(busy / 16.7) * 16.7; clock += (Math.max(0.35, Math.min(1, clock * (busy / ms) / 0.66)) - clock) * 0.05; p.tick(ms / 1000, busy, 1.98); s += ms; last = ms; } expect(last).toBeLessThan(17); expect(STEPS[p.step]!.fine).toBe(true); }
    const crawling = new Pace(0); for (let i = 0; i < 400; i++) crawling.tick(0.1, null, 3.4); expect(crawling.step).toBe(STEPS.length - 1);
    // one hitch is not a slow device
    const p = new Pace(0); for (let i = 0; i < 400; i++) p.tick(i % 50 ? 0.0167 : 0.08, null, 3.4); expect(p.step).toBe(0);
  });

  it('has a keeper hold on to what he keeps, and nothing else', () => {
    const b = makeBody(), n = { hold: 0, push: 0, punch: 0 };
    for (const p of three) { const mo = new Motion(wholeMatch(p)), seen = new Set<string>(); for (let a = 1; a < p.ticks; a += 600) for (const i of [0, 11]) for (const m of [...mo.moves(i, a)]) {
      if ((m.kind !== 'dive' && m.kind !== 'gather') || !m.got || seen.has(`${i}:${m.t}`)) continue;
      seen.add(`${i}:${m.t}`); n[m.how]++;
      expect([1, 2, 3].some((k) => mo.hands(m.t + k) === i), `${m.kind} at ${m.t}`).toBe(m.how === 'hold');
      // down with it, he has it at his chest and not at arm's length
      if (m.kind === 'dive' && m.how === 'hold' && mo.hands(m.t + 9) === i) { pose(mo, i, m.t + 9, TALL, 3, b); const c = [0, 1, 2].map((k) => (b.at[J.hips * 3 + k]! + b.at[J.neck * 3 + k]! * 2) / 3); expect(Math.hypot(b.held[0] - c[0]!, b.held[1] - c[1]!, b.held[2] - c[2]!)).toBeLessThan(0.5); }
    } }
    expect(n.hold).toBeGreaterThan(3); expect(n.push + n.punch).toBeGreaterThan(2);
  });

  it('reaches a ball in the air with a long leg, and never folds one up against his chest', () => {
    const mo = new Motion(wholeMatch(p)), seen = new Set<string>(), b = makeBody(), q = (j: number): Vector3 => new Vector3(b.at[j * 3], b.at[j * 3 + 1], b.at[j * 3 + 2]), gaps: number[] = [], folds: number[] = [];
    for (let a = 1; a < p.ticks; a += 600) for (let i = 0; i < 22; i++) for (const m of [...mo.moves(i, a)]) {
      if ((m.kind !== 'kick' && m.kind !== 'lunge') || (m.z < 0.3 && m.kind === 'kick') || seen.has(`${i}:${m.t}`)) continue;
      seen.add(`${i}:${m.t}`); const leg = m.side > 0 ? 1 : 0;
      for (let t = m.t - 4; t <= m.t + 5; t += 0.5) {
        if (mo.move(i, t) !== m) continue;
        pose(mo, i, t, TALL, 3, b); if (!b.here) continue;
        const hip = q(J.hip + leg), fold = q(J.neck).sub(hip).angleTo(q(J.knee + leg).sub(hip)) * 57.3; expect(fold, `${m.kind} ${i} at ${t}`).toBeGreaterThan(40); folds.push(fold);
        if (t === m.t && m.kind === 'kick') gaps.push(Math.min(...[J.ankle + leg, J.toe + leg].map((j) => q(j).distanceTo(new Vector3(m.x, m.z + 0.125, m.y)))));
      }
    }
    // a knee may come right up for an instant on a high volley, but hardly ever
    expect(folds.filter((f) => f < 50).length).toBeLessThan(folds.length * 0.005);
    gaps.sort((x, y) => x - y); expect(gaps.length).toBeGreaterThan(10); expect(gaps[Math.floor(gaps.length * 0.8)]!).toBeLessThan(0.3);
  });

  it('has a boot at the ball each time a man running with it knocks it on', () => {
    const whole = wholeMatch(p), mo = new Motion(whole), b = makeBody(), w = where(), raw = (t: number, c: number): number => p.tape.pos[t * 47 + c]! / 100, gap: number[] = [];
    const pace = (t: number): number => Math.hypot(raw(t, 0) - raw(t - 1, 0), raw(t, 1) - raw(t - 1, 1)) * 10, off = (t: number, i: number): number => { mo.man(i, t, w); return Math.hypot(raw(t, 0) - w.x, raw(t, 1) - w.y); };
    for (let t = 200; t < 12000; t++) {
      const i = p.tape.owner(t); if (i < 0 || !p.tape.playing(t) || p.tape.owner(t - 1) !== i || p.tape.owner(t + 1) !== i || pace(t + 1) < pace(t) + 1 || mo.moves(i, t).some((m) => Math.abs(m.t - t) < 4)) continue;
      const d = off(t, i); if (d > 0.95 || d > off(t - 1, i) || d >= off(t + 1, i)) continue;
      mo.man(i, t, w); if (w.v < 4) continue; pose(mo, i, t, TALL, i, b); const at = mo.ball(t);
      gap.push(Math.min(...[J.toe, J.toe + 1].map((j) => Math.hypot(b.at[j * 3]! - at[0], b.at[j * 3 + 1]! - 0.11, b.at[j * 3 + 2]! - at[1]))));
    }
    gap.sort((x, y) => x - y); expect(gap.length).toBeGreaterThan(40); expect(gap[Math.floor(gap.length * 0.5)]!).toBeLessThan(0.2); expect(gap[Math.floor(gap.length * 0.9)]!).toBeLessThan(0.3);
  });
  it('swings at a volley without folding the knee shut', () => {
    const mo = new Motion(wholeMatch(p)), b = makeBody(), q = (j: number): Vector3 => new Vector3(b.at[j * 3], b.at[j * 3 + 1], b.at[j * 3 + 2]), bends: number[] = [], span = wholeMatch(p).tape.n;
    for (let i = 0; i < 22; i++) for (let from = 0; from < span; from += 300) for (const m of mo.moves(i, from)) {
      if (m.kind !== 'kick' || m.punt || m.z <= 0.5 || m.t < from || m.t >= from + 300) continue;
      const leg = m.side > 0 ? 1 : 0;
      for (let d = -2; d <= 2; d += 0.5) { if (mo.move(i, m.t + d) !== m) continue; pose(mo, i, m.t + d, TALL, i, b); const knee = q(J.knee + leg); bends.push(q(J.hip + leg).sub(knee).angleTo(q(J.ankle + leg).sub(knee)) * 57.3); }
    }
    expect(bends.length).toBeGreaterThan(20); expect(Math.min(...bends)).toBeGreaterThan(42);
  });
  it('bends knees and ankles only the way they go', () => {
    const mo = new Motion(wholeMatch(p)), b = makeBody(), q = (j: number): Vector3 => new Vector3(b.at[j * 3], b.at[j * 3 + 1], b.at[j * 3 + 2]), worst = { down: 0, up: 0, side: 0, knee: 1 }; let n = 0;
    const look = (i: number, t: number): void => {
      pose(mo, i, t, TALL, 3, b); if (!b.here) return;
      for (const leg of [0, 1]) {
        const knee = q(J.knee + leg), ankle = q(J.ankle + leg), shin = ankle.clone().sub(knee).normalize(), cap = new Vector3(...b.knees[leg]!), toe = q(J.toe + leg).sub(ankle).normalize();
        // the knee sticks out the way the kneecap faces
        const mid = knee.clone().sub(q(J.hip + leg).add(ankle).multiplyScalar(0.5)); if (mid.length() > 0.08) worst.knee = Math.min(worst.knee, mid.normalize().dot(cap));
        const front = cap.addScaledVector(shin, -cap.dot(shin)).normalize(), bend = Math.atan2(toe.dot(shin), toe.dot(front)) * 57.3; n++;
        if (q(J.toe + leg).y > 0.06) worst.down = Math.max(worst.down, bend); if (ankle.y > 0.4) worst.up = Math.max(worst.up, -bend);
        worst.side = Math.max(worst.side, Math.abs(Math.asin(toe.dot(front.cross(shin)))) * 57.3);
      }
    };
    for (let t = 1; t < p.ticks; t += 41) for (let i = 0; i < 22; i++) look(i, t);
    for (let a = 1; a < p.ticks; a += 900) for (let i = 0; i < 22; i++) for (const m of mo.moves(i, a)) for (let d = -3; d <= 3; d++) look(i, m.t + d);
    expect(n).toBeGreaterThan(10000); expect(worst.down).toBeLessThan(60); expect(worst.up).toBeLessThan(35); expect(worst.side).toBeLessThan(40); expect(worst.knee).toBeGreaterThan(0.6);
  });

  it('leaves a boot where it came down while he turns or stops over it', () => {
    const mo = new Motion(wholeMatch(p)), b = makeBody(), b2 = makeBody(), q = { here: false, x: 0, y: 0, phase: 0, v: 0, vx: 0, vy: 0, face: 0, af: 0, ar: 0 }, slid: number[] = [];
    for (let t = 20; t < p.ticks - 20; t += 7) for (let i = 1; i < 11; i++) {
      mo.man(i, t, q); if (!q.here || q.v < 2 || Math.hypot(q.af, q.ar) < 4 || mo.move(i, t) || mo.mood(i, t)) continue;
      // the middle of a step, on the left and then the right
      const at = (((q.phase % 1) + 1) % 1), leg = Math.abs(at - 0.09) < 0.04 ? 0 : Math.abs(at - 0.59) < 0.04 ? 1 : -1; if (leg < 0) continue;
      pose(mo, i, t, TALL, 3, b); pose(mo, i, t + 0.2, TALL, 3, b2); const j = (J.ankle + leg) * 3; slid.push(Math.hypot(b.at[j]! - b2.at[j]!, b.at[j + 2]! - b2.at[j + 2]!) / 0.02);
    }
    slid.sort((x, y) => x - y); expect(slid.length).toBeGreaterThan(100); expect(slid[slid.length >> 1]!).toBeLessThan(0.3);
  });

  it('leans on a man he is up against, and is knocked back by one who takes the ball off him', () => {
    const mo = new Motion(wholeMatch(p)), b = makeBody(), o = { k: 0, x: 0, y: 0 }, to: number[] = [], back: number[] = [], seen = new Set<string>();
    // how far his neck is from over his hips, that way
    const over = (x: number, y: number): number => ((b.at[3]! - b.at[0]!) * x + (b.at[5]! - b.at[2]!) * y) / (Math.hypot(x, y) || 1);
    for (let t = 2; t < p.ticks - 20; t += 3) for (let i = 0; i < 22; i++) {
      const j = mo.jolt(i, t); mo.rub(i, t, o);
      if (j && j.hard === 1 && !mo.move(i, j.t + 2) && !seen.has(`${i}:${j.t}`)) { seen.add(`${i}:${j.t}`); pose(mo, i, j.t + 2, TALL, i, b); back.push(over(j.x, j.y)); }
      else if (!j && o.k > 0.6 && !mo.move(i, t)) { pose(mo, i, t, TALL, i, b); to.push(over(o.x, o.y)); }
    }
    const mean = (xs: number[]): number => xs.reduce((x, y) => x + y, 0) / xs.length;
    expect(to.length).toBeGreaterThan(50); expect(mean(to)).toBeGreaterThan(0.02);
    expect(back.length).toBeGreaterThan(3); expect(mean(back)).toBeGreaterThan(0.05);
  });

  it('has a referee who keeps up with play, out of the way, and is in the same place however the film is cut', () => {
    const mo = new Motion(wholeMatch(p)), again = new Motion(wholeMatch(p)), o = where(), q = where(), b: [number, number, number] = [0, 0, 0]; let n = 0, close = 0, under = 0, fast = 0; const far: number[] = [];
    again.man(REF, 5000, q);
    for (let t = 2; t < 9000; t += 3) {
      mo.man(REF, t, o); mo.ball(t, b); n++; expect(o.here).toBe(true); far.push(Math.hypot(o.x - b[0], o.y - b[1]));
      if (far[far.length - 1]! < 2.5) under++; if (o.v > 9) fast++;
      for (let i = 0; i < 22; i++) { mo.man(i, t, q); if (q.here && Math.hypot(q.x - o.x, q.y - o.y) < 0.6) close++; }
    }
    far.sort((x, y) => x - y);
    expect(far[n >> 1]!).toBeLessThan(24); expect(under / n).toBeLessThan(0.01); expect(close / n).toBeLessThan(0.01); expect(fast / n).toBeLessThan(0.005);
    // either side of where two stretches of film meet
    for (const t of [600, 1200, 4800]) { mo.man(REF, t + 0.9, o); const x = o.x, y = o.y; mo.man(REF, t + 1.1, o); expect(Math.hypot(o.x - x, o.y - y)).toBeLessThan(0.4); }
    const falls: number[] = []; for (let t = 1; t < p.ticks; t += 600) for (let i = 0; i < 22; i++) for (const m of mo.moves(i, t)) if (m.kind === 'fall' && m.t >= t && m.t < t + 600) falls.push(m.t);
    expect(falls.length).toBeGreaterThan(2); expect(falls.filter((t) => mo.call(t + 4)?.blows).length / falls.length).toBeGreaterThan(0.8);
  });

  it('stands still with his feet apart', () => {
    const mo = new Motion(wholeMatch(p)), b = makeBody(), q = { here: false, x: 0, y: 0, phase: 0, v: 0, vx: 0, vy: 0, face: 0, af: 0, ar: 0 }; let n = 0;
    for (let t = 1; t < p.ticks; t += 53) for (let i = 0; i < 22; i++) {
      mo.man(i, t, q); if (!q.here || q.v > 0.25 || mo.move(i, t) || mo.pang(i, t)) continue;
      pose(mo, i, t, TALL, 3, b); if (!b.here) continue;
      n++; expect(Math.hypot(b.at[J.ankle * 3 + 3]! - b.at[J.ankle * 3]!, b.at[J.ankle * 3 + 5]! - b.at[J.ankle * 3 + 2]!), `${i} at ${t}`).toBeGreaterThan(0.14);
    }
    expect(n).toBeGreaterThan(100);
  });

  it('has them take a miss to heart, but not a goal', () => {
    const mo = new Motion(wholeMatch(p)), goals = p.tape.events.filter((e) => e.kind === 'goal'); let n = 0;
    for (let t = 1; t < p.ticks; t += 10) for (let i = 0; i < 22; i++) {
      const g = mo.pang(i, t); if (!g || g.kind !== 'rue') continue;
      n++; expect(i % 11).toBeGreaterThan(0); expect(goals.some((e) => Math.abs(e.t - g.t) < 8)).toBe(false);
    }
    expect(n).toBeGreaterThan(5);
  });

  it('never asks a graphics chip for a power of something that could be below nothing', () => {
    // many have no answer to that, and leave a black dot; the machines these tests run on do not show it
    for (const f of ['men', 'hair', 'turf', 'shade', 'lens', 'ground', 'cloth', 'stage']) {
      const s = readFileSync(`src/match/three/${f}.ts`, 'utf8');
      expect([...s.matchAll(/(?<![\w.])pow\((?!\)|max\().{0,40}/g)].map((x) => x[0]), f).toEqual([]);
    }
  });

  it('tells straight hair from curls in a portrait', () => {
    const paint = (shade: (x: number, y: number) => number): number => { const px = new Uint8ClampedArray(200 * 240 * 4); for (let y = 0; y < 240; y++) for (let x = 0; x < 200; x++) { const v = y > 50 ? 180 : shade(x, y); px.set([v, v * 0.8, v * 0.6, 255], (y * 200 + x) * 4); } return study(px, 200).curl; };
    expect(paint((x) => 60 + 30 * Math.sin(x))).toBeLessThan(0.1);
    expect(paint((x, y) => 60 + 30 * Math.sin(x) * Math.sin(y))).toBeGreaterThan(0.9);
  });

  it('builds a ground to fit the number of seats', () => {
    const at = [7000, 20000, 30000, 55000].map(plan);
    for (let i = 1; i < at.length; i++) { expect(at[i]!.back).toBeGreaterThan(at[i - 1]!.back); expect(at[i]!.roof).toBeGreaterThan(at[i - 1]!.roof); }
    expect(at.map((p) => p.tiers.length)).toEqual([1, 1, 1, 2]);
    expect(at.map((p) => p.corners)).toEqual([false, false, true, true]);
  });

  it('has nobody going about with his shoulders behind his hips, and runs backwards by reaching back', () => {
    const x = wholeMatch(p), m = new Motion(x), b = makeBody(), w = where(); let back = 0, all = 0; const lean: number[] = [];
    for (let i = 0; i < 22; i++) for (let t = x.a + 5; t < x.a + 3000; t += 3) {
      m.man(i, t, w); if (!w.here || m.party(t) || m.move(i, t) || m.jolt(i, t)) continue;
      pose(m, i, t, TALL, i * 37, b); const c = Math.cos(w.face), s = Math.sin(w.face), ahead = (j: number): number => (b.at[j * 3]! - b.at[0]!) * c + (b.at[j * 3 + 2]! - b.at[2]!) * s;
      lean.push(Math.atan2(ahead(J.neck), b.at[J.neck * 3 + 1]! - b.at[1]!));
      // a foot in the air in front of him is a goose step
      if (w.v > 2 && w.vx * c + w.vy * s < -0.8 * w.v) for (const q of [0, 1]) { all++; if (b.at[(J.ankle + q) * 3 + 1]! > 0.25 && ahead(J.ankle + q) > 0.3) back++; }
    }
    lean.sort((x, y) => x - y); expect(lean[Math.floor(lean.length / 2)]!).toBeGreaterThan(0.03); expect(lean[Math.floor(lean.length / 20)]!).toBeGreaterThan(-0.1);
    expect(all).toBeGreaterThan(20); expect(back / all).toBeLessThan(0.02);
  });

  it('has an assistant on each touchline, level with play, who flags when it stops', () => {
    const x = wholeMatch(p), m = new Motion(x), w = where(), o = where(); let far = 0, n = 0, bump = 0; const seen: Array<{ i: number; t: number; up: number }> = [];
    for (const i of [REF + 1, REF + 2]) for (let t = x.a + 5; t < x.b - 5; t++) {
      const c = m.call(t, i); if (c?.t === t) seen.push({ i, t, up: c.up! }); if (t % 5) continue;
      m.man(i, t, w); n++; expect(w.here).toBe(true);
      // never on the pitch, never in the other man's half, and never quicker than he could be
      const near = i === REF + 1; expect(near ? -w.y : w.y - H).toBeGreaterThan(0.5); if (near ? w.x < W / 2 - 0.5 : w.x > W / 2 + 0.5) far++; if (w.v > 8) far++;
      for (let j = 0; j < 22; j++) { m.man(j, t, o); if (o.here && Math.hypot(o.x - w.x, o.y - w.y) < 0.5) bump++; }
    }
    expect(far).toBe(0); expect(bump / n).toBeLessThan(0.005);
    const offs = p.tape.events.filter((e) => e.kind === 'offside').map((e) => e.t), up = seen.filter((c) => c.up === 7);
    expect(seen.length).toBeGreaterThan(20); for (const c of up) expect(offs.some((t) => Math.abs(t - c.t) < 8)).toBe(true);
    // the same wherever the film is joined
    const a = new Motion(x), b = new Motion(x), q = where(); a.man(REF + 1, 590, w); b.man(REF + 1, 1900, w); for (const t of [700, 1150, 1250]) { a.man(REF + 1, t, w); b.man(REF + 1, t, q); expect(Math.hypot(w.x - q.x, w.y - q.y)).toBeLessThan(0.05); }
  });
});
