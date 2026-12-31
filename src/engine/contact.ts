/** Bodies meeting the ball, and each other. */
import { chance, gauss, rand } from './rng.ts';
import { Act, type MatchState, type MP, type Side } from './types.ts';
import { CY, W, c01, clamp, dist, from, fx, fy, hyp, nearestOpp, pressureOn, sig, threat, xgFrom, H } from './pitch.ts';
import { annoy, ef, learn, learnDuel, lift, steadiness } from './mind.ts';
import { loft, predict } from './ball.ts';
import { keeperOf, keeperOut, shotBlockers, spotValue } from './onball.ts';
import { HABIT_OF, armKeeper, isPass, strikeClear, strikeShot } from './kick.ts';
import { emit } from './log.ts';
import { foul, offside } from './rules.ts';
import { homeSpot } from './offball.ts';

// ── Winning and losing the ball ─────────────────────────────────────────────

export function gain(S: MatchState, p: MP, how: 'control' | 'tackle' | 'claim' | 'save' | 'restart'): void {
  const b = S.ball;
  const k = b.kicker;
  const from_ = k >= 0 ? S.P[k]! : null;
  if (from_ && isPass(b.kind) && how !== 'restart') {
    const habit = HABIT_OF[b.kind as keyof typeof HABIT_OF];
    if (from_.side === p.side && from_ !== p) {
      from_.st.passesOk++;
      if (b.kind === 'cross') from_.st.crossesOk++;
      const added = threat(S, p.side, p.x, p.y) - threat(S, p.side, b.fromX, b.fromY);
      from_.st.threat += added;
      if (fx(S, p.side, p.x) - fx(S, p.side, b.fromX) > 10) from_.st.progressive++;
      if (habit) learn(from_, habit, true, b.p, 1 + Math.max(0, added) * 12);
      if (added > 0.03) lift(from_, 0.05);
      from_.bonds[p.id] = c01((from_.bonds[p.id] ?? 0.2) + 0.0011 * (1 - (from_.bonds[p.id] ?? 0.2)));
      p.bonds[from_.id] = c01((p.bonds[from_.id] ?? 0.2) + 0.0008 * (1 - (p.bonds[from_.id] ?? 0.2)));
      p.ax = from_.idx; p.ay = S.tick + 90;
      S.passChain++;
      emit(S, 'got', p, from_, added, b.kind, b.fromX, b.fromY);
      if (b.target >= 0 && S.P[b.target]!.act === Act.RUN && b.target === p.idx) learn(p, 'runBehind', true, 0.1, 1.6);
      // he came short for it: did he find room there?
      else if (how === 'control' && p.pos !== 'GK' && hyp(p.x - b.fromX, p.y - b.fromY) < 20 && homeSpot(S, p, true).x - fx(S, p.side, p.x) > 5) learn(p, 'dropShort', pressureOn(S, p) < 0.45, 0.6, 1.2);
    } else if (from_.side !== p.side) {
      if (habit) learn(from_, habit, false, b.p, 1.6);
      from_.st.lost++;
      lift(from_, -0.022);
      annoy(from_, 0.018);
      if (b.target >= 0) {
        const t = S.P[b.target]!;
        if (t.act === Act.RUN) learn(t, 'runBehind', false, 0.1, 1.2);
        annoy(t, 0.01);
      }
      if (how === 'control') {
        p.st.interceptions++;
        lift(p, 0.035);
        emit(S, 'intercept', p, from_, 0, b.kind);
      }
    }
  }
  if (S.poss !== p.side) {
    S.poss = p.side;
    S.turnover = S.tick;
    S.passChain = 0;
    p.st.won++;
    p.ax = -1;
  }
  b.own = p.idx; b.last = p.idx; b.lastSide = p.side;
  b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.curl = 0; b.kind = ''; b.xg = 0; b.sp = -1; b.offs = 0; b.target = -1;
  b.hands = how === 'claim' || how === 'save' ? 1 : 0;
  p.st.touches++;
  p.gotAt = S.tick;
  p.kick = null;
  p.act = Act.HOLD;
  const wait = b.hands ? 18 + rand(S.rng) * 28 * (1.2 - S.teams[p.side].tactic.tempo)
    : how === 'tackle' ? 3 : 1 + rand(S.rng) * 3.5 * (1.4 - p.sk.anticipation) + lookUp(S, p);
  p.think = S.tick + Math.round(wait);
  if (wait > 6 && !b.hands && p.pos !== 'GK') {
    // a stroll into the space in front of him while he looks
    const g = S.dir[p.side] > 0 ? 1 : -1;
    p.tx = clamp(p.x + g * 4.5, 1, W - 1); p.ty = clamp(p.y + (CY - p.y) * 0.06, 1, H - 1); p.urg = 0.33; p.act = Act.CARRY;
  } else if (!b.hands) { p.tx = p.x + p.vx * 0.3; p.ty = p.y + p.vy * 0.3; p.urg = 0.3; }
  S.path.n = 0;
}

/** With nobody near him a man takes a touch and lifts his head. */
function lookUp(S: MatchState, p: MP): number {
  const calm = Math.max(0, 1 - 1.5 * pressureOn(S, p));
  const hurry = 0.6 * p.md.tempo + 0.7 * S.teams[p.side].tactic.tempo;
  return calm * (13 + 36 * rand(S.rng)) * Math.max(0.15, 1.45 - hurry);
}

function spill(S: MatchState, p: MP, keep: number, spread: number, pop: number): void {
  const b = S.ball, R = S.rng;
  const v = Math.min(9, hyp(b.vx, b.vy) * keep + 1.2 + rand(R) * 2);
  const a = Math.atan2(b.vy, b.vx) + gauss(R) * spread;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
  b.vz = pop * rand(R); b.curl = 0;
  const wasPass = isPass(b.kind);
  if (wasPass && S.P[b.kicker] && S.P[b.kicker]!.side === p.side && p.idx !== b.kicker) {
    // he found him, the touch let him down
    S.P[b.kicker]!.st.passesOk++;
  } else if (wasPass) S.P[b.kicker]!.st.lost++;
  b.kind = ''; b.xg = 0; b.sp = -1; b.offs = 0; b.target = -1;
  b.own = -1; b.last = p.idx; b.lastSide = p.side;
  p.st.touches++;
  p.busy = S.tick + 3;
  predict(S);
}

const C: Array<{ p: MP; d: number; f: number; z: number }> = [];

/** A free ball has just moved from (x0,y0,z0). Does anyone get a piece of it? */
export function freeTouches(S: MatchState, x0: number, y0: number, z0: number): void {
  const b = S.ball, R = S.rng;
  const ddx = b.x - x0, ddy = b.y - y0;
  const l2 = ddx * ddx + ddy * ddy || 1e-6;
  const isShot = b.kind === 'shot' || b.kind === 'header';

  // the keeper's big moment
  if (b.sp >= 0) {
    const k = keeperOf(S, (1 - b.lastSide) as Side);
    if (k && (k.tx - b.x) * b.vx + (k.ty - b.y) * b.vy <= 0) {
      const p = b.sp;
      b.sp = -1;
      if (rand(R) < p) { save(S, k); return; }
    }
  }

  C.length = 0;
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.off || p.busy > S.tick || p.down > S.tick) continue;
    if (i === b.kicker && S.tick - b.kickedAt < 5) continue;
    if (isShot && (p.side === b.lastSide || p.pos === 'GK')) continue;
    const rx = p.x - x0, ry = p.y - y0;
    if (rx * rx + ry * ry > 30) continue;
    const f = clamp((rx * ddx + ry * ddy) / l2, 0, 1);
    const d = hyp(rx - ddx * f, ry - ddy * f);
    const z = z0 + (b.z - z0) * f;
    let reach = (p.side === b.lastSide || b.kind === '' || b.kind === 'clear' ? 0.85 : 0.84 + 0.2 * dugIn(S, p)) + 0.2 * p.sk.agility + (i === b.target ? 0.25 : 0);
    let top = p.height + 0.18 + 0.5 * p.sk.jumping;
    if (p.pos === 'GK' && inOwnBox(S, p)) { reach = 1.35 + 0.4 * p.sk.command; top = 2.75; }
    if (isShot) reach = 0.68 + 0.28 * p.sk.positioning;
    if (d > reach || z > top) continue;
    // a ball rising off the boot is past you before you can think
    if (!isShot && p.side !== b.lastSide && b.kind !== '' && S.tick - b.kickedAt < 4 && hyp(p.x - b.fromX, p.y - b.fromY) < 3.2) {
      // the passer plays it round him; now and then he sticks out a leg
      const block = z > 0.45 ? 0.05 : 0.07 + 0.1 * p.sk.anticipation;
      if (b.kind === 'cross' && chance(R, 0.27 + 0.14 * p.sk.positioning)) { deflectWide(S, p); return; }
      if (!chance(R, block)) { p.busy = S.tick + 3; continue; }
    }
    C.push({ p, d: d / reach, f, z });
  }
  if (C.length === 0) return;
  C.sort((a, z) => a.f + a.d * 0.35 - (z.f + z.d * 0.35));

  // flagged?
  for (const c of C) {
    if (c.p.side === b.lastSide && b.offs & (1 << (c.p.idx % 11))) { offside(S, c.p); return; }
  }

  if (isShot) {
    for (const c of C) {
      if (hyp(c.p.x - b.fromX, c.p.y - b.fromY) < 0.7) continue;
      if (chance(R, 0.46 + 0.25 * c.p.sk.positioning + 0.15 * c.p.md.aggression)) { block(S, c.p); return; }
      c.p.busy = S.tick + 5;
    }
    return;
  }

  const first = C[0]!;
  if (first.z > 1.15) { aerial(S, first.p, first.z); return; }

  // a genuine fifty-fifty
  const rival = C.find((c) => c.p.side !== first.p.side && c.z <= 1.15);
  let order = C;
  if (rival) {
    const w = (c: { p: MP; d: number }): number =>
      0.4 * c.p.sk.strength + 0.35 * c.p.sk.anticipation + 0.25 * c.p.md.aggression - 0.7 * c.d + (c.p.idx === b.target ? 0.22 : 0) + gauss(R) * 0.2;
    if (w(rival) > w(first)) order = [rival, ...C.filter((c) => c !== rival)];
  }
  for (const c of order) {
    if (c.z > 1.15) continue;
    if (meet(S, c.p, c.d, c.z)) return;
  }
}

/** Off a shin and out of play, more often than not. */
function deflectWide(S: MatchState, p: MP): void {
  const b = S.ball, R = S.rng;
  noteCutOut(S, p);
  const out = -S.dir[p.side];
  const near = fx(S, p.side, b.x) < 24;
  const a = near && chance(R, 0.62) ? Math.atan2((b.y > CY ? 1 : -1) * (0.3 + rand(R)), out * (1.2 + rand(R))) : Math.atan2(b.y > CY ? 1 : -1, (rand(R) - 0.5) * 1.6);
  const v = 7 + rand(R) * 6;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = rand(R) * 4; b.curl = 0;
  b.own = -1; b.last = p.idx; b.lastSide = p.side; b.kicker = -1; b.kind = ''; b.target = -1; b.offs = 0; b.sp = -1; b.xg = 0;
  p.st.clearances++; p.st.touches++;
  p.busy = S.tick + 5;
  predict(S);
}

/** Defenders near their own goal are set, facing the play and have less grass to cover. */
function dugIn(S: MatchState, p: MP): number {
  // and numbers behind the ball make everybody's job easier
  return c01((40 - fx(S, p.side, p.x)) / 26) * (0.4 + 1.5 * c01((S.teams[p.side].behind - 4.5) / 4.5));
}

function inOwnBox(S: MatchState, p: MP): boolean {
  return fx(S, p.side, p.x) < 17 && Math.abs(p.y - CY) < 20.5;
}

/** One man, one ball along the floor or bouncing. Returns true if he changed its course. */
function meet(S: MatchState, p: MP, d: number, z: number): boolean {
  const b = S.ball, R = S.rng;
  const vr = hyp(b.vx - p.vx, b.vy - p.vy);
  const press = Math.min(1.4, pressureOn(S, p));
  const mine = p.side === b.lastSide;
  if (p.pos === 'GK' && inOwnBox(S, p)) {
    const legal = !(mine && isPass(b.kind) && b.kind !== 'headerPass');
    if (chance(R, 0.9 + 0.08 * p.sk.handling - Math.max(0, vr - 14) * 0.02)) {
      if (legal && b.kind !== 'short' && b.kind !== '') { p.st.claims++; }
      gain(S, p, legal ? 'claim' : 'control');
      return true;
    }
    spill(S, p, 0.25, 0.9, 1.5);
    return true;
  }
  const ax = fx(S, p.side, b.x), ay = fy(S, p.side, b.y);
  const gd = hyp(W - ax, ay - CY);
  // a marker on his back gets a foot in
  if (b.kind !== '' && mine) {
    const o = nearestOpp(S, p);
    const q = o.i >= 0 ? S.P[o.i]! : null;
    if (q && o.d < 1.9 && q.busy <= S.tick && q.down <= S.tick) {
      const edge = 0.9 * (ef(q, 'marking') - 0.55) + 0.45 * ef(q, 'marking') + 0.3 * ef(q, 'anticipation') + 0.25 * ef(q, 'strength') - 0.4 * ef(p, 'strength') - 0.35 * ef(p, 'technique') - 0.25 * ef(p, 'agility');
      const own = 0.36 * dugIn(S, q);
      if (chance(R, clamp((0.46 + own) * (1 - o.d / 2.3) + 0.6 * edge, 0.03, 0.85))) {
        if (chance(R, (0.1 + 0.14 * q.md.aggression - 0.1 * q.sk.marking) * (inOwnBox(S, q) ? 0.45 : 1))) { creditPass(S, p); foul(S, q, p, 0.2); return true; }
        q.st.interceptions++;
        lift(q, 0.03); annoy(p, 0.03);
        p.busy = S.tick + 4;
        if (chance(R, 0.35 + 0.25 * q.sk.technique)) { gain(S, q, 'control'); return true; }
        const under = fx(S, q.side, q.x) < 24;
        if (under && chance(R, 0.3)) { deflectWide(S, q); return true; }
        if (under && chance(R, 0.75)) { noteCutOut(S, q); clearIt(S, q); return true; }
        noteCutOut(S, q);
        spill(S, q, 0.3, 1.2, 1);
        return true;
      }
    }
  }
  // first-time finish
  if (gd < 17 && p.pos !== 'GK') {
    const blk = shotBlockers(S, p.side, b.x, b.y);
    const xg = xgFrom(ax, ay, blk, press, false, keeperOut(S, p.side, b.x, b.y));
    const now = xg * (0.65 + 0.7 * ef(p, 'finishing')) * Math.exp(0.7 * (p.md.ego - 0.5) + 0.6 * p.hab[7]!);
    const later = spotValue(S, p.side, b.x, b.y) * (1.05 - 0.45 * Math.min(1, press));
    if (chance(R, sig((now - later) / 0.035 - 0.6 + press))) {
      // did he connect
      if (chance(R, 0.94 - Math.max(0, vr - 9) * 0.02 * (1.3 - p.sk.technique) - z * 0.12)) {
        creditPass(S, p);
        S.poss = p.side;
        strikeShot(S, p, false, true);
        return true;
      }
      p.busy = S.tick + 5;
      return false;
    }
  }
  if (mine || b.kind === '' || b.kind === 'clear') {
    const tech = ef(p, 'technique');
    const pc = clamp(1.035 - 0.021 * Math.max(0, vr - 6) * (1.35 - tech) - 0.24 * press * (1.25 - tech) - (z > 0.35 ? 0.08 * (1.3 - tech) : 0), 0.25, 0.995);
    if (chance(R, pc)) { gain(S, p, 'control'); return true; }
    spill(S, p, 0.28, 0.8, z > 0.3 ? 1.6 : 0.4);
    lift(p, -0.03);
    return true;
  }
  // cutting out their pass
  const read = clamp(0.93 + 0.22 * dugIn(S, p) + 0.75 * (0.55 * ef(p, 'anticipation') + 0.45 * ef(p, 'positioning') - 0.5) - 0.036 * Math.max(0, vr - 6) - 0.35 * d, 0.06, 0.95);
  if (chance(R, read)) {
    if (chance(R, clamp(1.02 - 0.024 * Math.max(0, vr - 7) * (1.3 - p.sk.technique), 0.3, 0.98))) {
      gain(S, p, 'control');
      // under the cosh he may just lash it
      if (fx(S, p.side, p.x) < 20 && press > 0.45 && chance(R, 0.5 * (1.3 - p.md.composure))) {
        clearIt(S, p);
      }
    } else {
      p.st.interceptions++;
      spill(S, p, 0.35, 0.9, 1);
    }
    return true;
  }
  p.busy = S.tick + 4;
  return false;
}

function clearIt(S: MatchState, p: MP): void {
  const side = p.side, cx = clamp(fx(S, side, p.x) + 42, 0, W - 8);
  if (S.poss !== side) { S.poss = side; S.turnover = S.tick; S.passChain = 0; }
  strikeClear(S, p, S.dir[side] > 0 ? cx : W - cx, clamp(p.y + (p.y < CY ? -12 : 12), 3, H - 3), false);
}

/** A pass that is struck first time never gets controlled, but it still found him. */
function creditPass(S: MatchState, p: MP): void {
  const b = S.ball;
  if (b.kicker < 0 || !isPass(b.kind)) return;
  const q = S.P[b.kicker]!;
  if (q.side !== p.side || q === p) return;
  q.st.passesOk++;
  if (b.kind === 'cross') q.st.crossesOk++;
  const h = HABIT_OF[b.kind as keyof typeof HABIT_OF];
  if (h) learn(q, h, true, b.p, 3);
  emit(S, 'got', p, q, 0, b.kind, b.fromX, b.fromY);
  p.ax = q.idx; p.ay = S.tick + 20;
}

// ── In the air ──────────────────────────────────────────────────────────────

function aerial(S: MatchState, lead: MP, z: number): void {
  const b = S.ball, R = S.rng;
  const up: MP[] = [];
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.off || p.busy > S.tick || p.down > S.tick || (i === b.kicker && S.tick - b.kickedAt < 5)) continue;
    const gk = p.pos === 'GK' && inOwnBox(S, p);
    const top = gk ? 2.8 : p.height + 0.18 + 0.5 * p.sk.jumping;
    if (hyp(p.x - b.x, p.y - b.y) < (gk ? 1.9 : 1.5) && z <= top + 0.12) up.push(p);
  }
  if (!up.includes(lead)) up.push(lead);
  const both = up.some((p) => p.side === 0) && up.some((p) => p.side === 1);
  if (!both) {
    const p = lead;
    const danger = fx(S, p.side, p.x) < 22 || hyp(W - fx(S, p.side, p.x), p.y - CY) < 14;
    const near = nearestOpp(S, p).d;
    if (p.pos === 'GK' && inOwnBox(S, p)) { p.st.claims++; gain(S, p, 'claim'); emit(S, 'claim', p); return; }
    if (!danger && near > 2.2) {
      // let it drop, or take it on the chest
      if (z > 1.65) return;
      if (chance(R, 0.62 + 0.36 * ef(p, 'technique'))) gain(S, p, 'control');
      else spill(S, p, 0.25, 0.8, 1.2);
      return;
    }
  }
  let best = up[0]!, bs = -9;
  for (const p of up) {
    let s = 0.42 * ef(p, 'heading') + 0.34 * ef(p, 'jumping') + (p.height - 1.8) * 1.9 + 0.24 * p.sk.strength + 0.14 * p.sk.anticipation
      - 0.18 * hyp(p.x - b.x, p.y - b.y) + 0.06 * p.md.aggression + gauss(R) * 0.15;
    if (p.pos === 'GK' && inOwnBox(S, p)) s += 0.22 + 0.5 * p.sk.command;
    else if (p.side !== b.lastSide && fx(S, p.side, p.x) < 45) s += 0.4; // facing it, running onto it
    if (s > bs) { bs = s; best = p; }
  }
  if (both) {
    for (const p of up) {
      if (p !== best) {
        p.busy = S.tick + 5;
        if (p.side !== best.side) {
          p.st.aerials++;
          if (chance(R, (0.05 + 0.07 * p.md.aggression * S.ref.strict) * (inOwnBox(S, p) ? 0.45 : 1))) { foul(S, p, best, 0.25); return; }
        }
      }
    }
    if (up.some((p) => p.side !== best.side)) {
      best.st.aerials++; best.st.aerialsOk++;
      if (best.pos !== 'GK') emit(S, 'aerial', best, up.find((p) => p.side !== best.side) ?? null);
    }
  }
  const p = best;
  if (p.pos === 'GK' && inOwnBox(S, p)) {
    if (chance(R, 0.68 + 0.28 * p.sk.handling)) { p.st.claims++; gain(S, p, 'claim'); emit(S, 'claim', p); return; }
    punch(S, p);
    return;
  }
  headIt(S, p, both);
}

function headIt(S: MatchState, p: MP, contested: boolean): void {
  const b = S.ball, R = S.rng, side = p.side;
  const ax = fx(S, side, b.x), ay = fy(S, side, b.y);
  const gd = hyp(W - ax, ay - CY);
  const press = Math.min(1.2, pressureOn(S, p));
  const wasTheirs = b.lastSide !== side;
  if (gd < 15 && ax < W - 0.8) {
    const xg = xgFrom(ax, ay, shotBlockers(S, side, b.x, b.y) * 0.5, press, true, keeperOut(S, side, b.x, b.y));
    if (xg > 0.03 && chance(R, clamp(0.3 + xg * 5 + 0.3 * (p.md.ego - 0.5), 0.3, 0.97))) {
      creditPass(S, p);
      S.poss = side;
      strikeShot(S, p, true, true);
      return;
    }
  }
  if (wasTheirs) noteCutOut(S, p); else creditPass(S, p);
  if (ax < 30 && (contested || wasTheirs)) {
    if (S.poss !== side) { S.poss = side; S.turnover = S.tick; S.passChain = 0; }
    const cx = clamp(ax + 18, 0, W);
    if (ax < 16 && contested && chance(R, 0.55)) { deflectWide(S, p); return; }
    strikeClear(S, p, S.dir[side] > 0 ? cx : W - cx, clamp(b.y + (b.y < CY ? -10 : 10) * (0.4 + rand(R)), 2, H - 2), true);
    return;
  }
  // knock it to someone
  let best: MP | null = null, bv = -1;
  for (let i = from(side), e = i + 11; i < e; i++) {
    const q = S.P[i]!;
    if (q === p || q.off || q.pos === 'GK') continue;
    const d = dist(p, q);
    if (d < 3 || d > 19) continue;
    const v = spotValue(S, side, q.x, q.y) * (1 - 0.022 * d) + 0.004 * Math.min(1, nearestOpp(S, q).d / 5) + rand(R) * 0.006 * (1.3 - p.sk.vision);
    if (v > bv) { bv = v; best = q; }
  }
  if (S.poss !== side) { S.poss = side; S.turnover = S.tick; S.passChain = 0; }
  const tx = best ? best.x + best.vx * 0.7 : b.x + S.dir[side] * 8, ty = best ? best.y + best.vy * 0.7 : b.y;
  const d = Math.max(2, hyp(tx - b.x, ty - b.y));
  const a = Math.atan2(ty - b.y, tx - b.x) + gauss(R) * (0.09 + 0.2 * (1 - ef(p, 'heading'))) * steadiness(S, p, press);
  const l = loft(d, 0, 0.5 + 0.035 * d, b.z, 0.2);
  b.vx = Math.cos(a) * l.vh; b.vy = Math.sin(a) * l.vh; b.vz = l.vz; b.curl = 0;
  b.own = -1; b.last = p.idx; b.lastSide = side; b.kicker = p.idx; b.kickedAt = S.tick; b.kind = 'headerPass';
  b.target = best ? best.idx : -1; b.fromX = b.x; b.fromY = b.y; b.p = 0.6; b.xg = 0; b.sp = -1; b.offs = 0;
  p.busy = S.tick + 3;
  p.st.passes++; p.st.touches++;
  predict(S);
}

function noteCutOut(S: MatchState, p: MP): void {
  const b = S.ball;
  if (b.kicker < 0 || !isPass(b.kind)) return;
  const q = S.P[b.kicker]!;
  if (q.side === p.side) return;
  q.st.lost++;
  const h = HABIT_OF[b.kind as keyof typeof HABIT_OF];
  if (h) learn(q, h, false, b.p, 1.2);
}

function punch(S: MatchState, k: MP): void {
  const b = S.ball, R = S.rng;
  const a = Math.atan2((b.y - CY) * 0.6 + gauss(R) * 6, S.dir[k.side] * 12);
  const v = 9 + rand(R) * 4;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 4 + rand(R) * 2; b.curl = 0;
  b.own = -1; b.last = k.idx; b.lastSide = k.side; b.kicker = k.idx; b.kickedAt = S.tick; b.kind = 'clear'; b.target = -1; b.offs = 0; b.sp = -1; b.xg = 0;
  k.busy = S.tick + 6;
  predict(S);
  emit(S, 'claim', k, null, 0, 'punch');
}

// ── Shots stopped ───────────────────────────────────────────────────────────

function save(S: MatchState, k: MP): void {
  const b = S.ball, R = S.rng;
  const sh = S.shotFrom;
  const shooter = sh ? S.P[sh.shooter]! : null;
  const v = hyp(b.vx, b.vy);
  k.act = Act.DIVE;
  k.x += clamp(b.x - k.x, -2, 2) * 0.8; k.y += clamp(b.y - k.y, -2.6, 2.6) * 0.85;
  const on = !!sh?.on;
  if (on) {
    k.st.saves++;
    if (shooter) {
      shooter.st.onTarget++;
      learnShot(S, shooter, false, sh!.xg);
      lift(shooter, 0.015);
      if (sh!.xg > 0.3) annoy(shooter, 0.12);
    }
    lift(k, 0.05 + 0.2 * (sh?.xg ?? 0));
    emit(S, 'save', k, shooter, sh?.xg ?? 0);
  }
  const hold = chance(R, clamp(0.34 + 0.5 * ef(k, 'handling') - Math.max(0, v - 13) * 0.032, 0.06, 0.94));
  if (hold) { k.down = S.tick + 6; gain(S, k, 'save'); return; }
  // pushed away: wide if he can
  const out = S.dir[k.side];
  const wide = b.y > CY ? 1 : -1;
  const behind = chance(R, 0.64 + 0.22 * k.sk.handling);
  const a = behind ? Math.atan2(wide * 5, -out * 3.2) : Math.atan2(wide * (2 + 4 * rand(R)), out * (1 + 5 * rand(R)));
  const nv = 5 + rand(R) * 5;
  b.vx = Math.cos(a) * nv; b.vy = Math.sin(a) * nv; b.vz = 1 + rand(R) * 3; b.curl = 0;
  if (behind) b.y += wide * Math.max(0, 4.2 - Math.abs(b.y - CY));
  b.own = -1; b.last = k.idx; b.lastSide = k.side; b.kicker = -1; b.kind = ''; b.target = -1; b.offs = 0; b.sp = -1; b.xg = 0;
  k.down = S.tick + 9; k.busy = S.tick + 11;
  predict(S);
}

export function learnShot(S: MatchState, p: MP, scored: boolean, xg: number): void {
  const b = S.ball;
  const box = fx(S, p.side, b.fromX) > W - 17;
  learn(p, box ? 'shootBox' : 'shootFar', scored, xg, scored ? 4 : 1.6);
}

function block(S: MatchState, p: MP): void {
  const b = S.ball, R = S.rng;
  const sh = S.shotFrom;
  p.st.blocks++;
  lift(p, 0.04);
  if (sh) {
    const q = S.P[sh.shooter]!;
    learnShot(S, q, false, sh.xg);
    annoy(q, 0.04);
    emit(S, 'block', p, q, sh.xg);
  }
  const a = Math.atan2(b.vy, b.vx);
  const through = chance(R, 0.3);
  const skew = !through && chance(R, 0.72);
  const na = through ? a + gauss(R) * 0.35 : skew ? a + (rand(R) < 0.5 ? 1 : -1) * (0.7 + 0.5 * rand(R)) : a + Math.PI + gauss(R) * 0.9;
  const v = hyp(b.vx, b.vy) * (through ? 0.6 : skew ? 0.55 : 0.28);
  b.vx = Math.cos(na) * v; b.vy = Math.sin(na) * v; b.vz = rand(R) * 4;
  const xg = b.xg, shooterSide = (1 - p.side) as Side;
  b.own = -1; b.last = p.idx; b.lastSide = p.side; b.kicker = -1; b.kind = ''; b.target = -1; b.offs = 0; b.sp = -1; b.xg = 0;
  p.busy = S.tick + 5;
  predict(S);
  if (through) {
    // still travelling at goal: the keeper has to start again
    b.kind = 'shot'; b.lastSide = shooterSide; b.xg = xg;
    armKeeper(S);
    b.sp *= 0.8;
    b.lastSide = shooterSide;
  }
}

// ── Challenges ──────────────────────────────────────────────────────────────

/** Somebody has the ball at his feet. Who is trying to take it off him? */
export function duels(S: MatchState): void {
  const b = S.ball, R = S.rng;
  if (b.own < 0 || b.hands) return;
  const c = S.P[b.own]!;
  const s = from((1 - c.side) as Side);
  for (let i = s; i < s + 11; i++) {
    const d = S.P[i]!;
    if (d.off || d.busy > S.tick || d.down > S.tick) continue;
    const gap = dist(c, d);
    if (gap > 2.1) continue;
    if (c.act === Act.TAKE_ON && c.who === i) {
      if (gap < 1.8 && challenge(S, d, c, true)) return;
      continue;
    }
    if (gap > 1.5) continue;
    const behind = Math.cos(Math.atan2(d.y - c.y, d.x - c.x) - c.face) < -0.2;
    let rate = 0.064 * (0.55 + 0.95 * d.md.aggression) * (d.act === Act.PRESS ? 1.25 : 0.55);
    if (behind) rate *= 0.75 - 0.35 * c.sk.strength;
    rate *= 1 - 0.45 * Math.max(0, d.respect[c.idx % 11]!);
    if (d.yellow) rate *= 0.55 + 0.4 * (1 - d.md.discipline);
    if (inOwnBox(S, d)) rate *= 1.25;
    if (chance(R, rate) && challenge(S, d, c, false)) return;
  }
}

/** Returns true if possession changed or play stopped. */
function challenge(S: MatchState, d: MP, c: MP, takeOn: boolean): boolean {
  const b = S.ball, R = S.rng;
  const att = 0.42 * ef(c, 'dribbling') + 0.2 * ef(c, 'technique') + 0.13 * ef(c, 'agility') + 0.12 * ef(c, 'accel') + 0.13 * ef(c, 'strength');
  const def = 0.45 * (ef(d, 'tackling') - 0.55) + 0.5 * ef(d, 'tackling') + 0.17 * ef(d, 'positioning') + 0.13 * ef(d, 'agility') + 0.12 * ef(d, 'strength') + 0.08 * ef(d, 'anticipation');
  // a man arriving at full tilt is easy to sidestep, and out of the game when he is
  const rush = c01((hyp(d.vx, d.vy) - 2) / 4.5);
  const flying = 0.85 * rush;
  const won = chance(R, sig((def - att) * 4.4 + (takeOn ? 1 : -0.4) + 0.8 * dugIn(S, d) - flying - 0.18 * (c.conf - d.conf)));
  const box = inOwnBox(S, d);
  d.st.tackles++;
  if (takeOn) c.st.takeOns++;
  // mistimed?
  let dirty = (won ? 0.035 : 0.24) + 0.2 * (d.md.aggression - 0.35) + 0.22 * d.frus * d.md.temper - 0.13 * ef(d, 'tackling') + 0.06 * (1 - d.energy) + 0.08 * (S.ref.strict - 0.5);
  if (box) dirty *= 0.2;
  if (d.yellow) dirty *= 0.75;
  if (chance(R, clamp(dirty, 0.006, 0.6))) {
    const nasty = 0.2 + 0.45 * d.md.aggression * rand(R) + 0.4 * d.frus * d.md.temper + rush * 0.2;
    if (takeOn) { c.st.takeOnsOk++; learnDuel(c, d, true); }
    foul(S, d, c, nasty);
    return true;
  }
  if (won) {
    d.st.tacklesOk++;
    c.st.lost++;
    learnDuel(c, d, false);
    if (takeOn) learn(c, 'takeOn', false, 0.5, 2); else learn(c, c.act === Act.CARRY ? 'carry' : 'hold', false, 0.8, 2);
    lift(d, 0.045); lift(c, -0.035); annoy(c, 0.05);
    emit(S, 'tackle', d, c, 0, takeOn ? 'takeOn' : '');
    c.busy = S.tick + 5;
    c.kick = null;
    if (chance(R, 0.5 + 0.25 * d.sk.technique)) { gain(S, d, 'tackle'); return true; }
    const edge = c.y < 9 || c.y > H - 9;
    const a = edge && chance(R, 0.6) ? (c.y < CY ? -1 : 1) * (0.9 + rand(R) * 1.3) : rand(R) * Math.PI * 2, v = 2.5 + rand(R) * (edge ? 7 : 5);
    b.own = -1; b.last = d.idx; b.lastSide = d.side; b.kicker = -1; b.kind = ''; b.offs = 0; b.target = -1;
    b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 0; b.z = 0;
    d.busy = S.tick + 2;
    predict(S);
    return true;
  }
  // gone past him
  d.busy = S.tick + (takeOn ? 9 : 6) + Math.round(4 * (1 - d.sk.agility) + 8 * rush);
  learnDuel(c, d, true);
  if (takeOn) {
    c.st.takeOnsOk++;
    learn(c, 'takeOn', true, 0.5, 2);
    lift(c, 0.055); lift(d, -0.05); annoy(d, 0.07);
    c.act = Act.CARRY;
    c.think = S.tick + 7;
    c.wind = Math.min(1, c.wind + 0.1);
    const before = threat(S, c.side, c.x, c.y);
    c.st.threat += Math.max(0, threat(S, c.side, c.tx, c.ty) - before);
    emit(S, 'takeOn', c, d);
  }
  return false;
}
