/** The dugout: changes, gambles and grudges. */
import { rand } from './rng.ts';
import { Act, type Focus, type MatchState, type MP, type PlayerStats, type Pos, type Side, type Squaddie } from './types.ts';
import { active, clamp, from, H } from './pitch.ts';
import { ALL_POS, atHome } from './roles.ts';
import { takeUp } from './mind.ts';
import { emit } from './log.ts';
import { refreshLegs } from './move.ts';

export const MAX_SUBS = 5;

export function blankStats(): PlayerStats {
  return {
    ticks: 0, touches: 0, passes: 0, passesOk: 0, progressive: 0, keyPasses: 0, crosses: 0, crossesOk: 0, through: 0, longBalls: 0,
    switches: 0, firstTime: 0, shots: 0, onTarget: 0, goals: 0, assists: 0, ownGoals: 0, xg: 0, xa: 0, threat: 0, carries: 0, carryDist: 0,
    takeOns: 0, takeOnsOk: 0, tackles: 0, tacklesOk: 0, interceptions: 0, blocks: 0, clearances: 0, aerials: 0, aerialsOk: 0,
    fouls: 0, fouled: 0, offsides: 0, lost: 0, won: 0, saves: 0, claims: 0, conceded: 0, close: 0, range: 0, head: 0, ranged: 0, headed: 0, tested: 0, faced: 0, kept: 0, dist: 0, sprint: 0, sumX: 0, sumY: 0, nPos: 0,
  };
}

export function toPlayer(q: Squaddie, idx: number, side: Side, slot: number, pos: Pos): MP {
  const p: MP = {
    idx, id: q.id, name: q.name, num: q.num, side, slot, pos, fit: 1, feel: Object.fromEntries(ALL_POS.map((x) => [x, atHome(q, x)])), base: q.pos[0]!, spells: {},
    sk: { ...q.skills }, own: q.skills, md: { ...q.mind }, hab: [...q.habits], habStart: [...q.habits], foot: q.foot, weak: q.weakFoot, height: q.height, bonds: { ...q.bonds }, foes: { ...(q.foes ?? {}) },
    x: 0, y: 0, vx: 0, vy: 0, face: 0, vmax: 8, tx: 0, ty: 0, gx: 0, gy: 0, urg: 0.4,
    energy: q.energy, wind: 1, conf: clamp(q.morale * 0.5, -0.6, 0.6), morale: q.morale, frus: 0, respect: new Array<number>(11).fill(0),
    line: 30, act: Act.SHAPE, who: -1,
    think: 0, busy: 0, beat: 0, away: 0, down: 0, runUntil: 0, gotAt: -99, kickAt: -99, kick: null, ax: -1, ay: 0,
    yellow: 0, off: false, hurt: 0, since: 0, st: blankStats(),
  };
  takeUp(p, pos);
  refreshLegs(p);
  return p;
}

export function queueSub(S: MatchState, side: Side, out: number, on: string): boolean {
  const T = S.teams[side];
  if (T.subs + T.pendingSubs.length >= MAX_SUBS) return false;
  if (T.used.includes(on) || !T.bench.some((b) => b.id === on)) return false;
  if (T.pendingSubs.some((s) => s.out === out || s.on === on)) return false;
  T.pendingSubs.push({ out, on });
  return true;
}

/** Only while the ball is dead. */
export function applySubs(S: MatchState): void {
  for (const side of [0, 1] as const) {
    const T = S.teams[side];
    if (T.pendingSubs.length === 0) continue;
    for (const s of T.pendingSubs) {
      const old = S.P[s.out];
      const q = T.bench.find((b) => b.id === s.on);
      if (!old || !q || old.off || T.subs >= MAX_SUBS) continue;
      S.benched.push(shelve(old));
      const p = toPlayer(q, old.idx, side, old.slot, old.pos);
      p.x = 52.5; p.y = H + 0.5; p.tx = old.tx; p.ty = old.ty; p.urg = 0.8; p.act = Act.SETUP;
      p.since = S.tick;
      S.P[old.idx] = p;
      // new man, new duel: nobody on the other side knows what he is like yet
      for (let i = from((1 - side) as Side), e = i + 11; i < e; i++) {
        const o = S.P[i]!;
        remember(o, old);
        meetFor(o, p); meetFor(p, o);
      }
      T.subs++;
      T.used.push(q.id);
      S.stoppage += 24;
      if (S.restart && S.restart.taker === old.idx) S.restart.taker = -1;
      if (S.restart) S.restart.ready = Math.max(S.restart.ready, S.tick + 120);
      emit(S, 'sub', p, old, old.hurt, old.name, -1, -1, side);
    }
    T.pendingSubs.length = 0;
  }
}

export function shelve(p: MP): MatchState['benched'][number] {
  takeUp(p, p.pos);
  return { id: p.id, side: p.side, energy: p.energy, conf: p.conf, hurt: p.hurt, yellow: p.yellow, off: p.off, hab: p.hab, st: p.st, spells: p.spells, name: p.name, num: p.num, pos: p.pos, bonds: p.bonds, foes: p.foes, from: p.since };
}

/** Grudges and scars. Only the ones that left a mark are kept. */
export function remember(p: MP, foe: MP): void {
  const r = p.respect[foe.idx % 11]!;
  if (Math.abs(r) > 0.3) p.foes[foe.id] = Math.round(r * 100) / 100;
  else delete p.foes[foe.id];
}
export function meetFor(p: MP, foe: MP): void { p.respect[foe.idx % 11] = 0.6 * (p.foes[foe.id] ?? 0); }

const worth = (s: Squaddie['skills'], home: number, energy: number, pos: Pos): number => {
  const v = pos === 'GK' ? (s.reflexes + s.handling + s.oneOnOne) / 3
    : pos === 'CB' ? (s.tackling + s.marking + s.heading + s.positioning) / 4
      : pos === 'ST' ? (s.finishing * 1.5 + s.pace + s.heading * 0.5 + s.technique) / 4
        : pos === 'LB' || pos === 'RB' ? (s.tackling + s.pace + s.crossing + s.positioning) / 4
          : pos === 'DM' ? (s.tackling + s.passing + s.positioning + s.stamina) / 4
            : pos === 'LW' || pos === 'RW' || pos === 'LM' || pos === 'RM' ? (s.dribbling + s.pace + s.crossing + s.technique) / 4
              : (s.passing + s.technique + s.vision + s.stamina) / 4;
  return v * (0.7 + 0.3 * home) * (0.7 + 0.3 * energy);
};

const attacking: Record<Pos, number> = { GK: 0, CB: 0.05, LB: 0.25, RB: 0.25, DM: 0.2, CM: 0.4, LM: 0.6, RM: 0.6, AM: 0.8, LW: 0.9, RW: 0.9, ST: 1 };

/** What a real manager would be muttering about. Once a minute. */
export function manage(S: MatchState, side: Side): void {
  const T = S.teams[side], R = S.rng;
  const min = S.phase === 'break' ? 45 : (S.half === 2 ? 45 : 0) + S.clock / 60;
  const lead = S.score[side] - S.score[1 - side]!;
  const mine = S.P.slice(from(side), from(side) + 11);
  const men = mine.filter(active).length, them = S.P.slice(from((1 - side) as Side), from((1 - side) as Side) + 11).filter(active).length;

  // the size of the gamble
  let push = 0;
  const late = clamp((min - 58) / 32, 0, 1);
  if (lead < 0) push = late * (0.24 + 0.36 * T.bold) + (lead <= -2 ? 0.06 : 0) + (min > 84 ? 0.14 : 0);
  else if (lead === 0) push = late * 0.2 * (T.bold - 0.35);
  else push = -late * (0.12 + 0.2 * (1 - T.bold)) * (lead === 1 ? 1 : 0.6);
  if (men < them) push -= 0.12 * (them - men) * (lead < 0 && min > 75 ? 0.2 : 1);
  if (Math.abs(push - T.push) > 0.12) emit(S, 'tactic', null, null, push, push > T.push ? 'pushes on' : 'drops off', -1, -1, side);
  T.push = push;
  T.tactic.wasteTime = lead > 0 && min > 78;

  // go where it hurts: which flank are we winning?
  if (min > 18 && T.tactic.focus !== 'centre') {
    let l = 0, r = 0;
    for (const p of mine) {
      if (p.off) continue;
      const y = T.tactic.slots[p.slot]!.y;
      const v = -Math.min(...p.respect) - Math.max(...p.respect);
      if (y < 0.3) l += v; else if (y > 0.7) r += v;
    }
    // he keeps to his plan until what he sees says otherwise
    const f: Focus = l - r > 0.35 ? 'left' : r - l > 0.35 ? 'right' : T.tactic.focus;
    if (f !== T.tactic.focus) {
      T.tactic.focus = f;
      emit(S, 'tactic', null, null, 0, `targets the ${f}`, -1, -1, side);
    }
  }

  // changes
  if (T.subs + T.pendingSubs.length >= MAX_SUBS) return;
  let bestOut = -1, bestOn = '', bestV = min < 55 ? 0.9 : 0.34 - 0.16 * late;
  for (const p of mine) {
    if (p.off || T.pendingSubs.some((s) => s.out === p.idx)) continue;
    const hurt = p.hurt > 0.45;
    if (p.pos === 'GK' && !hurt) continue;
    let need = hurt ? 3 * p.hurt : 0;
    need += clamp((0.68 - p.energy) * 1.7, 0, 1.1) + (p.yellow ? 0.12 + 0.2 * p.frus : 0) - 0.16 * p.conf - 0.1 * p.st.goals;
    // being roasted
    need += 0.32 * Math.max(0, Math.max(...p.respect) - 0.35);
    for (const q of T.bench) {
      if (T.used.includes(q.id) || T.pendingSubs.some((s) => s.on === q.id)) continue;
      const slotPos = p.pos;
      const cur = worth(p.own, p.fit, p.energy, slotPos);
      let gain = (worth(q.skills, atHome(q, slotPos), q.energy, slotPos) - cur) * 1.9;
      const lean = attacking[q.pos[0]!] - attacking[slotPos];
      gain += lean * (lead < 0 ? 0.5 * late : lead > 0 ? -0.4 * late : 0);
      const v = need + gain + rand(R) * 0.1;
      if (v > bestV) { bestV = v; bestOut = p.idx; bestOn = q.id; }
    }
  }
  if (bestOut >= 0) queueSub(S, side, bestOut, bestOn);
}

// ── The human voice from the touchline ──────────────────────────────────────

export type Talk = 'encourage' | 'demand' | 'calm' | 'praise';

/**
 * The same words land differently. A nervous boy shrinks when he is shouted
 * at; a big ego grows. Said too often, none of it means anything.
 */
export function talk(S: MatchState, side: Side, kind: Talk, weight = 1): void {
  const lead = S.score[side] - S.score[1 - side]!;
  for (let i = from(side), e = i + 11; i < e; i++) {
    const p = S.P[i]!, m = p.md;
    if (p.off) continue;
    let c = 0;
    if (kind === 'encourage') c = 0.05 + 0.2 * Math.max(0, -p.conf) + 0.1 * (0.6 - m.nerve);
    else if (kind === 'demand') {
      c = 0.32 * (m.nerve - 0.42) + 0.12 * (0.5 - m.workRate) + (lead < 0 ? 0.05 : -0.03);
      p.frus = clamp(p.frus + 0.1 * m.temper, 0, 1);
      p.runUntil = Math.max(p.runUntil, 0);
    } else if (kind === 'calm') {
      p.frus *= 1 - 0.6 * weight;
      c = 0.05 * (0.6 - m.composure) - 0.04 * Math.max(0, p.conf);
    } else {
      // earned praise lifts; unearned praise makes the comfortable more comfortable
      const good = p.st.goals * 0.4 + p.st.assists * 0.3 + p.conf;
      c = lead > 0 || good > 0.25 ? 0.1 + 0.05 * m.ego : -0.05 - 0.06 * (0.6 - m.workRate);
    }
    p.conf = clamp(p.conf + c * weight, -1, 1);
  }
  emit(S, 'tactic', null, null, weight, `talk:${kind}`, -1, -1, side);
}
