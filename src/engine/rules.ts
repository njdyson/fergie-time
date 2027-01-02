/** The referee, the dead ball, and the clock. */
import { chance, gauss, pickWeighted, rand } from './rng.ts';
import { Act, type MatchState, type MP, type RestartKind, type RestartState, type Side } from './types.ts';
import { BOX_HALF, CY, GOAL_HALF, H, LX, LY, TPS, W, c01, clamp, dist, from, fx, fy, hyp, offsideLine } from './pitch.ts';
import { annoy, ef, lift, occasion, takeUp, teamLift } from './mind.ts';
import { homeSpot, put } from './offball.ts';
import { decide } from './onball.ts';
import { strikeClear, strikePass, strikeShot } from './kick.ts';
import { emit } from './log.ts';
import { applySubs } from './manager.ts';

export function setRestart(S: MatchState, kind: RestartKind, side: Side, x: number, y: number, secs: number, direct = false): void {
  const b = S.ball, R = S.rng;
  b.own = -1; b.hands = 0; b.x = x; b.y = y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0; b.curl = 0;
  b.kind = ''; b.offs = 0; b.sp = -1; b.xg = 0; b.kicker = -1; b.target = -1; b.last = -1;
  S.path.n = 0;
  S.phase = 'dead';
  S.poss = side;
  S.turnover = S.tick;
  S.passChain = 0;
  S.shotFrom = null;
  const lead = S.score[side] - S.score[1 - side]!;
  const T = S.teams[side];
  let wait = secs * (0.85 + 0.3 * rand(R)) * (1.15 - 0.3 * T.tactic.tempo);
  const heat = occasion(S);
  // on the training ground there is always another ball
  if (LX < 1) wait *= 0.15;
  if (lead < 0) wait *= 1 - 0.42 * heat;
  if (T.tactic.wasteTime && lead > 0 && S.half === 2) {
    wait *= 1.6;
    S.stoppage += wait * 0.3 * (0.4 + 0.8 * S.ref.generous);
    if (chance(R, 0.018 + 0.05 * S.ref.cards * heat)) {
      const p = S.P[from(side) + Math.floor(rand(R) * 11)]!;
      if (!p.off) card(S, p, 'time wasting', false);
    }
  } else if (lead > 0 && S.half === 2) wait *= 1 + 0.25 * heat;
  S.restart = { kind, side, x, y, taker: chooseTaker(S, kind, side, x, y), ready: S.tick + Math.max(6, Math.round(wait * TPS)), since: S.tick, direct };
  for (const p of S.P) { p.kick = null; p.busy = 0; p.beat = 0; p.down = Math.min(p.down, S.tick + 60); p.runUntil = 0; p.ax = -1; }
  applySubs(S);
  arrange(S);
}

/**
 * How strongly a man claims a penalty. The manager's choices come first. With none
 * of them on the pitch it goes to whoever fancies it, and that is the good finisher
 * and the big head. Nobody asks who keeps his nerve, because nobody knows.
 */
export function claims(S: MatchState, p: MP): number {
  const t = S.teams[p.side].takers, i = t.indexOf(p.id);
  return i >= 0 ? 1000 - i : 20 * p.sk.finishing + 8 * p.md.ego + 5 * p.conf;
}
function chooseTaker(S: MatchState, kind: RestartKind, side: Side, x: number, y: number): number {
  let best = -1, bv = -1e9;
  for (let i = from(side), e = i + 11; i < e; i++) {
    const p = S.P[i]!;
    if (p.off) continue;
    const d = hyp(p.x - x, p.y - y);
    let v = -d;
    const gk = p.pos === 'GK';
    if (kind === 'goalKick') v = gk ? 100 : -d;
    else if (gk) v = -500;
    else if (kind === 'throw') v = -d - (p.pos === 'ST' || p.pos === 'CB' ? 6 : 0);
    else if (kind === 'corner') v = 30 * p.sk.crossing + 8 * p.sk.technique - (p.height > 1.86 ? 8 : 0) - 0.05 * d;
    else if (kind === 'penalty') v = claims(S, p);
    else if (kind === 'freeKick') {
      const gd = hyp(W - fx(S, side, x), y - CY);
      v = gd < 32 ? 14 * p.sk.longShots + 14 * p.sk.technique + 5 * p.md.ego - 0.1 * d : gd < 50 ? 22 * p.sk.crossing + 5 * p.sk.passing - 0.2 * d : -d + 6 * p.sk.passing;
    } else if (kind === 'kickoff') v = (p.pos === 'ST' ? 30 : p.pos === 'AM' ? 15 : 0) - 0.1 * d;
    if (v > bv) { bv = v; best = i; }
  }
  return best;
}

/** Puts the man taking it on the far side of the ball from where it is going, or over the line for a throw. */
function behind(r: RestartState, p: MP, x: number, y: number, back: number): void {
  const d = hyp(x - r.x, y - r.y) || 1;
  p.tx = clamp(r.kind === 'throw' ? r.x : r.x - ((x - r.x) / d) * back, -1.6, W + 1.6);
  p.ty = clamp(r.kind === 'throw' ? r.y + (r.y < CY ? -0.6 : 0.6) : r.y - ((y - r.y) / d) * back, -1.6, H + 1.6);
}

/** Where the back line stands for a kick-off, and how far apart the two wide men are, in metres of a full-size pitch. */
const KICKOFF_BACK = 24, KICKOFF_WIDE = 50;
/** Everyone walks to where they ought to be. */
function arrange(S: MatchState): void {
  const r = S.restart!;
  const att = r.side, def = (1 - att) as Side;
  const rx = fx(S, att, r.x), ry = fy(S, att, r.y);
  const setPiece = r.kind === 'corner' || (r.kind === 'freeKick' && rx > 68 * LX);
  for (const side of [0, 1] as const) {
    for (let i = from(side), e = i + 11; i < e; i++) {
      const p = S.P[i]!;
      if (p.off) continue;
      p.think = S.tick;
      const inPoss = side === att;
      const h = homeSpot(S, p, inPoss);
      let x = h.x, y = h.y;
      if (r.kind === 'kickoff') {
        // the formation as the manager drew it, folded into their own half
        const at = S.teams[side].tactic.slots[p.slot]!, near = inPoss ? 51.5 : 42.5;
        x = (p.pos === 'GK' ? 5 : KICKOFF_BACK + c01(at.ox) * (near - KICKOFF_BACK)) * LX; y = p.pos === 'GK' ? CY : CY + (at.oy - 0.5) * KICKOFF_WIDE * LY;
      }
      put(S, p, x, y, 0.5, Act.SETUP);
    }
  }
  if (r.kind === 'penalty') {
    for (const p of S.P) {
      if (p.off || p.pos === 'GK' || p.idx === r.taker) continue;
      const a = p.side === att;
      const ax = W - 17.5 - rand(S.rng) * 4, ay = CY + (rand(S.rng) - 0.5) * 30;
      put(S, p, a ? ax : W - ax, a ? ay : H - ay, 0.5, Act.SETUP);
    }
    const k = S.P.slice(from(def), from(def) + 11).find((p) => p.pos === 'GK' && !p.off);
    if (k) put(S, k, 0.3, CY, 0.6, Act.SETUP);
  } else if (setPiece) arrangeBox(S, att, rx, ry, r.kind === 'corner');
  // opponents back off
  if (r.kind !== 'throw' && r.kind !== 'goalKick' && r.kind !== 'penalty') {
    for (let i = from(def), e = i + 11; i < e; i++) {
      const p = S.P[i]!;
      if (p.off || p.pos === 'GK') continue;
      const dx = p.tx - r.x, dy = p.ty - r.y, d = hyp(dx, dy) || 1;
      if (d < 9.3 * LX) { p.tx = r.x + (dx / d) * 9.3 * LX; p.ty = clamp(r.y + (dy / d) * 9.3 * LX, 0.5, H - 0.5); }
    }
  }
  if (r.kind === 'goalKick') {
    for (let i = from(def), e = i + 11; i < e; i++) { const p = S.P[i]!; if (fx(S, att, p.tx) < 18 * LX) p.tx = S.dir[att] > 0 ? 18.5 * LX : W - 18.5 * LX; }
  }
  const taker = r.taker >= 0 ? S.P[r.taker]! : null;
  if (taker) {
    // he waits behind the ball, looking at the goal
    const goal = S.dir[att] > 0 ? W : 0;
    behind(r, taker, r.kind === 'corner' ? goal - S.dir[att] * 9 : goal, CY, r.kind === 'kickoff' ? 0.9 : r.kind === 'freeKick' && !(r.direct && setPiece) ? 1.6 : 2.8);
    taker.urg = 0.62;
  }
  // a wall for the ones worth worrying about
  if (r.kind === 'freeKick' && r.direct) {
    const gd = hyp(W - rx, ry - CY);
    if (gd < 30) {
      const n = gd < 24 ? 4 : 3;
      const gx = S.dir[att] > 0 ? W : 0;
      const ux = (gx - r.x) / gd, uy = (CY - r.y) / gd;
      const men = S.P.slice(from(def), from(def) + 11).filter((p) => !p.off && p.pos !== 'GK').sort((a, b) => dist(a, r) - dist(b, r)).slice(0, n);
      men.forEach((p, k) => {
        const o = (k - (n - 1) / 2) * 0.75;
        p.tx = r.x + ux * 9.15 - uy * o; p.ty = r.y + uy * 9.15 + ux * o;
      });
    }
  }
  spread(S);
}

/** Nobody is sent to a spot somebody else is already standing on. */
function spread(S: MatchState): void {
  const t = S.restart!.taker, room = 0.9;
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) {
    const p = S.P[i]!, q = S.P[j]!, dx = q.tx - p.tx, dy = q.ty - p.ty, d = hyp(dx, dy);
    if (p.off || q.off || d >= room) continue;
    const ux = d > 0.01 ? dx / d : 0, uy = d > 0.01 ? dy / d : 1, k = room - d, a = i === t || p.pos === 'GK' ? 0 : j === t || q.pos === 'GK' ? 1 : 0.5;
    p.tx -= ux * k * a; p.ty -= uy * k * a; q.tx += ux * k * (1 - a); q.ty += uy * k * (1 - a);
  }
}

function arrangeBox(S: MatchState, att: Side, rx: number, ry: number, corner: boolean): void {
  const R = S.rng, def = (1 - att) as Side;
  const T = S.teams[att];
  const plan = T.tactic.corners;
  const ment = clamp(T.tactic.mentality + T.push, 0, 1);
  const near = ry < CY ? -1 : 1;
  const mine = S.P.slice(from(att), from(att) + 11).filter((p) => !p.off && p.pos !== 'GK' && p.idx !== S.restart!.taker);
  mine.sort((a, b) => (b.sk.heading + b.sk.jumping * 0.6 + (b.height - 1.8) * 3) - (a.sk.heading + a.sk.jumping * 0.6 + (a.height - 1.8) * 3));
  const nBox = Math.min(mine.length - 2, 5 + (ment > 0.75 ? 1 : 0));
  const deep = corner ? 0 : clamp((W - 8) - rx, 0, 12);
  const spots: Array<[number, number]> = plan === 'crowd'
    ? [[4, 0.5], [5, -2], [4.5, 2.5], [8, 0], [10, 3], [12, -4]]
    : plan === 'near' ? [[7, 5 * near], [8, 2.5 * near], [9, -1], [10, -5 * near], [12, 0], [14, 4]]
      : [[9, -4.5 * near], [10, -1], [9, 3 * near], [12, -7 * near], [12, 2], [14, 0]];
  mine.forEach((p, k) => {
    let x: number, y: number;
    if (k < nBox) { const s = spots[k]!; x = W - s[0] - deep - rand(R) * 1.5; y = CY + s[1] + (rand(R) - 0.5) * 2; }
    else if (k === nBox) { x = Math.min(W - 6, rx - 5); y = ry + (CY - ry) * 0.28; }
    else if (k <= nBox + (ment > 0.4 ? 2 : 1)) { x = W - 21 - rand(R) * 3; y = CY + (k % 2 ? 9 : -9); }
    else { x = (50 + rand(R) * 6) * LX; y = CY + (k % 2 ? 7 : -7); }
    put(S, p, x, clamp(y, 1, H - 1), 0.6, Act.SETUP);
  });
  const theirs = S.P.slice(from(def), from(def) + 11).filter((p) => !p.off && p.pos !== 'GK');
  theirs.sort((a, b) => b.sk.marking + b.sk.heading + (b.height - 1.8) * 2 - (a.sk.marking + a.sk.heading + (a.height - 1.8) * 2));
  const D = S.teams[def];
  const upField = D.tactic.mentality + D.push > 0.62 ? 2 : 1;
  const inside = mine.slice(0, nBox);
  theirs.forEach((p, k) => {
    let x: number, y: number;
    // defenders' frame: goal at 0
    if (k < inside.length) {
      const q = inside[k]!;
      const qx = fx(S, def, q.tx), qy = fy(S, def, q.ty);
      x = Math.max(1.5, qx - 1.3); y = qy + (CY - qy) * 0.12;
    } else if (k === inside.length) { x = 4.5; y = CY - near * 3.4 * (S.dir[att] === S.dir[def] ? 1 : 1); }
    else if (k >= theirs.length - upField) { x = 46 * LX; y = CY + (k % 2 ? 9 : -9); }
    else { x = 13 + (k % 3) * 3; y = CY + ((k % 3) - 1) * 9; }
    put(S, p, x, clamp(y, 1, H - 1), 0.62, Act.SETUP);
  });
}

/** Is it time, and is the taker there? */
export function runRestart(S: MatchState): void {
  const r = S.restart!;
  if (S.tick < r.ready - RUN_UP) return;
  const p = r.taker >= 0 ? S.P[r.taker]! : null;
  if (!p || p.off) { r.taker = chooseTaker(S, r.kind, r.side, r.x, r.y); if (r.taker < 0) return; return; }
  const off = hyp(p.x - p.tx, p.y - p.ty), late = S.tick >= r.ready + 80;
  // once he is set he makes up his mind and comes in to strike it
  if (!r.aim && (off < 1.4 || late)) { r.aim = target(S, p); behind(r, p, r.aim.x, r.aim.y, 0.45); p.urg = 0.55; return; }
  if (S.tick < r.ready) return;
  if (!late && (!r.aim || off > 0.5)) { p.urg = r.aim ? 0.6 : 0.85; return; }
  take(S, p);
}

/** Ticks he needs to come in from the end of his run-up. */
const RUN_UP = 10;
const modeOf = (k: RestartKind): 'throw' | 'goalKick' | 'corner' | 'kickoff' | 'free' => (k === 'throw' || k === 'goalKick' || k === 'corner' || k === 'kickoff' ? k : 'free');

/** Where he means to put it, going by what he can see as he starts his run. */
function target(S: MatchState, p: MP): { x: number; y: number } {
  const r = S.restart!, gx = S.dir[r.side] > 0 ? W : 0, swung = r.kind === 'corner' && S.teams[r.side].tactic.corners !== 'short';
  if (r.kind === 'penalty' || swung || (r.kind === 'freeKick' && r.direct && hyp(gx - r.x, CY - r.y) < 31)) return { x: swung ? gx - S.dir[r.side] * 8 : gx, y: CY };
  p.face = Math.atan2(CY - r.y, gx - r.x);
  const { opt } = decide(S, p, false, modeOf(r.kind));
  // what he does with it is what he is remembered for
  S.thoughts.pop();
  return opt.kind === 'hold' || opt.kind === 'carry' || opt.kind === 'takeOn' ? { x: gx, y: CY } : { x: opt.x, y: opt.y };
}

function take(S: MatchState, p: MP): void {
  const r = S.restart!, b = S.ball, R = S.rng, side = r.side;
  b.x = r.x; b.y = r.y; b.z = 0;
  p.face = Math.atan2(CY - r.y, (S.dir[side] > 0 ? W : 0) - r.x);
  S.phase = 'play';
  b.own = p.idx; b.last = p.idx; b.lastSide = side; b.hands = 0;
  p.st.touches++;
  const ax = fx(S, side, r.x), ay = fy(S, side, r.y);
  const gd = hyp(W - ax, ay - CY);
  if (r.kind === 'penalty') { strikeShot(S, p, false, false, 'pen'); S.restart = null; return; }
  if (r.kind === 'corner') {
    const plan = S.teams[side].tactic.corners;
    const near = ay < CY ? -1 : 1;
    if (plan !== 'short' || chance(R, 0.25)) {
      const spot = plan === 'near' ? [W - 6.5, CY + near * 3.6] : plan === 'crowd' ? [W - 4.2, CY + near * 0.8] : [W - 8, CY - near * 4];
      let q = -1, bd = 1e9;
      for (let i = from(side), e = i + 11; i < e; i++) {
        const m = S.P[i]!;
        if (m.off || i === p.idx || m.pos === 'GK') continue;
        const d = hyp(fx(S, side, m.x) - spot[0]!, fy(S, side, m.y) - spot[1]!) - 3 * m.sk.heading;
        if (d < bd) { bd = d; q = i; }
      }
      const tx = S.dir[side] > 0 ? spot[0]! : W - spot[0]!, ty = S.dir[side] > 0 ? spot[1]! : H - spot[1]!;
      strikePass(S, p, 'cross', tx, ty, q, true, 0.3, false, true);
      S.restart = null;
      return;
    }
  }
  if (r.kind === 'freeKick' && r.direct && gd < 31 && Math.abs(ay - CY) < 6 + gd * 0.62) {
    const fancy = 0.2 + 0.9 * (ef(p, 'longShots') - 0.4) + 0.5 * (p.md.ego - 0.5) + (28 - gd) * 0.055;
    if (chance(R, clamp(fancy, 0.05, 0.95))) { strikeShot(S, p, false, false, 'free'); S.restart = null; return; }
  }
  const { opt } = decide(S, p, false, modeOf(r.kind));
  if (opt.kind === 'shot') strikeShot(S, p, false, false, 'free');
  else if (opt.kind === 'clear') strikeClear(S, p, opt.x, opt.y, false);
  else if (opt.kind === 'hold' || opt.kind === 'carry' || opt.kind === 'takeOn') {
    // nothing on: nearest man
    let q = -1, bd = 1e9;
    for (let i = from(side), e = i + 11; i < e; i++) { const m = S.P[i]!; if (m.off || i === p.idx) continue; const d = dist(m, p); if (d > 3 && d < bd) { bd = d; q = i; } }
    if (q >= 0) strikePass(S, p, r.kind === 'throw' ? 'throw' : 'short', S.P[q]!.x, S.P[q]!.y, q, r.kind === 'throw', 0.7, false, true);
  } else strikePass(S, p, opt.kind, opt.x, opt.y, opt.who, opt.air || r.kind === 'throw', opt.p, false, true);
  if (r.kind === 'throw' || r.kind === 'goalKick') b.offs = 0;
  p.face = Math.atan2(b.vy, b.vx);
  S.restart = null;
}

// ── Whistles ────────────────────────────────────────────────────────────────

export function offside(S: MatchState, p: MP): void {
  p.st.offsides++;
  annoy(p, 0.05);
  const x = clamp(p.x, 1, W - 1), y = clamp(p.y, 1, H - 1);
  const k = S.ball.kicker >= 0 ? S.P[S.ball.kicker]! : null;
  if (k) k.st.lost++;
  emit(S, 'offside', p);
  setRestart(S, 'freeKick', (1 - p.side) as Side, x, y, 16);
}

export function foul(S: MatchState, d: MP, c: MP, nasty: number): void {
  const R = S.rng;
  d.st.fouls++; c.st.fouled++;
  annoy(c, 0.07); annoy(d, 0.03);
  const x = clamp(c.x, 1, W - 1), y = clamp(c.y, 1, H - 1);
  const dx = fx(S, d.side, x), inBox = dx < 16.5 && Math.abs(y - CY) < BOX_HALF;
  emit(S, 'foul', d, c, nasty, inBox ? 'box' : '');
  c.down = S.tick + 12 + Math.round(rand(R) * 20);
  // stopping a break costs more
  const cAx = fx(S, c.side, x);
  let goalSide = 0;
  for (let i = from(d.side), e = i + 11; i < e; i++) { const q = S.P[i]!; if (!q.off && q !== d && q.pos !== 'GK' && fx(S, c.side, q.x) > cAx) goalSide++; }
  const denied = goalSide === 0 && cAx > 68 && Math.abs(y - CY) < 18;
  const cynical = goalSide <= 2 && cAx > 45;
  const pc = clamp(-0.065 + 0.36 * nasty * (0.55 + 0.9 * S.ref.cards) + (cynical ? 0.14 : 0) + 0.035 * d.st.fouls, 0.01, 0.95) * (d.yellow ? 0.18 : 1.12);
  if (denied && !inBox && chance(R, 0.2)) card(S, d, 'last man', true);
  else if (nasty > 0.7 && chance(R, 0.05 + 0.08 * S.ref.cards)) card(S, d, 'dangerous challenge', true);
  else if (chance(R, denied ? 0.8 : pc)) card(S, d, cynical ? 'stopping the break' : 'foul', false);
  if (chance(R, 0.012 + 0.045 * nasty * nasty + 0.02 * (1 - c.energy))) injure(S, c);
  const free = (1 - d.side) as Side;
  if (inBox) {
    emit(S, 'penalty', c, d);
    S.stoppage += 40;
    setRestart(S, 'penalty', free, S.dir[free] > 0 ? W - 11 : 11, CY, 55);
  } else setRestart(S, 'freeKick', free, x, y, cAx > 68 * LX ? 42 : 24, true);
}

export function card(S: MatchState, p: MP, why: string, red: boolean): void {
  S.stoppage += 14;
  if (red || p.yellow === 1) {
    emit(S, 'red', p, null, p.yellow === 1 && !red ? 1 : 0, why);
    sendOff(S, p);
    return;
  }
  p.yellow = 1;
  annoy(p, 0.08);
  emit(S, 'yellow', p, null, 0, why);
}

function sendOff(S: MatchState, p: MP): void {
  p.off = true;
  p.tx = W / 2; p.ty = -8; p.x = -20; p.y = -20; p.vx = 0; p.vy = 0;
  if (S.ball.own === p.idx) S.ball.own = -1;
  teamLift(S, p.side, -0.08);
  teamLift(S, (1 - p.side) as Side, 0.06);
  // somebody has to go in goal
  if (p.pos === 'GK') {
    const mates = S.P.slice(from(p.side), from(p.side) + 11).filter((q) => !q.off);
    const v = pickWeighted(S.rng, mates, (q) => 1 / (0.1 + q.sk.finishing));
    v.slot = p.slot; takeUp(v, 'GK');
  }
}

export function injure(S: MatchState, p: MP): void {
  p.hurt = clamp(0.25 + rand(S.rng) * 0.75, 0, 1);
  S.stoppage += 45 + 50 * p.hurt;
  p.down = S.tick + 90;
  emit(S, 'injury', p, null, p.hurt);
}

export function goal(S: MatchState, scoring: Side): void {
  const sh = S.shotFrom, b = S.ball;
  S.score[scoring]++;
  const p = sh ? S.P[sh.shooter]! : b.last >= 0 ? S.P[b.last]! : null;
  const own = !p || p.side !== scoring;
  const heat = 0.5 + occasion(S);
  if (p && !own) {
    p.st.goals++; p.st.onTarget++;
    // a cross or a pass that goes all the way in is a shot too, once it has
    if (!sh) p.st.shots++;
    lift(p, 0.42); p.frus *= 0.3;
    const box = fx(S, p.side, b.fromX) > W - 17;
    void box;
    if (sh && sh.passer >= 0) {
      const q = S.P[sh.passer]!;
      q.st.assists++; lift(q, 0.22);
      q.bonds[p.id] = c01((q.bonds[p.id] ?? 0.2) + 0.012);
      p.bonds[q.id] = c01((p.bonds[q.id] ?? 0.2) + 0.012);
    }
    emit(S, 'goal', p, sh && sh.passer >= 0 ? S.P[sh.passer]! : null, sh?.xg ?? 0, !sh ? 'straight' : sh.header ? 'header' : '', sh ? -1 : b.fromX, sh ? -1 : b.fromY, scoring);
  } else {
    if (p) { p.st.ownGoals++; lift(p, -0.4); }
    emit(S, 'ownGoal', p, null, 0, '', -1, -1, scoring);
  }
  const k = S.P.slice(from((1 - scoring) as Side), from((1 - scoring) as Side) + 11).find((q) => q.pos === 'GK' && !q.off);
  if (k) {
    k.st.conceded++; lift(k, -0.1);
    if (sh && !own) { k.st.tested++; k.st.faced += sh.hot; k.st.kept += sh.hot - 1; }
  }
  teamLift(S, scoring, 0.12 * heat);
  teamLift(S, (1 - scoring) as Side, -0.09 * heat);
  for (const q of S.P) if (q.side !== scoring && !q.off) annoy(q, 0.06);
  S.stoppage += 32;
  b.sp = -1;
  setRestart(S, 'kickoff', (1 - scoring) as Side, W / 2, CY, 55);
}

/** The ball has left the field. */
export function checkOut(S: MatchState, px: number, py: number, pz: number): boolean {
  const b = S.ball;
  if (b.x > 0 && b.x < W && b.y > 0 && b.y < H) return false;
  const R = S.rng;
  const overEnd = b.x <= 0 || b.x >= W;
  if (overEnd) {
    const gx = b.x <= 0 ? 0 : W;
    const f = clamp((gx - px) / ((b.x - px) || 1e-6), 0, 1);
    const cy = py + (b.y - py) * f, cz = pz + (b.z - pz) * f;
    if (cy >= 0 && cy <= H) {
      // whose goal is this end?
      const defending: Side = S.dir[0] > 0 ? (gx === 0 ? 0 : 1) : (gx === 0 ? 1 : 0);
      const attacking = (1 - defending) as Side;
      const lat = Math.abs(cy - CY);
      const sh = S.shotFrom;
      const shooter = sh ? S.P[sh.shooter]! : null;
      if (lat < GOAL_HALF - 0.06 && cz < 2.38) {
        if (shooter && shooter.side === attacking) learnGoal(S, shooter);
        goal(S, attacking);
        return true;
      }
      if (lat < GOAL_HALF + 0.12 && cz < 2.56 && shooter) {
        // woodwork
        emit(S, 'post', shooter, null, sh!.xg, cz > 2.3 ? 'bar' : 'post');
        // the keeper went for it, and has to get up again
        for (let i = from(defending), e = i + 11; i < e; i++) { const k = S.P[i]!; if (k.pos === 'GK' && !k.off) { k.down = S.tick + 10; k.busy = S.tick + 12; } }
        b.x = gx === 0 ? 0.3 : W - 0.3; b.y = cy; b.z = Math.min(cz, 2.4);
        const v = hyp(b.vx, b.vy);
        const a = gauss(R) * 0.9 + (gx === 0 ? 0 : Math.PI);
        b.vx = Math.cos(a) * v * 0.45; b.vy = Math.sin(a) * v * 0.45; b.vz = rand(R) * 3 - 1;
        b.kind = ''; b.sp = -1; b.xg = 0; b.kicker = -1; b.offs = 0;
        S.path.n = 0;
        return false;
      }
      if (shooter && (b.kind === 'shot' || b.kind === 'header')) {
        emit(S, 'miss', shooter, null, sh!.xg, cz > 2.44 ? 'over' : 'wide');
        lift(shooter, -0.03);
        if (sh!.xg > 0.25) annoy(shooter, 0.15);
      } else losePass(S);
      if (b.lastSide === defending) {
        const y = cy < CY ? 0.5 : H - 0.5;
        emit(S, 'corner', null, null, 0, '', -1, -1, attacking);
        setRestart(S, 'corner', attacking, gx === 0 ? 0.5 : W - 0.5, y, 33);
      } else {
        emit(S, 'goalKick', null, null, 0, '', -1, -1, defending);
        setRestart(S, 'goalKick', defending, gx === 0 ? 5.5 : W - 5.5, CY + (cy < CY ? -5 : 5), 27);
      }
      return true;
    }
  }
  losePass(S);
  const side = (1 - b.lastSide) as Side;
  const y = b.y <= 0 ? 0 : H;
  emit(S, 'throw', null, null, 0, '', -1, -1, side);
  setRestart(S, 'throw', side, clamp(b.x, 0.5, W - 0.5), y, 15);
  return true;
}

function losePass(S: MatchState): void {
  const b = S.ball;
  if (b.kicker >= 0 && b.kind !== '' && b.kind !== 'clear') { const p = S.P[b.kicker]!; p.st.lost++; lift(p, -0.015); }
}
function learnGoal(S: MatchState, p: MP): void {
  const i = fx(S, p.side, S.ball.fromX) > W - 17 ? 7 : 8;
  p.hab[i] = clamp(p.hab[i]! + 0.03 * (1 - p.hab[i]!), -1, 1);
}

export function dangerous(S: MatchState): boolean {
  const s = S.ball.lastSide;
  const ax = fx(S, s, S.ball.x);
  return ax > 70 || S.ball.kind === 'shot' || S.ball.kind === 'header' || (S.restart !== null && (S.restart.kind === 'corner' || S.restart.kind === 'penalty' || (S.restart.kind === 'freeKick' && ax > 68)));
}
export { offsideLine };
