import type { MatchState, MP, Side } from './types.ts';
import { BARE, FEEL, SPOT, XS, YS } from './worth.data.ts';

/** A full-size pitch. Everything the players know about shape was measured on one. */
export const FULL_W = 105;
export const FULL_H = 68;
/** The pitch being played on. Only `onPitch` changes it. */
export let W = FULL_W;
export let H = FULL_H;
export let CY = FULL_H / 2;
/** How long and wide it is next to a full-size one: 1 and 1 in every match. */
export let LX = 1;
export let LY = 1;
/** Half the width of the goals. */
export let GOAL_HALF = 3.66;
export const BAR = 2.44;
/** Seconds per tick. The renderer interpolates between ticks. */
export const DT = 0.1;
export const TPS = 10;
export const G = 9.81;
/** Quadratic air drag per metre for a football. */
export const DRAG = 0.0133;
/** Rolling resistance: a + b v^2 */
export const ROLL_A = 0.95;
export const ROLL_B = 0.0115;
export const BOX_D = 16.5;
export const BOX_HALF = 20.16;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const c01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const sig = (x: number): number => 1 / (1 + Math.exp(-x));
export const hyp = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** Attacking frame: x runs from own goal line (0) to the goal being attacked (105). */
export const fx = (S: MatchState, side: Side, x: number): number => (S.dir[side] > 0 ? x : W - x);
export const fy = (S: MatchState, side: Side, y: number): number => (S.dir[side] > 0 ? y : H - y);

// ── Threat surface ──────────────────────────────────────────────────────────
// Rough chance that having the ball here ends in a goal soon. Every decision in
// the engine is priced in this one currency, so a shot, a pass and a dribble
// can be compared honestly.

function goalAngle(d: number, lateral: number): number {
  return Math.atan2(2 * GOAL_HALF * d, d * d + lateral * lateral - GOAL_HALF * GOAL_HALF);
}

/** What the ball has turned out to be worth, spot by spot: see worth.data.ts. ROOM is the same with the company taken out. */
let GRID = new Float64Array(0), ROOM = new Float64Array(0);
function survey(): void {
  GRID = new Float64Array((W + 1) * (H + 1)); ROOM = new Float64Array((W + 1) * (H + 1));
  for (let x = 0; x <= W; x++) for (let y = 0; y <= H; y++) {
    const k = x * (H + 1) + y, h = hats(x / LX, Math.abs(y - CY) / LY);
    let a = 0, b = 0;
    for (const [i, w] of h) { a += w * SPOT[i]!; b += w * BARE[i]!; }
    GRID[k] = Math.exp(a); ROOM[k] = Math.exp(b);
  }
}
/** Which of the surveyed spots are nearest, and how near: [index, share]. */
export function hats(x: number, off: number): Array<[number, number]> {
  const at = (ks: readonly number[], v: number): [number, number] => { let i = 0; while (i < ks.length - 2 && v > ks[i + 1]!) i++; return [i, c01((v - ks[i]!) / (ks[i + 1]! - ks[i]!))]; };
  const [i, u] = at(XS, x), [j, v] = at(YS, off), n = YS.length;
  return [[i * n + j, (1 - u) * (1 - v)], [(i + 1) * n + j, u * (1 - v)], [i * n + j + 1, (1 - u) * v], [(i + 1) * n + j + 1, u * v]];
}
/** What having the ball here is worth in goals, with this much room and this clear a way through. */
export function worthOf(ax: number, ay: number, open: number, clear: number): number {
  const x = ax <= 0 ? 0 : ax >= W ? W : (ax + 0.5) | 0, y = ay <= 0 ? 0 : ay >= H ? H : (ay + 0.5) | 0;
  return Math.min(0.6, ROOM[x * (H + 1) + y]! * Math.exp(FEEL[0]! * open + FEEL[1]! * open * c01((ax / LX - 70) / 25) + FEEL[2]! * clear + FEEL[3]! * clear * c01((ax / LX - 48) / 32)));
}
survey();

/**
 * Play something on a smaller pitch, in whole metres, with goals to suit. The ball
 * and the men stay the size they are. Everything is put back afterwards.
 */
export function onPitch<T>(w: number, h: number, goal: number, play: () => T): T {
  const lay = (a: number, b: number, g: number): void => { GOAL_HALF = g; W = a; H = b; CY = b / 2; LX = a / FULL_W; LY = b / FULL_H; survey(); };
  const was = [W, H, GOAL_HALF] as const;
  lay(w, h, goal / 2);
  try { return play(); } finally { lay(...was); }
}

/** Threat in the attacking frame. */
export function threatF(ax: number, ay: number): number {
  const x = ax <= 0 ? 0 : ax >= W ? W : (ax + 0.5) | 0;
  const y = ay <= 0 ? 0 : ay >= H ? H : (ay + 0.5) | 0;
  return GRID[x * (H + 1) + y]!;
}
export function threat(S: MatchState, side: Side, x: number, y: number): number {
  return S.dir[side] > 0 ? threatF(x, y) : threatF(W - x, H - y);
}
/** What it costs to give the ball away here. */
export function lossAt(S: MatchState, side: Side, x: number, y: number): number {
  const o = (1 - side) as Side;
  return threat(S, o, x, y);
}

/**
 * Expected goals for an ordinary finisher from here. Used by players to judge a
 * shot and by the analysts afterwards. The ball does not consult it.
 */
export function xgFrom(ax: number, ay: number, blockers: number, pressure: number, header: boolean, keeperOff: number): number {
  const dx = Math.max(0.5, W - ax);
  const dy = Math.abs(ay - CY);
  const d = Math.sqrt(dx * dx + dy * dy);
  let ang = goalAngle(dx, dy);
  if (ang < 0) ang += Math.PI;
  // fitted to what went in over 12,000 shots in the engine itself (see docs/ENGINE.md): with no goal to aim at there is no chance
  const z = 0.39 + 0.825 * Math.log(clamp(ang, 0.01, 0.9)) - 0.108 * d + 0.053 * Math.max(0, d - 20) - 0.087 * blockers - 0.978 * pressure + (header ? -0.38 - 0.043 * (d - 8.3) : 0) + 0.779 * keeperOff;
  return sig(z);
}

/** Distance a rolling ball struck at v0 covers, and the speed left after s metres. */
export function rollSpeedAt(v0: number, s: number): number {
  const q = ROLL_A / ROLL_B;
  const v2 = (v0 * v0 + q) * Math.exp(-2 * ROLL_B * s) - q;
  return v2 > 0 ? Math.sqrt(v2) : 0;
}
/** Launch speed needed to arrive after d metres still moving at va. */
export function rollLaunch(d: number, va: number): number {
  const q = ROLL_A / ROLL_B;
  return Math.sqrt((va * va + q) * Math.exp(2 * ROLL_B * d) - q);
}
/** Horizontal launch speed to cover d metres in T seconds through the air. */
/** Seconds a cross hangs. Lower than this and the first defender heads it away; much higher and they are all waiting for it. */
export const hang = (d: number): number => 0.9 + 0.032 * d;
export function airLaunch(d: number, T: number): number {
  return (Math.exp(DRAG * d) - 1) / (DRAG * T);
}
export function airTime(d: number, v0: number): number {
  return (Math.exp(DRAG * d) - 1) / (DRAG * v0);
}

// ── Players and space ───────────────────────────────────────────────────────

/** Seconds for a player to get to a point, given how he is already moving. */
/** Seconds it costs a man to turn right round and go. */
const TURNING = 0.25;
export function reachTime(p: MP, x: number, y: number): number {
  const dx = x - (p.x + p.vx * 0.3);
  const dy = y - (p.y + p.vy * 0.3);
  const d = Math.sqrt(dx * dx + dy * dy);
  // a man facing the other way has to turn first, unless he is on the move already
  const back = d < 1 ? 0 : Math.max(0, 0.3 - (dx * Math.cos(p.face) + dy * Math.sin(p.face)) / d) / 1.3;
  return 0.22 + d / (p.vmax * 0.8) + TURNING * back;
}

export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function active(p: MP): boolean {
  return !p.off;
}

/** Index range of a side in the player array. */
export const from = (side: Side): number => (side === 0 ? 0 : 11);

export function nearestOpp(S: MatchState, p: MP): { i: number; d: number } {
  let best = -1, bd = 1e9;
  const s = from((1 - p.side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off) continue;
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, d: Math.sqrt(bd) };
}

/** How crowded a player is, 0 clear .. ~1.5 swarmed. */
export function pressureOn(S: MatchState, p: MP): number {
  let sum = 0;
  const s = from((1 - p.side) as Side);
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off || q.down > S.tick) continue;
    const dx = q.x + q.vx * 0.2 - p.x, dy = q.y + q.vy * 0.2 - p.y;
    const d2 = dx * dx + dy * dy;
    // a man he has just gone past is behind it, for now
    if (d2 < 49) sum += Math.exp(-Math.sqrt(d2) / 1.9) * (q.beat > S.tick ? 0.25 : 1);
  }
  return sum * 1.6;
}

/** The offside line for an attacking side, in its attacking frame. */
/** Which way a man on the ball looks when nothing else is pulling at him: up the pitch, and round towards the goal as the line gets near. */
export function upfield(S: MatchState, p: MP): number {
  const room = c01((S.dir[p.side] > 0 ? W - p.x : p.x) / (18 * LX));
  return Math.atan2((CY - p.y) * (1 - 0.85 * room), S.dir[p.side] * (0.5 + 30 * LX * room));
}

export function offsideLine(S: MatchState, attack: Side): number {
  let a = -1, b = -1;
  const s = from((1 - attack) as Side);
  const d = S.dir[attack];
  for (let i = s; i < s + 11; i++) {
    const q = S.P[i]!;
    if (q.off) continue;
    const ax = d > 0 ? q.x : W - q.x;
    if (ax > a) { b = a; a = ax; } else if (ax > b) b = ax;
  }
  const ball = d > 0 ? S.ball.x : W - S.ball.x;
  // nobody bothers with offside in a small game
  return LX < 0.7 ? W : Math.max(b, ball, W / 2);
}

/** How far round from the way he faces a man can hit it hard, in radians. */
const ROUND = 1.9;
/** Which way it goes when he clears it. Running back at his own goal he cannot hook it up the pitch: he helps it on, out for a throw or a corner, whichever side of the goal is safer. */
export function clearing(S: MatchState, p: MP, want: number): number {
  let off = want - p.face; while (off > Math.PI) off -= 2 * Math.PI; while (off < -Math.PI) off += 2 * Math.PI;
  const most = ROUND + 0.5 * (p.sk.agility - 0.5);
  if (Math.abs(off) <= most) return want;
  const b = S.ball, gx = S.dir[p.side] > 0 ? 0 : W, risky = (a: number): boolean => { const c = Math.cos(a) * (gx - b.x); if (c <= 0) return false; const y = b.y + Math.tan(a) * (gx - b.x); return Math.abs(y - CY) < GOAL_HALF + 3; };
  const near = p.face + Math.sign(off) * most, far = p.face - Math.sign(off) * most;
  if (!risky(near)) return near;
  return risky(far) ? Math.atan2(CY + (b.y < CY ? -1 : 1) * (GOAL_HALF + 6) - b.y, gx - b.x) : far;
}
