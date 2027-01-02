/** Bodies meeting the ball, and each other. */
import { BODY } from './body.ts';
import { chance, gauss, rand } from './rng.ts';
import { Act, type BallState, type MatchState, type MP, type Side } from './types.ts';
import { CY, W, c01, clamp, dist, from, fx, fy, hyp, nearestOpp, pressureOn, sig, threat, upfield, H } from './pitch.ts';
import { digging, annoy, ef, learn, learnDuel, lift, steadiness } from './mind.ts';
import { loft, predict } from './ball.ts';
import { keeperOf, decide, decideHeader } from './onball.ts';
import { HABIT_OF, armKeeper, isPass, strikeClear, strikePass, strikeShot } from './kick.ts';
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
    const a = upfield(S, p);
    p.tx = clamp(p.x + Math.cos(a) * 4.5, 1, W - 1); p.ty = clamp(p.y + Math.sin(a) * 4.5, 1, H - 1); p.urg = 0.33; p.act = Act.CARRY;
  } else if (!b.hands) {
    // taken in his stride if he is going the right way, stopped dead if he is not
    const on = c01((p.vx * S.dir[p.side]) / 4) * (p.pos === 'GK' ? 0 : 1);
    p.tx = clamp(p.x + p.vx * (0.3 + on), 1, W - 1); p.ty = clamp(p.y + p.vy * (0.3 + on), 1, H - 1); p.urg = 0.3 + 0.7 * on;
  }
  S.path.n = 0;
}

/** With nobody near him a man takes a touch and lifts his head. */
function lookUp(S: MatchState, p: MP): number {
  // not if there is something on: few of them back, or the goal in front of him
  let back = 0;
  const x = fx(S, p.side, p.x);
  for (let i = from((1 - p.side) as Side), e = i + 11; i < e; i++) { const q = S.P[i]!; if (!q.off && fx(S, p.side, q.x) > x) back++; }
  const calm = Math.max(0, 1 - 1.5 * pressureOn(S, p)) * c01((back - 4) / 4) * (1 - c01((x - W * 0.72) / (W * 0.15)));
  const hurry = 0.6 * p.md.tempo + 0.7 * S.teams[p.side].tactic.tempo;
  return calm * (BODY.settle + 2.7 * BODY.settle * rand(S.rng)) * Math.max(0.15, 1.45 - hurry);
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

/**
 * The keeper's big moment. A hard shot covers two metres a tick, so this is
 * asked before anyone looks at whether the ball has crossed the line.
 */
export function keeperMoment(S: MatchState): boolean {
  const b = S.ball;
  if (b.sp < 0) return false;
  const k = keeperOf(S, (1 - b.lastSide) as Side);
  if (!k || (k.tx - b.x) * b.vx + (k.ty - b.y) * b.vy > 0) return false;
  const p = b.sp;
  b.sp = -1;
  if (rand(S.rng) >= p) return false;
  // he meets it where he reached it, not where it would have ended up
  if (b.x <= 0 || b.x >= W) { b.x = clamp(k.tx, 0.1, W - 0.1); b.y = clamp(k.ty, 0.1, H - 0.1); }
  save(S, k);
  return true;
}

/** A free ball has just moved from (x0,y0,z0). Does anyone get a piece of it? */
export function freeTouches(S: MatchState, x0: number, y0: number, z0: number): void {
  const b = S.ball, R = S.rng;
  const ddx = b.x - x0, ddy = b.y - y0;
  const l2 = ddx * ddx + ddy * ddy || 1e-6;
  const isShot = b.kind === 'shot' || b.kind === 'header';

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
    let reach = (p.side === b.lastSide || b.kind === '' || b.kind === 'clear' ? 0.85 : 0.88) + 0.2 * p.sk.agility + (i === b.target ? 0.25 : 0);
    let top = p.height + 0.18 + 0.5 * p.sk.jumping;
    if (p.pos === 'GK' && inOwnBox(S, p)) { reach = 1.35 + 0.4 * p.sk.command; top = 2.75; }
    if (isShot) reach = 0.68 + 0.28 * p.sk.positioning;
    if (d > reach || z > top) continue;
    // a ball rising off the boot is past you before you can think
    if (!isShot && p.side !== b.lastSide && b.kind !== '' && S.tick - b.kickedAt < 4 && hyp(p.x - b.fromX, p.y - b.fromY) < 3.2) {
      // the passer plays it round him; now and then he sticks out a leg
      const block = z > 0.45 ? 0.05 : 0.07 + 0.1 * p.sk.anticipation;
      if (b.kind === 'cross' && chance(R, 0.45 + 0.14 * p.sk.positioning)) { deflectWide(S, p); return; }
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
      // the man on his toes has no time to get anything in the way unless he is square in front of it
      const tight = hyp(c.p.x - b.fromX, c.p.y - b.fromY) < 0.7;
      if (tight && !chance(R, BODY.blockNear)) { c.p.busy = S.tick + 5; continue; }
      if (chance(R, BODY.block + 0.25 * c.p.sk.positioning + 0.15 * c.p.md.aggression)) { block(S, c.p); return; }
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
  const near = fx(S, p.side, b.x) < 27;
  const a = near && chance(R, 0.85) ? Math.atan2((b.y > CY ? 1 : -1) * (0.3 + rand(R)), out * (1.2 + rand(R))) : Math.atan2(b.y > CY ? 1 : -1, (rand(R) - 0.5) * 1.6);
  const v = near ? 7 + rand(R) * 6 : 4 + rand(R) * 6;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = rand(R) * 4; b.curl = 0;
  b.own = -1; b.last = p.idx; b.lastSide = p.side; b.kicker = -1; b.kind = ''; b.target = -1; b.offs = 0; b.sp = -1; b.xg = 0;
  p.st.clearances++; p.st.touches++;
  p.busy = S.tick + 5;
  predict(S);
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
      if (chance(R, clamp((BODY.poke + BODY.pokeDeep * c01((26 - gd) / 12)) * (1 - o.d / 2.3) + 0.6 * edge, 0.03, 0.85))) {
        if (chance(R, (0.1 + 0.14 * q.md.aggression - 0.1 * q.sk.marking) * (inOwnBox(S, q) ? 0.12 : 1))) { creditPass(S, p); foul(S, q, p, 0.2); return true; }
        q.st.interceptions++;
        lift(q, 0.03); annoy(p, 0.03);
        p.busy = S.tick + 4;
        if (chance(R, 0.35 + 0.25 * q.sk.technique)) { gain(S, q, 'control'); return true; }
        const under = fx(S, q.side, q.x) < 24;
        if (under && chance(R, 0.5)) { deflectWide(S, q); return true; }
        if (under && chance(R, 0.75)) { noteCutOut(S, q); clearIt(S, q); return true; }
        noteCutOut(S, q);
        spill(S, q, 0.3, 1.2, 1);
        return true;
      }
    }
  }
  // near goal there is no time to admire it: hit it, lay it off, or bring it down?
  if (gd < 18 && p.pos !== 'GK' && (mine || b.kind === '')) {
    const { opt } = decide(S, p, true);
    if (opt.kind !== 'hold' && opt.kind !== 'carry' && opt.kind !== 'takeOn' && opt.kind !== 'clear') {
      // did he connect
      if (!chance(R, 0.94 - Math.max(0, vr - 9) * 0.02 * (1.3 - p.sk.technique) - z * 0.12)) { p.busy = S.tick + 5; return false; }
      creditPass(S, p);
      S.poss = p.side;
      if (opt.kind === 'shot') strikeShot(S, p, false, true);
      else strikePass(S, p, opt.kind, opt.x, opt.y, opt.who, opt.air, opt.p, true);
      return true;
    }
  }
  if (mine || b.kind === '' || b.kind === 'clear') {
    const tech = ef(p, 'technique');
    const pc = clamp(1.035 - 0.021 * Math.max(0, vr - 6) * (1.35 - tech) - BODY.pressTouch * press * (1 - tech) - (z > 0.35 || b.vz < -2.5 ? BODY.dropTouch * (1.3 - tech) : 0), 0.25, 0.995);
    if (chance(R, pc)) { gain(S, p, 'control'); return true; }
    spill(S, p, 0.28, 0.8, z > 0.3 ? 1.6 : 0.4);
    lift(p, -0.03);
    return true;
  }
  // cutting out their pass
  const read = clamp(BODY.read + 0.75 * (0.55 * ef(p, 'anticipation') + 0.45 * ef(p, 'positioning') - 0.5) - BODY.readPace * Math.max(0, vr - 6) - BODY.readReach * d, 0.06, 0.95);
  if (chance(R, read)) {
    // what he reaches at full stretch he can only knock away
    if (chance(R, clamp(1.02 - 0.024 * Math.max(0, vr - 7) * (1.3 - p.sk.technique) - BODY.stretch * d, 0.1, 0.98))) {
      gain(S, p, 'control');
      // under the cosh he may just lash it
      if (fx(S, p.side, p.x) < 20 && press > 0.45 && chance(R, 0.5 * (1.3 - p.md.composure))) {
        clearIt(S, p);
      }
    } else {
      p.st.interceptions++;
      spill(S, p, 0.35 + 0.5 * d, 0.9, 1);
    }
    return true;
  }
  p.busy = S.tick + 4;
  return false;
}

function clearIt(S: MatchState, p: MP): void {
  const side = p.side, cx = clamp(fx(S, side, p.x) + 42, 0, W - 8);
  if (S.poss !== side) { S.poss = side; S.turnover = S.tick; S.passChain = 0; }
  strikeClear(S, p, S.dir[side] > 0 ? cx : W - cx, clamp(p.y + (p.y < CY ? -20 : 20), 2, H - 2), false);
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
    if (hyp(p.x - b.x, p.y - b.y) < (gk ? 1.9 : 1) && z <= top + 0.12) up.push(p);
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
  const top: [number, number] = [-9, -9];
  for (const p of up) {
    let s = 0.72 * ef(p, 'heading') + 0.36 * ef(p, 'jumping') + (p.height - 1.8) * 1.9 + 0.24 * p.sk.strength + 0.14 * p.sk.anticipation + attackingIt(b, p)
      - 0.18 * hyp(p.x - b.x, p.y - b.y) + 0.06 * p.md.aggression + gauss(R) * 0.15;
    if (p.pos === 'GK' && inOwnBox(S, p)) s += 0.22 + 0.5 * p.sk.command;
    if (s > bs) { bs = s; best = p; }
    if (s > top[p.side]) top[p.side] = s;
  }
  if (both) {
    for (const p of up) {
      if (p !== best) {
        p.busy = S.tick + 5;
        if (p.side !== best.side) {
          p.st.aerials++;
          if (chance(R, (0.05 + 0.07 * p.md.aggression * S.ref.strict) * (inOwnBox(S, p) ? 0.12 : 1))) { foul(S, p, best, 0.25); return; }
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
  // he got up first, but with another man in his face it may come off anywhere
  if (both && !chance(R, sig((bs - top[(1 - p.side) as Side] - 0.42) / 0.14))) {
    if (fx(S, p.side, p.x) < 17 && chance(R, 0.8)) { deflectWide(S, p); return; }
    spill(S, p, 0.45, 0.9, 1);
    return;
  }
  headIt(S, p, both);
}

/** Running onto a ball you can see beats waiting for one with your back to it. */
function attackingIt(b: BallState, p: MP): number {
  const v = hyp(b.vx, b.vy) || 1, ux = -b.vx / v, uy = -b.vy / v;
  return 0.24 * (Math.cos(p.face) * ux + Math.sin(p.face) * uy) + 0.05 * clamp(p.vx * ux + p.vy * uy, -3, 5);
}

function headIt(S: MatchState, p: MP, contested: boolean): void {
  const b = S.ball, R = S.rng, side = p.side;
  const ax = fx(S, side, b.x), wasTheirs = b.lastSide !== side;
  const { opt, press } = decideHeader(S, p);
  if (wasTheirs) noteCutOut(S, p); else creditPass(S, p);
  if (S.poss !== side) { S.poss = side; S.turnover = S.tick; S.passChain = 0; }
  if (opt.kind === 'header') { strikeShot(S, p, true, true); return; }
  if (opt.kind === 'clear') {
    // under a challenge it often skids off and behind
    if (ax < 16 && contested && chance(R, 0.8 - 0.45 * ef(p, 'heading'))) { deflectWide(S, p); return; }
    strikeClear(S, p, opt.x, opt.y, true);
    return;
  }
  const best = opt.who >= 0 ? S.P[opt.who]! : null, tx = opt.x, ty = opt.y;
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
    k.st.saves++; k.st.tested++; k.st.faced += sh.hot; k.st.kept += sh.hot;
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
  const through = chance(R, 0.22);
  const skew = !through && chance(R, 0.85);
  const na = through ? a + gauss(R) * 0.35 : skew ? a + (rand(R) < 0.5 ? 1 : -1) * (0.7 + 0.5 * rand(R)) : a + Math.PI + gauss(R) * 0.9;
  const v = hyp(b.vx, b.vy) * (through ? 0.6 : skew ? 0.95 : 0.28);
  // off a shin or a thigh at full tilt it goes up as well as sideways
  b.vx = Math.cos(na) * v; b.vy = Math.sin(na) * v; b.vz = skew ? 1.5 + rand(R) * 6.5 : rand(R) * 4;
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
    // knocked too far, or straight at him: it is at his feet before the other man gets back to it
    const bd = hyp(d.x - b.x, d.y - b.y), run = hyp(c.x - b.x, c.y - b.y);
    if (run > LOOSE && bd < FEET && bd < run - 0.2 && chance(R, BODY.nick * (0.15 + 0.5 * ef(d, 'tackling') + 0.15 * ef(d, 'anticipation')))) { d.st.tackles++; robbed(S, d, c, false); return; }
    if (gap > 1.5) continue;
    const behind = Math.cos(Math.atan2(d.y - c.y, d.x - c.x) - c.face) < -0.2;
    // Going in is a bet. He weighs what he wins if he gets there against what it costs when he does not: a man out of the game and the other one running on.
    const here = threat(S, c.side, c.x, c.y), on = Math.max(here, threat(S, c.side, c.x + S.dir[c.side] * 9, c.y + (CY - c.y) * 0.15)) + 0.006;
    // once he is going past it is now or never
    const going = c01((fx(S, c.side, c.x + c.vx * 0.4) - fx(S, c.side, d.x) + 1.2) / 1.6);
    const p = odds(d, c, false, nearer(S, d, c) - shielding(S, c, d)) * (behind ? 0.85 - 0.25 * c.sk.strength : 1) * (digging(S, c) ? 1.25 : 1);
    const help = covered(S, d, c), alone = 1 - 0.6 * help;
    // in his own box a mistimed one is a penalty, and he knows it
    const bet = p - (1 - p) * alone * (1 - going) * (1 + 0.6 * d.respect[c.idx % 11]!) - (inOwnBox(S, d) ? 0.1 : 0) + going * alone * (on - here) / on;
    const nerve = 1.6 * (d.md.aggression - 0.5) + 1.3 * d.frus + (d.act === Act.PRESS ? 0.3 : -0.5)
      // on a booking a sensible man stays on his feet; a man who has lost his head does not
      - (d.yellow ? Math.max(0, 1.5 * d.md.discipline - 1.2 * d.frus) : 0);
    // going past him, the last man has to try something. With a team-mate behind him there is less hurry.
    const rate = BODY.goIn * (1 + (help ? 2.1 : 6.6) * going) * sig(6 * bet + nerve - 0.9);
    if (chance(R, rate) && challenge(S, d, c, false)) return;
  }
}

/** Is a team-mate goal side, near enough to clean up? */
function covered(S: MatchState, d: MP, c: MP): number {
  const goal = S.dir[d.side] > 0 ? 0 : W, dx = goal - c.x, dy = CY - c.y, l = hyp(dx, dy) || 1;
  for (let i = from(d.side), e = i + 11; i < e; i++) {
    const m = S.P[i]!;
    if (m === d || m.off || m.pos === 'GK' || m.down > S.tick) continue;
    const a = ((m.x - c.x) * dx + (m.y - c.y) * dy) / l;
    if (a > 1 && a < 12 && Math.abs((m.x - c.x) * dy - (m.y - c.y) * dx) / l < 5) return 1;
  }
  return 0;
}

const rushOf = (d: MP): number => c01((hyp(d.vx, d.vy) - 2) / 4.5);
/** Who is nearer the ball, and by how much? */
const nearer = (S: MatchState, d: MP, c: MP): number => clamp(hyp(c.x - S.ball.x, c.y - S.ball.y) - hyp(d.x - S.ball.x, d.y - S.ball.y), -1.2, 1.2);
/** Standing over it he keeps his body between the ball and one man. He can't do that with two. */
function shielding(S: MatchState, c: MP, d: MP): number {
  const still = c01((3.2 - hyp(c.vx, c.vy)) / 1.6);
  if (!still || c.kick) return 0;
  let alone = 1;
  for (let i = from(d.side), e = i + 11; i < e; i++) {
    const m = S.P[i]!;
    if (m !== d && !m.off && m.down <= S.tick) alone = Math.min(alone, c01((dist(m, c) - 1.5) / 2));
  }
  return BODY.shield * still * (0.25 + 0.75 * alone) * (0.4 + 0.75 * ef(c, 'strength') + 0.45 * ef(c, 'technique') - 0.6 * ef(d, 'strength'));
}
/** Nearer than this it is still under his control, and has to be won from him. */
const LOOSE = 1;
/** How near his feet a ball has to run for him to stop it without going to ground. */
const FEET = 0.8;
/** How likely he is to come away with it. */
function odds(d: MP, c: MP, takeOn: boolean, first = 0): number {
  const att = 0.42 * ef(c, 'dribbling') + 0.2 * ef(c, 'technique') + 0.13 * ef(c, 'agility') + 0.12 * ef(c, 'accel') + 0.13 * ef(c, 'strength');
  const def = 0.45 * (ef(d, 'tackling') - 0.55) + 0.5 * ef(d, 'tackling') + 0.17 * ef(d, 'positioning') + 0.13 * ef(d, 'agility') + 0.12 * ef(d, 'strength') + 0.08 * ef(d, 'anticipation');
  // a man arriving at full tilt is easy to sidestep, and out of the game when he is
  return sig((def - att) * 6.4 + (takeOn ? BODY.beaten : BODY.standing) + BODY.nearer * first - 1.8 * rushOf(d) - 0.18 * (c.conf - d.conf));
}

/** He has taken it off him, cleanly or not so cleanly. */
function robbed(S: MatchState, d: MP, c: MP, takeOn: boolean): void {
  const b = S.ball, R = S.rng;
  d.st.tacklesOk++;
  c.st.lost++;
  learnDuel(c, d, false);
  if (takeOn) learn(c, 'takeOn', false, 0.5, 2); else learn(c, c.act === Act.CARRY ? 'carry' : 'hold', false, 0.8, 2);
  lift(d, 0.045); lift(c, -0.035); annoy(c, 0.05);
  emit(S, 'tackle', d, c, 0, takeOn ? 'takeOn' : '');
  c.busy = S.tick + 5;
  c.kick = null;
  if (chance(R, 0.5 + 0.25 * d.sk.technique)) { gain(S, d, 'tackle'); return; }
  const edge = c.y < 9 || c.y > H - 9;
  const a = edge && chance(R, 0.5) ? (c.y < CY ? -1 : 1) * (0.9 + rand(R) * 1.3) : rand(R) * Math.PI * 2, v = 2.5 + rand(R) * (edge ? 7 : 5);
  b.own = -1; b.last = d.idx; b.lastSide = d.side; b.kicker = -1; b.kind = ''; b.offs = 0; b.target = -1;
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 0; b.z = 0;
  d.busy = S.tick + 2;
  predict(S);
}

/** Returns true if possession changed or play stopped. */
function challenge(S: MatchState, d: MP, c: MP, takeOn: boolean): boolean {
  const R = S.rng;
  const won = chance(R, odds(d, c, takeOn, takeOn ? 0 : nearer(S, d, c) - shielding(S, c, d)));
  const rush = rushOf(d);
  const box = inOwnBox(S, d);
  d.st.tackles++;
  if (takeOn) c.st.takeOns++;
  // mistimed?
  let dirty = (won ? 0.04 : BODY.foul) + 0.2 * (d.md.aggression - 0.35) + 0.3 * d.frus - 0.13 * ef(d, 'tackling') + 0.06 * (1 - d.energy) + 0.08 * (S.ref.strict - 0.5);
  if (box) dirty *= 0.1;
  if (d.yellow) dirty *= 0.5;
  if (chance(R, clamp(dirty, 0.006, 0.6))) {
    const nasty = 0.2 + 0.45 * d.md.aggression * rand(R) + 0.45 * d.frus + rush * 0.2;
    if (takeOn) { c.st.takeOnsOk++; learnDuel(c, d, true); }
    foul(S, d, c, nasty);
    return true;
  }
  if (won) { robbed(S, d, c, takeOn); return true; }
  // gone past him
  d.busy = S.tick + (takeOn ? 9 : 6) + Math.round(4 * (1 - d.sk.agility) + 8 * rush);
  d.beat = d.busy;
  learnDuel(c, d, true);
  if (takeOn) {
    c.st.takeOnsOk++;
    learn(c, 'takeOn', true, 0.5, 2);
    lift(c, 0.055); lift(d, -0.05); annoy(d, 0.07);
    c.act = Act.CARRY;
    c.think = S.tick + 7;
    c.away = S.tick + BODY.burst;
    c.wind = Math.min(1, c.wind + 0.1);
    const before = threat(S, c.side, c.x, c.y);
    c.st.threat += Math.max(0, threat(S, c.side, c.tx, c.ty) - before);
    emit(S, 'takeOn', c, d);
  }
  return false;
}
