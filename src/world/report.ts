/**
 * What a match leaves behind. The engine only knows the present; this turns
 * its events and final state into something a manager can read on Monday.
 */
import type { Feel, MatchEvent, MatchState, PlayerStats, Pos, Side } from '../engine/types.ts';
import { clamp, CY, fx, fy, H, W } from '../engine/pitch.ts';
import { blankTrace, type Trace } from './player.ts';
import type { SpotKick } from '../engine/shootout.ts';
import { passesFrom, passing } from './passes.ts';
import { legsOf, type Legs, type Notes } from './watch.ts';

export interface Line {
  id: string; name: string; num: number; pos: Pos; side: Side;
  mins: number; started: boolean; off: boolean; sub: boolean;
  rating: number; energy: number; conf: number; hurt: number; yellow: number; red: boolean;
  st: PlayerStats; hab: number[]; bonds: Record<string, number>; foes: Record<string, number>; trace: Trace;
  /** where he received it, 12 by 8, attacking left to right */
  heat: number[];
  /** his running, as noted from the stand. Missing from reports saved before scouts took notes. */
  legs?: Legs;
  /** minutes in each position, if he was moved during the match */
  places?: Feel;
  /** which way his passes went, and how far in all the ones his side kept. Missing from older reports. */
  way?: { fwd: number; back: number; far: number; len: number; kept: number };
}
export interface GoalNote { min: number; label: string; side: Side; id: string; name: string; assist: string; own: boolean; pen: boolean; header: boolean; xg: number; t: number }
export interface ShotNote { t: number; min: number; side: Side; id: string; name: string; x: number; y: number; xg: number; out: 'goal' | 'save' | 'miss' | 'block' | 'post'; how: string }
export interface Moment { t: number; min: number; label: string; side: Side; kind: 'goal' | 'yellow' | 'red' | 'sub' | 'injury' | 'penMiss' | 'tactic'; text: string; id: string }
export interface Link { a: string; b: string; n: number }
export interface Report {
  score: [number, number];
  pens: [number, number] | null;
  kicks: SpotKick[];
  xg: [number, number];
  poss: [number, number];
  goals: GoalNote[];
  shots: ShotNote[];
  moments: Moment[];
  lines: Line[];
  links: Link[];
  /** threat difference, home minus away, one value per minute played */
  flow: number[];
  motm: string;
  added: [number, number];
  ticks: number;
  /** how many times each manager sent new instructions on. Missing from older reports. */
  told?: [number, number];
}

/** Tick the second half began, needed to turn ticks into minutes. */
export function halfAt(events: readonly MatchEvent[]): number {
  const h = events.find((e) => e.kind === 'halfTime');
  return h ? h.t : Infinity;
}
/** Football minutes: 45+2, 90+4. */
export function minuteLabel(t: number, half: number): { min: number; label: string } {
  const second = t > half;
  const raw = Math.floor((second ? t - half : t) / 600) + 1;
  const base = second ? 45 : 0;
  if (raw > 45) return { min: base + 45, label: `${base + 45}+${raw - 45}` };
  return { min: base + raw, label: `${base + raw}` };
}

const MOTM_BONUS = 0;

export function rateLine(l: Omit<Line, 'rating'>, own: number, against: number): number {
  const s = l.st, gk = l.pos === 'GK';
  const back = l.pos === 'CB' || l.pos === 'LB' || l.pos === 'RB';
  const share = clamp(l.mins / 90, 0.12, 1);
  let r = 6.35 + (l.pos === 'ST' || l.pos === 'AM' || l.pos === 'LW' || l.pos === 'RW' || l.pos === 'LM' || l.pos === 'RM' ? 0.16 : 0);
  r += s.goals * (back ? 1.25 : 1.05) + s.assists * 0.7 + s.keyPasses * 0.12 - s.ownGoals * 1.1;
  r += clamp((s.threat + s.xa * 0.4) * 0.9, -0.5, 0.9);
  r += (s.goals ? 0.1 : -0.35) * clamp(s.xg, 0, 1.6);
  r += clamp(s.takeOnsOk * 0.09 - (s.takeOns - s.takeOnsOk) * 0.06, -0.4, 0.7);
  r += clamp(s.tacklesOk * 0.09 + s.interceptions * 0.05 + s.blocks * 0.1 + s.clearances * 0.03 + (s.aerialsOk - (s.aerials - s.aerialsOk)) * 0.04, -0.3, 1.25) * (gk ? 0.2 : back ? 0.75 : 0.95);
  const lossRate = s.lost / Math.max(8, s.touches);
  r -= clamp((lossRate - 0.16) * 3.2, -0.25, 0.8);
  r -= s.fouls * 0.07 + l.yellow * 0.22 + (l.red ? 1.4 : 0);
  if (gk) r += s.saves * 0.24 + s.claims * 0.05 - against * 0.32 + (against === 0 ? 0.55 : 0);
  else if (back) r += (against === 0 ? 0.35 : 0) - Math.max(0, against - 1) * 0.2;
  r += clamp((own - against) * 0.13, -0.45, 0.45) * share;
  return Math.round(clamp(6.2 + (r - 6.2) * (0.45 + 0.55 * share) + MOTM_BONUS, 3, 10) * 10) / 10;
}

export function traceOf(s: PlayerStats, box: number, far: number): Trace {
  const t = blankTrace();
  const special = s.longBalls + s.through + s.switches + s.crosses;
  t.short = Math.max(0, s.passes - special);
  t.long = s.longBalls; t.through = s.through; t.switch = s.switches; t.cross = s.crosses;
  t.carry = s.carries; t.takeOn = s.takeOns; t.shootBox = box; t.shootFar = far;
  t.n = t.short + special + s.carries + s.takeOns + box + far;
  t.x = s.sumX; t.y = s.sumY; t.nPos = s.nPos;
  return t;
}

/** `flow` holds one sample of threat difference per 600 ticks, gathered by whoever ran the match. */
export function makeReport(S: MatchState, events: readonly MatchEvent[], flow: number[], so: { score: [number, number]; kicks: SpotKick[] } | null, notes: Notes = {}): Report {
  const half = halfAt(events);
  const goals: GoalNote[] = [], shots: ShotNote[] = [], moments: Moment[] = [];
  const links = new Map<string, Link>();
  const far = new Map<string, number>();
  const names = new Map<string, string>();
  for (const p of [...S.P, ...S.benched]) names.set(p.id, p.name);
  const xg: [number, number] = [0, 0], added: [number, number] = [0, 0];
  const told: [number, number] = [0, 0];
  let last: ShotNote | null = null;
  for (const e of events) {
    const m = minuteLabel(e.t, half);
    const note = (kind: Moment['kind'], text: string, id = e.id): void => { moments.push({ t: e.t, min: m.min, label: m.label, side: e.side, kind, text, id }); };
    switch (e.kind) {
      case 'shot': {
        // shots are stored in the shooter's attacking frame so the maps line up
        const dir = shotDir(S, e.side, e.t > half);
        const x = dir > 0 ? e.x : W - e.x, y = dir > 0 ? e.y : H - e.y;
        last = { t: e.t, min: m.min, side: e.side, id: e.id, name: names.get(e.id) ?? '', x, y, xg: e.v, out: 'miss', how: e.note };
        shots.push(last);
        xg[e.side] += e.v;
        if (e.note === 'far') far.set(e.id, (far.get(e.id) ?? 0) + 1);
        break;
      }
      case 'save': if (last) last.out = 'save'; break;
      case 'block': if (last) last.out = 'block'; break;
      case 'post': if (last) last.out = 'post'; break;
      case 'goal': {
        if (e.note === 'straight') {
          // a cross or a pass that went all the way in: nobody called it a shot until it did, and the one before it is not the goal
          const dir = shotDir(S, e.side, e.t > half), x = dir > 0 ? e.x2 : W - e.x2;
          shots.push(last = { t: e.t, min: m.min, side: e.side, id: e.id, name: names.get(e.id) ?? '', x, y: dir > 0 ? e.y2 : H - e.y2, xg: 0, out: 'goal', how: x > W - 16.5 ? 'box' : 'far' });
        } else if (last) last.out = 'goal';
        const g: GoalNote = { min: m.min, label: m.label, side: e.side, id: e.id, name: names.get(e.id) ?? '', assist: e.qid ? names.get(e.qid) ?? '' : '', own: false, pen: last?.how === 'pen', header: e.note === 'header', xg: e.v, t: e.t };
        goals.push(g);
        note('goal', `${g.name}${g.pen ? ' (pen)' : ''}`);
        break;
      }
      case 'ownGoal': {
        const g: GoalNote = { min: m.min, label: m.label, side: e.side, id: e.id, name: names.get(e.id) ?? 'Own goal', assist: '', own: true, pen: false, header: false, xg: 0, t: e.t };
        goals.push(g);
        note('goal', `${g.name} (og)`);
        break;
      }
      case 'yellow': note('yellow', names.get(e.id) ?? ''); break;
      case 'red': note('red', names.get(e.id) ?? ''); break;
      case 'injury': note('injury', names.get(e.id) ?? ''); break;
      case 'sub': note('sub', `${names.get(e.id) ?? ''} for ${names.get(e.qid) ?? ''}`); break;
      case 'tactic': if (e.note === 'new instructions') told[e.side]++; else note('tactic', e.note); break;
      case 'added': added[e.t > half ? 1 : 0] = e.v; break;
      case 'got': {
        if (e.note === 'headerPass') break;
        const [a, b] = e.id < e.qid ? [e.id, e.qid] : [e.qid, e.id];
        const k = `${a}|${b}`;
        const l = links.get(k);
        if (l) l.n++; else links.set(k, { a, b, n: 1 });
        break;
      }
      default: break;
    }
  }
  const heat = new Map<string, number[]>();
  for (const e of events) {
    if (e.kind !== 'got' && e.kind !== 'shot') continue;
    const dir = shotDir(S, e.side, e.t > half);
    const x = dir > 0 ? e.x : W - e.x, y = dir > 0 ? e.y : H - e.y;
    const g = heat.get(e.id) ?? new Array<number>(96).fill(0);
    const i = clamp(Math.floor((x / W) * 12), 0, 11) * 8 + clamp(Math.floor((y / H) * 8), 0, 7);
    g[i] = g[i]! + 1;
    heat.set(e.id, g);
  }
  const hit = new Map<string, ReturnType<typeof passesFrom>>();
  for (const p of passesFrom(events, (e) => shotDir(S, e.side, e.t > half) > 0)) { const xs = hit.get(p.id); if (xs) xs.push(p); else hit.set(p.id, [p]); }
  const wayOf = (id: string): NonNullable<Line['way']> => { const q = passing(hit.get(id) ?? []); return { fwd: q.forward, back: q.back, far: q.long, len: Math.round(q.length * q.kept), kept: q.kept }; };
  const reds = new Set(events.filter((e) => e.kind === 'red').map((e) => e.id));
  const lines: Line[] = [];
  const push = (p: { id: string; name: string; num: number; pos: Pos; side: Side; energy: number; conf: number; hurt: number; yellow: number; st: PlayerStats; spells: Feel; hab: number[]; bonds: Record<string, number>; foes: Record<string, number> }, since: number, until: number, sub: boolean): void => {
    const f = far.get(p.id) ?? 0;
    const base: Omit<Line, 'rating'> = {
      id: p.id, name: p.name, num: p.num, pos: p.pos, side: p.side, mins: Math.max(1, Math.round((until - since) / 600)), started: since === 0, off: until < S.tick, sub,
      energy: p.energy, conf: p.conf, hurt: p.hurt, yellow: p.yellow, red: reds.has(p.id), st: p.st, hab: p.hab, bonds: p.bonds, foes: p.foes, trace: traceOf(p.st, Math.max(0, p.st.shots - f), f), heat: heat.get(p.id) ?? [],
      ...(notes[p.id] ? { legs: legsOf(notes[p.id]!) } : {}),
      way: wayOf(p.id),
    };
    const places = placesOf(p);
    if (places) base.places = places;
    const own = S.score[p.side], opp = S.score[(1 - p.side) as Side];
    lines.push({ ...base, rating: rateLine(base, own, opp) });
  };
  const outAt = new Map(events.filter((e) => e.kind === 'sub').map((e) => [e.qid, e.t]));
  const redAt = new Map(events.filter((e) => e.kind === 'red').map((e) => [e.id, e.t]));
  for (const p of S.P) push(p, p.since, redAt.get(p.id) ?? S.tick, p.since > 0);
  for (const p of S.benched) push(p, p.from, outAt.get(p.id) ?? S.tick, p.from > 0);
  lines.sort((a, b) => a.side - b.side || Number(b.started) - Number(a.started) || a.num - b.num);
  const best = lines.reduce((a, b) => (b.rating > a.rating || (b.rating === a.rating && S.score[b.side] > S.score[a.side]) ? b : a));
  const tot = S.teams[0].poss + S.teams[1].poss || 1;
  return {
    score: [S.score[0], S.score[1]], pens: so ? so.score : null, kicks: so ? so.kicks : [], xg: [r2(xg[0]), r2(xg[1])],
    poss: [Math.round((100 * S.teams[0].poss) / tot), 100 - Math.round((100 * S.teams[0].poss) / tot)],
    goals, shots, moments, lines, links: [...links.values()].filter((l) => l.n >= 3), flow, motm: best.id, added, ticks: S.tick, told,
  };
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Minutes in each position, for a man who had more than one. */
function placesOf(p: { pos: Pos; st: PlayerStats; spells: Feel }): Feel | null {
  const t = { ...p.spells }, done = Object.values(t).reduce((a, b) => a + b, 0);
  t[p.pos] = (t[p.pos] ?? 0) + p.st.ticks - done;
  const all = (Object.entries(t) as Array<[Pos, number]>).map(([k, v]) => [k, Math.round(v / 600)] as const).filter(([, v]) => v > 0);
  return all.length > 1 ? Object.fromEntries(all) : null;
}

/** Direction a side attacked in the half in question (sides swap at the break). */
function shotDir(S: MatchState, side: Side, second: boolean): number {
  const now = S.dir[side];
  return S.half === 2 && !second ? -now : now;
}

/** How dangerous things look, home minus away. */
export function pulse(S: MatchState): number {
  const b = S.ball, s = S.poss;
  const ax = fx(S, s, b.x), ay = fy(S, s, b.y);
  const v = clamp((ax - 38) / 60, 0, 1) * (1 - Math.abs(ay - CY) / 90);
  return s === 0 ? v : -v;
}
