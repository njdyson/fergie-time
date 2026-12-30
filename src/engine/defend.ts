/** Defending: a unit that shares one ball, one line and eleven opinions. */
import { chance } from './rng.ts';
import { Act, type MatchState, type MP, type Side } from './types.ts';
import { CY, DT, H, W, active, c01, clamp, dist, from, fx, fy, hyp, reachTime, threat } from './pitch.ts';
import { ROLES } from './roles.ts';
import { homeSpot, put } from './offball.ts';

const taken = new Uint8Array(22);

/** Where the back line wants to stand, metres from its own goal. */
export function updateLine(S: MatchState, side: Side): void {
  const T = S.teams[side], t = T.tactic;
  const bx = fx(S, side, S.ball.x);
  const ment = clamp(t.mentality + T.push, 0, 1);
  const lever = 0.75 * (t.line - 0.5) + 0.25 * (ment - 0.5);
  let want = 3 + bx * 0.5 + lever * 26 * c01(bx / 45) + (t.offsideTrap ? 3.5 * c01((bx - 20) / 25) : 0);
  if (bx < 26) want = Math.min(want, Math.max(5.5, bx * 0.62));
  want = clamp(want, 4.5, 56);
  if (S.tick % 5 === 0) {
    let n = 0;
    for (let i = from(side), e = i + 11; i < e; i++) { const p = S.P[i]!; if (!p.off && fx(S, side, p.x) < bx + 1.5) n++; }
    T.behind += (n - T.behind) * 0.12;
  }
  T.lineX += clamp(want - T.lineX, t.offsideTrap ? -0.42 : -0.62, t.offsideTrap ? 0.6 : 0.45);
}

export function assignDefence(S: MatchState, side: Side): void {
  const T = S.teams[side], t = T.tactic, b = S.ball, R = S.rng;
  const att = (1 - side) as Side;
  const s = from(side), s1 = from(att);
  const bx = fx(S, side, b.x);
  const carrier = b.own >= 0 && S.P[b.own]!.side === att ? S.P[b.own]! : b.target >= 0 && S.P[b.target]!.side === att ? S.P[b.target]! : null;
  const cx = carrier ? carrier.x + carrier.vx * 0.35 : b.x, cy = carrier ? carrier.y + carrier.vy * 0.35 : b.y;
  const goalX = S.dir[side] > 0 ? 0 : W;
  const since = (S.tick - S.turnover) * DT;
  const ment = clamp(t.mentality + T.push, 0, 1);
  for (let i = 0; i < 22; i++) taken[i] = 0;

  // Who goes to the ball.
  let a = -1, a2 = -1, ta = 1e9, ta2 = 1e9;
  for (let i = s; i < s + 11; i++) {
    const p = S.P[i]!;
    if (p.off || p.pos === 'GK' || p.down > S.tick || p.busy > S.tick + 3) continue;
    const goalSide = fx(S, side, p.x) < bx + 1 ? 0 : 0.45;
    const keen = 0.25 * (0.5 - p.md.workRate) + 0.18 * (0.5 - p.md.aggression) - 0.3 * ROLES[t.slots[p.slot]!.role].press;
    const v = reachTime(p, cx, cy) + goalSide + keen + 0.35 * Math.max(0, carrier ? p.respect[carrier.idx % 11]! : 0) - (p.act === Act.PRESS ? 0.25 : 0);
    if (v < ta) { a2 = a; ta2 = ta; a = i; ta = v; } else if (v < ta2) { a2 = i; ta2 = v; }
  }
  const held = b.hands === 1;
  const counter = !held && since < 0.4 + 6 * t.counterPress * t.counterPress && t.counterPress > 0.2 && bx > 35;
  const pressTo = 28 + 62 * t.press + 14 * (ment - 0.5);
  const engage = !held && (bx < pressTo || counter);
  const hot = bx < 34;

  if (a >= 0 && !held) {
    const p = S.P[a]!;
    taken[a] = 1;
    const dGoal = Math.max(1, hyp(goalX - cx, CY - cy));
    const ux = (goalX - cx) / dGoal, uy = (CY - cy) / dGoal;
    if (engage) {
      const wary = 0.6 + 1.3 * Math.max(0, carrier ? p.respect[carrier.idx % 11]! : 0) + 0.7 * (0.5 - p.md.aggression) + (p.yellow ? 0.4 : 0);
      const gap = dist(p, { x: cx, y: cy });
      // contain in midfield, get tight near goal or when told to hunt
      const bite = clamp(0.75 * t.press + 0.35 * (p.md.aggression - 0.5) + (counter ? 0.45 * t.counterPress : 0) + c01((60 - bx) / 20) * 0.7, 0, 1);
      const stand = clamp(gap > 7 ? 2.2 : wary * 0.5 + 3 * (1 - bite), 0.1, 3.6);
      p.tx = cx + ux * stand; p.ty = cy + uy * stand;
      p.act = Act.PRESS; p.who = carrier ? carrier.idx : -1;
      p.urg = clamp(0.72 + 0.3 * t.press + 0.22 * (p.md.workRate - 0.5) + (hot ? 0.18 : -0.08) + (counter ? 0.15 * t.counterPress : 0), 0.45, 1) * (0.7 + 0.3 * p.wind);
    } else {
      // hold him at arm's length
      const stand = 6 - 4 * t.press;
      p.tx = cx + ux * stand; p.ty = cy + uy * stand;
      p.act = Act.COVER; p.who = carrier ? carrier.idx : -1; p.urg = 0.6;
    }
  }
  if (a2 >= 0 && carrier && !held) {
    const p = S.P[a2]!;
    const swarm = counter ? t.counterPress : t.press;
    if (hot || (engage && chance(R, 0.25 + 0.75 * swarm))) {
      taken[a2] = 1;
      const dGoal = Math.max(1, hyp(goalX - cx, CY - cy));
      const back = hot ? 4.2 : 6.5 - 3.5 * swarm;
      p.tx = cx + ((goalX - cx) / dGoal) * back + (p.x - cx) * 0.12;
      p.ty = cy + ((CY - cy) / dGoal) * back + (p.y - cy) * 0.12;
      p.act = Act.COVER; p.who = carrier.idx; p.urg = clamp(0.7 + 0.25 * swarm, 0, 1);
    }
  }

  // Men to pick up, most dangerous first.
  const ins: Array<{ q: MP; v: number }> = [];
  for (let i = s1; i < s1 + 11; i++) {
    const q = S.P[i]!;
    if (q.off || q === carrier || q.pos === 'GK') continue;
    const qx = fx(S, side, q.x);
    if (qx > 62 && !(engage && t.press > 0.6)) continue;
    const near = c01(1 - hyp(q.x - b.x, q.y - b.y) / 30);
    ins.push({ q, v: threat(S, att, q.x, q.y) + 0.012 * near + (q.act === Act.RUN ? 0.03 : 0) + (q.pos === 'ST' ? 0.008 : 0) });
  }
  ins.sort((x, y) => y.v - x.v);
  const deep = c01((52 - bx) / 32);
  for (const { q } of ins) {
    const qx = fx(S, side, q.x);
    const danger = c01((46 - qx) / 26);
    const tight = clamp(0.65 * danger + 0.8 * (t.marking - 0.5) + 0.17 + 0.45 * deep + (q.pos === 'ST' ? 0.14 : 0), 0, 1);
    if (tight < 0.18) continue;
    let bi = -1, bd = 1e9;
    for (let i = s; i < s + 11; i++) {
      const p = S.P[i]!;
      if (taken[i] || !active(p) || p.pos === 'GK' || p.down > S.tick) continue;
      if (t.slots[p.slot]!.ox > 0.8 && danger < 0.6) continue;
      const h = homeSpot(S, p, false);
      const px = fx(S, side, p.x);
      const dd = hyp(p.x - q.x, p.y - q.y) + 0.55 * hyp(h.x - qx, h.y - fy(S, side, q.y)) + Math.max(0, px - qx) * 0.5 - (p.who === q.idx ? 2.5 : 0) - 2 * (p.sk.marking - 0.5) - (q.pos === 'ST' && p.pos === 'CB' ? 2 : 0);
      if (dd < bd) { bd = dd; bi = i; }
    }
    if (bi < 0 || bd > 11 + 13 * tight) continue;
    const p = S.P[bi]!;
    taken[bi] = 1;
    // Switching off happens. Concentration decides how often.
    if (!chance(R, (0.4 + 0.6 * p.sk.concentration) * (0.25 + 0.75 * p.energy)) && p.who === q.idx) continue;
    const h = homeSpot(S, p, false);
    const d = Math.max(1, hyp(goalX - q.x, CY - q.y));
    const gap = clamp(3.1 - 2.5 * tight - 1.7 * (p.sk.marking - 0.5), 0.5, 3.6);
    let mx = q.x + q.vx * 0.35 + ((goalX - q.x) / d) * gap, my = q.y + q.vy * 0.35 + ((CY - q.y) / d) * gap;
    // lean toward the ball
    mx += (b.x - q.x) * 0.045; my += (b.y - q.y) * 0.06;
    const w = clamp(tight * 1.25, 0, 1);
    let tx = lerpTo(h.x, fx(S, side, mx), w), ty = lerpTo(h.y, fy(S, side, my), w);
    const back = t.slots[p.slot]!.ox < 0.12;
    if (back && t.offsideTrap && q.act === Act.RUN && bx > 26 && chance(R, 0.35 + 0.6 * p.sk.concentration)) tx = Math.max(tx, T.lineX + 1.6);
    else if (back && bx > 30) tx = Math.min(tx, T.lineX + 7);
    put(S, p, clamp(tx, 1, 90), clamp(ty, 1, H - 1), chaseUrg(S, p, tx, ty, q.act === Act.RUN ? 1 : 0.62 + 0.3 * danger), Act.MARK);
    p.who = q.idx;
    ty = 0;
  }

  for (let i = s; i < s + 11; i++) {
    const p = S.P[i]!;
    if (taken[i] || p.off) continue;
    if (p.act === Act.CHASE && b.own < 0) continue;
    if (p.act === Act.DIVE && b.sp >= 0) continue;
    const h = homeSpot(S, p, false);
    let x = h.x, y = h.y;
    if (p.pos === 'GK') { put(S, p, x, y, 0.85, Act.KEEP); continue; }
    // the undisciplined drift, the lazy arrive late
    // the undisciplined wander; the naive stand in the wrong place; tired minds do both
    const drift = (1 - p.md.discipline) * 3 + (1 - p.sk.positioning) * 5 + (1 - p.sk.concentration) * 3 * (1.6 - p.energy);
    x += Math.sin(S.tick * 0.011 + i * 2.1) * drift * 0.5; y += Math.cos(S.tick * 0.013 + i * 1.7) * drift * 0.5;
    put(S, p, x, y, chaseUrg(S, p, x, y, 0.42), Act.SHAPE);
    p.who = -1;
  }
}

/** How badly he is needed back. */
function deepness(S: MatchState, p: MP): number { return c01((62 - fx(S, p.side, S.ball.x)) / 30); }
const lerpTo = (a: number, b: number, t: number): number => a + (b - a) * t;

function chaseUrg(S: MatchState, p: MP, x: number, y: number, floor: number): number {
  const gap = hyp(x - fx(S, p.side, p.x), y - fy(S, p.side, p.y));
  const recover = fx(S, p.side, p.x) > x + 6 ? 0.2 : 0;
  return clamp((Math.min(0.64 + 0.2 * deepness(S, p), floor * 0.5 + gap * (0.03 + 0.03 * deepness(S, p))) + recover * (0.6 + deepness(S, p))) * (0.72 + 0.56 * p.md.workRate) * (0.8 + 0.2 * p.energy), 0.16, 0.76 + 0.24 * deepness(S, p) * c01(gap / 10));
}

/** When the ball is loose, the men who can get there first go. */
export function assignChase(S: MatchState): void {
  const b = S.ball, P = S.path;
  if (b.own >= 0 || P.n < 2) return;
  const now = S.tick - P.from;
  const isShot = b.kind === 'shot' || b.kind === 'header';
  const since = S.tick - b.kickedAt;
  if (isShot && since < 6) return;
  const best: [number, number] = [-1, -1], bt: [number, number] = [1e9, 1e9], bk: [number, number] = [0, 0];
  const second: [number, number] = [-1, -1], st: [number, number] = [1e9, 1e9], sk: [number, number] = [0, 0];
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.off || p.down > S.tick || (i === b.kicker && since < 4)) continue;
    if (p.side === b.lastSide && b.offs & (1 << (i % 11)) && chance(S.rng, 0.4 + 0.6 * p.sk.concentration)) continue;
    const gk = p.pos === 'GK';
    // it takes a moment to read it
    const react = Math.max(0, (p.side === b.lastSide ? 1.2 : 3.4 - 2.2 * p.sk.anticipation) - since) * DT;
    const top = p.height + 0.1 + 0.42 * p.sk.jumping;
    let kk = -1, tt = 1e9;
    for (let k = Math.max(1, now); k < P.n; k++) {
      if (P.z[k]! > (gk ? 2.6 : k < P.n - 1 ? top : 9)) continue;
      const x = P.x[k]!, y = P.y[k]!;
      if (x < 0 || x > W || y < 0 || y > H) break;
      if (gk && !keeperMay(S, p, x, y)) continue;
      const t = (k - now) * DT;
      const r = reachTime(p, x, y) - 0.16 + react;
      if (r <= t) { tt = t; kk = k; break; }
      if (k === P.n - 1) { tt = r + 0.3; kk = k; }
    }
    if (kk < 0) {
      if (gk) continue;
      // he cannot catch it before it runs out; go anyway if close
      kk = Math.max(1, P.n - 2);
      tt = 5 + reachTime(p, clamp(P.x[kk]!, 0, W), clamp(P.y[kk]!, 0, H));
    }
    if (i === b.target) tt -= 0.45;
    tt += 0.3 * (0.5 - p.md.workRate) + (p.busy > S.tick ? 0.4 : 0);
    const s = p.side;
    if (tt < bt[s]) {
      second[s] = best[s]; st[s] = bt[s]; sk[s] = bk[s];
      best[s] = i; bt[s] = tt; bk[s] = kk;
    } else if (tt < st[s]) { second[s] = i; st[s] = tt; sk[s] = kk; }
  }
  for (let i = 0; i < 22; i++) {
    const p = S.P[i]!;
    if (p.act === Act.CHASE && i !== best[p.side]) { p.act = Act.SHAPE; p.think = Math.min(p.think, S.tick); }
  }
  for (const s of [0, 1] as const) {
    const i = best[s];
    if (i < 0) continue;
    // An interceptor who has no chance holds his ground instead of diving in.
    const other = bt[(1 - s) as Side];
    if (s !== b.lastSide && bt[s] > other + 0.9 && isPassish(b.kind) && b.target >= 0 && fx(S, s, P.x[bk[s]]!) > 25) continue;
    const tight = Math.abs(bt[0] - bt[1]) < 0.7;
    go(S, S.P[i]!, bk[s], tight);
    const j = second[s];
    if (j >= 0 && ((b.kind === '' && st[s] < bt[s] + 0.5 && st[s] < other + 0.6) || (b.kind === 'cross' && st[s] < other + 0.8))) go(S, S.P[j]!, sk[s], true);
  }
}

const isPassish = (k: string): boolean => k !== '' && k !== 'clear' && k !== 'shot' && k !== 'header';

function go(S: MatchState, p: MP, k: number, rush: boolean): void {
  const P = S.path;
  p.act = Act.CHASE;
  p.tx = clamp(P.x[k]!, 0.2, W - 0.2); p.ty = clamp(P.y[k]!, 0.2, H - 0.2);
  // no need to sprint for a ball that is coming to you
  const left = Math.max(0.15, (k - (S.tick - P.from)) * DT);
  const need = hyp(p.tx - p.x, p.ty - p.y) / left / p.vmax;
  p.urg = rush ? 1 : clamp(need * 1.12 + 0.12, 0.3, 1);
  p.think = S.tick + 2;
}

/** How far out a keeper will come for one. */
function keeperMay(S: MatchState, k: MP, x: number, y: number): boolean {
  const ax = fx(S, k.side, x);
  const bold = ROLES[S.teams[k.side].tactic.slots[k.slot]!.role].up / 5;
  const lim = 11 + 5 * k.sk.command + bold * 12;
  if (ax > lim) return false;
  if (Math.abs(y - CY) > 10 + 9 * k.sk.command + bold * 4) return false;
  // is he first?
  const mine = reachTime(k, x, y);
  const s = from((1 - k.side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (!q.off && reachTime(q, x, y) < mine - 0.1 + 0.25 * (k.sk.anticipation - 0.5)) return ax < 5.5 && Math.abs(y - CY) < 7;
  }
  return true;
}
