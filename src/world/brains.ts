/** Rival managers: who they pick, how they set up, what they learn. */
import { anger } from './character.ts';
import { rand, type Rng } from '../engine/rng.ts';
import { FORMATIONS, ROLES_FOR, atHome } from '../engine/roles.ts';
import type { MatchSetup, Pos, RoleId, Slot, Squaddie, Tactic, TeamSheet } from '../engine/types.ts';
import { c01, clamp } from '../engine/pitch.ts';
import { rate, type Player } from './player.ts';
import { asJudged } from './repute.ts';
import { assistantOf, trustOf } from './staff.ts';
import { roleFit } from './style.ts';
import { SCHOOLS, schoolTactic } from './clubs.ts';
import { FINAL } from './season.ts';
import type { Club, Fixture, World } from './types.ts';

export const clubOf = (w: World, id: string): Club => w.clubs.find((c) => c.id === id)!;
export const squadOf = (w: World, c: Club): Player[] => c.squad.map((id) => w.players[id]!).filter(Boolean);
export const available = (p: Player): boolean => p.injury <= 0 && p.ban <= 0;

/** How useful he would be in a slot today. */
export function useIn(p: Player, pos: Pos): number {
  const f = atHome(p, pos);
  const form = p.form.length ? p.form.reduce((a, b) => a + b, 0) / p.form.length - 6.6 : 0;
  return rate(p, pos) * (0.65 + 0.35 * f) * (0.62 + 0.38 * p.energy) * (1 + 0.012 * clamp(form, -1.5, 1.5) + 0.02 * p.morale);
}

/** Best eleven for a set of slots. Greedy, then swaps until nobody can be improved. */
export function pickEleven(squad: Player[], slots: Slot[], bias?: (p: Player) => number): string[] {
  const pool = squad.filter(available);
  const men = pool.length >= 11 ? pool : [...pool, ...squad.filter((p) => !available(p))];
  const val = slots.map((s) => men.map((p) => useIn(p, s.pos) + (bias ? bias(p) : 0)));
  const at: number[] = new Array<number>(slots.length).fill(-1);
  const used = new Set<number>();
  // scarce positions first: the slot with the biggest drop to its second choice
  const order = slots.map((_, i) => i).sort((a, b) => gap(val[b]!) - gap(val[a]!));
  for (const i of order) {
    let best = -1;
    for (let j = 0; j < men.length; j++) if (!used.has(j) && (best < 0 || val[i]![j]! > val[i]![best]!)) best = j;
    at[i] = best; used.add(best);
  }
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < slots.length; i++) {
      for (let k = i + 1; k < slots.length; k++) {
        const a = at[i]!, b = at[k]!;
        if (val[i]![b]! + val[k]![a]! > val[i]![a]! + val[k]![b]! + 1e-6) { at[i] = b; at[k] = a; moved = true; }
      }
      for (let j = 0; j < men.length; j++) if (!used.has(j) && val[i]![j]! > val[i]![at[i]!]! + 1e-6) { used.delete(at[i]!); at[i] = j; used.add(j); moved = true; }
    }
    if (!moved) break;
  }
  return at.map((j) => men[j]!.id);
}
const gap = (v: number[]): number => { const s = [...v].sort((a, b) => b - a); return (s[0] ?? 0) - (s[1] ?? 0); };

export function pickBench(squad: Player[], xi: string[], n = 9): string[] {
  const rest = squad.filter((p) => !xi.includes(p.id) && available(p)).sort((a, b) => useIn(b, b.pos[0]!) - useIn(a, a.pos[0]!));
  const out: Player[] = [];
  const want: Pos[][] = [['GK'], ['CB'], ['LB', 'RB'], ['DM', 'CM'], ['CM', 'AM'], ['LW', 'RW', 'LM', 'RM'], ['ST']];
  for (const ps of want) { const p = rest.find((q) => !out.includes(q) && ps.includes(q.pos[0]!)); if (p) out.push(p); }
  for (const p of rest) { if (out.length >= n) break; if (!out.includes(p) && p.pos[0] !== 'GK') out.push(p); }
  return out.slice(0, n).map((p) => p.id);
}

/** Two men change places, on the pitch, the bench or out of the squad for the day. What each position is asked to do stays as it was. */
export function trade(c: Club, a: string, b: string): void {
  const turn = (id: string): string => (id === a ? b : id === b ? a : id);
  c.xi = c.xi.map(turn); c.bench = c.bench.map(turn);
}

export function bestRole(p: Player, pos: Pos, school = ''): RoleId {
  const taste: Partial<Record<RoleId, number>> = school === 'route' ? { targetMan: 0.08, stopper: 0.04 } : school === 'keep' ? { deepPlaymaker: 0.05, ballPlayer: 0.06, falseNine: 0.03, sweeperKeeper: 0.05 } : school === 'press' ? { pressForward: 0.07, boxToBox: 0.04 } : school === 'wide' ? { winger: 0.07, wingBack: 0.05 } : {};
  return ROLES_FOR[pos].map((r) => ({ r, v: roleFit(p, r) + (taste[r] ?? 0) })).sort((a, b) => b.v - a.v)[0]!.r;
}

/** How strong an eleven looks on paper. */
export const paper = (w: World, ids: string[], slots: Slot[]): number => ids.reduce((s, id, i) => s + useIn(w.players[id]!, slots[i]!.pos), 0) / 11;

/** Which of the shapes he believes in suits the men he has. */
export function chooseFormation(r: Rng, w: World, c: Club): string {
  const squad = squadOf(w, c);
  let best = '4-4-2', bv = -9;
  for (const f of Object.keys(c.boss.belief)) {
    const slots = FORMATIONS[f]!;
    const v = paper(w, pickEleven(squad, slots), slots) * 9 + c.boss.belief[f]!.v + 0.05 * rand(r);
    if (v > bv) { bv = v; best = f; }
  }
  return best;
}

export interface Prep { tactic: Tactic; notes: string[] }
/** The week before: what does he change for this opponent? */
export function prepare(w: World, c: Club, opp: Club, home: boolean): Prep {
  const b = c.boss, t = structuredClone(c.tactic), notes: string[] = [];
  const edge = levelOf(w, c) - levelOf(w, opp) + (home ? 0.008 : -0.008);
  const study = 0.3 + 0.7 * b.sly;
  const add = (k: 'mentality' | 'line' | 'press' | 'direct' | 'tempo' | 'compact' | 'width' | 'counterPress', v: number): void => { t[k] = clamp(t[k] + v, 0.05, 0.95); };
  if (edge < -0.025) { const k = (1 - 0.6 * b.bold); add('mentality', -0.16 * k); add('line', -0.14 * k); add('compact', 0.12 * k); add('direct', 0.08 * k); if (k > 0.5) notes.push('will sit deeper than usual'); }
  else if (edge > 0.025) { add('mentality', 0.1); add('line', 0.06); }
  const o = opp.tactic;
  if (o.line > 0.64 && b.sly > 0.35) { add('direct', 0.16 * study); notes.push('plans to go over your high line'); }
  if (o.press > 0.7 && b.sly > 0.45) { add('direct', 0.1 * study); add('tempo', 0.1 * study); notes.push('wants to beat the press with quick, early balls'); }
  if (o.line < 0.32 && b.sly > 0.4) { add('width', 0.12 * study); notes.push('will try to stretch a deep defence'); }
  // pick on somebody
  if (b.sly > 0.5) {
    const men = opp.xi.map((id) => w.players[id]);
    const v = (pos: Pos[]): number => { const xs = opp.tactic.slots.map((s, i) => (pos.includes(s.pos) && men[i] ? useIn(men[i]!, s.pos) : -1)).filter((x) => x >= 0); return xs.length ? Math.min(...xs) : 0.6; };
    const l = v(['LB', 'LM']), rr = v(['RB', 'RM']);
    // their left back is on our right
    if (l < rr - 0.035) { t.focus = 'right'; notes.push('has spotted something on your left'); } else if (rr < l - 0.035) { t.focus = 'left'; notes.push('has spotted something on your right'); }
  }
  return { tactic: t, notes };
}
export const levelOf = (w: World, c: Club): number => {
  const xs = squadOf(w, c).map((p) => rate(p)).sort((a, b) => b - a).slice(0, 14);
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
};

/** Names an eleven and bench for an AI club. */
export function selectSide(w: World, c: Club): void {
  const youth = 0.02 * (c.boss.trustsYouth - 0.4);
  c.xi = pickEleven(squadOf(w, c), c.tactic.slots, (p) => (p.age < 22 ? youth : 0) + (c.xi.includes(p.id) ? 0.004 : 0));
  c.bench = pickBench(squadOf(w, c), c.xi);
  c.tactic.slots.forEach((s, i) => { s.role = bestRole(w.players[c.xi[i]!]!, s.pos, c.boss.school); });
}

/**
 * Fill the holes in my side for one match. Never moves a fit man. Whoever makes way keeps
 * his place in the side I picked, and has it back once the match is over: see pickedSide.
 */
export function patchSide(w: World, c: Club): void {
  pickedSide(w, c);
  const squad = squadOf(w, c).map((p) => asJudged(w, p, trustOf(assistantOf(w)))), bench0 = c.bench, subs: NonNullable<World['standIns']>['subs'] = [];
  const ok = (id: string | undefined): boolean => !!id && c.squad.includes(id) && available(w.players[id]!);
  const taken = new Set(c.xi.filter((id, i) => ok(id) && c.xi.indexOf(id) === i));
  c.xi = c.tactic.slots.map((s, i) => {
    const id = c.xi[i];
    if (ok(id) && c.xi.indexOf(id!) === i) return id!;
    const best = squad.filter((p) => available(p) && !taken.has(p.id)).sort((a, b) => useIn(b, s.pos) - useIn(a, s.pos))[0] ?? squad.find((p) => !taken.has(p.id))!;
    taken.add(best.id);
    subs.push({ slot: i, out: id ?? '', on: best.id });
    return best.id;
  });
  const bench = c.bench.filter((id, i) => ok(id) && !taken.has(id) && c.bench.indexOf(id) === i);
  if (bench.length < 9) for (const id of pickBench(squad, [...c.xi, ...bench], 9)) { if (bench.length >= 9) break; bench.push(id); }
  c.bench = bench.slice(0, 9);
  if (subs.length || c.bench.join() !== bench0.join()) w.standIns = { subs, bench: bench0, filled: [...c.bench] };
}
/** Back to the side I picked, apart from anything I have changed myself since it was patched. */
export function pickedSide(w: World, c: Club): void {
  const s = w.standIns;
  w.standIns = null;
  if (!s) return;
  const back = s.subs.filter((x) => x.out !== x.on && c.xi[x.slot] === x.on && c.squad.includes(x.out) && !c.xi.includes(x.out) && !c.bench.includes(x.out));
  for (const x of back) c.xi[x.slot] = x.out;
  const mine = c.bench.join() !== s.filled.join(), on = back.map((x) => x.on).filter((id) => s.bench.includes(id));
  // those who stood in from the bench go back to it
  c.bench = (mine ? [...on, ...c.bench] : s.bench).filter((id, i, xs) => c.squad.includes(id) && !c.xi.includes(id) && xs.indexOf(id) === i).slice(0, 9);
}

const strip = (p: Player, num: number, cross = 0): Squaddie => ({
  id: p.id, name: p.last, num, pos: p.pos, skills: p.skills, mind: cross ? { ...p.mind, aggression: Math.min(0.97, p.mind.aggression + cross) } : p.mind, habits: p.habits, foot: p.foot, weakFoot: p.weakFoot, height: p.height, energy: p.energy, morale: p.morale, bonds: p.bonds, foes: p.foes ?? {},
});

export function sheet(w: World, c: Club, tactic: Tactic, auto: boolean): TeamSheet {
  // one of mine who is angry takes it out on somebody
  const him = (id: string): Squaddie => { const p = w.players[id]!; return strip(p, p.num, c.id === w.me ? anger(p, w) : 0); };
  return {
    id: c.id, name: c.name, tactic, xi: c.xi.map(him), bench: c.bench.map(him),
    autoManage: auto, managerBoldness: c.id === w.me ? assistantOf(w).bold : c.boss.bold, ...(c.id === w.me && w.takers?.length ? { takers: [...w.takers] } : {}),
  };
}

/** How a tactic plays, whoever lines up in it. */
const dials = ({ slots: _s, name: _n, ...rest }: Tactic): string => JSON.stringify(rest);
/** Is the plan the assistant talked me into still on for this match? Changing my own tactics since then calls it off. */
export function planFor(w: World, f: Fixture): NonNullable<World['forToday']> | null {
  const t = w.forToday;
  return t && t.fixture === f.id && t.season === w.season && dials(t.usual) === dials(clubOf(w, w.me).tactic) ? t : null;
}
/** How my side goes out for this match: my own tactics, unless I took a suggestion of the assistant's for the day. */
export function tacticFor(w: World, f: Fixture): Tactic {
  const t = clubOf(w, w.me).tactic, p = planFor(w, f);
  return structuredClone(p ? { ...p.tactic, name: t.name, slots: t.slots } : t);
}

/** Everything the engine needs to play a fixture. AI sides must already be selected. `usual` leaves out any plan for the day. */
export function setupFor(w: World, f: Fixture, usual = false): MatchSetup {
  const h = clubOf(w, f.home), a = clubOf(w, f.away);
  const side = (c: Club, o: Club, home: boolean): TeamSheet => (c.id === w.me ? sheet(w, c, usual ? structuredClone(c.tactic) : tacticFor(w, f), w.settings.autoSubs) : sheet(w, c, prepare(w, c, o, home).tactic, true));
  const final = f.comp === 'cup' && f.round === FINAL;
  return {
    seed: `${w.seed}-${w.season}-${f.id}`, home: side(h, a, true), away: side(a, h, false),
    referee: w.refs[(f.id * 7 + w.season) % w.refs.length]!, crowd: final ? 0.1 : c01(0.3 + 0.7 * (f.gate / h.seats)), ...(f.comp === 'cup' ? { extraTime: true } : {}),
  };
}

/**
 * After the whistle he asks whether it is working. `surprise` is the goal
 * difference compared with what the squads promised.
 */
export function reflect(r: Rng, w: World, c: Club, surprise: number): string | null {
  const b = c.boss, f = c.tactic.name;
  const s = clamp(surprise, -3, 3) / 3;
  const m = (b.belief[f] ??= { v: 0, n: 0 });
  m.n++;
  m.v += (s - m.v) * Math.max(0.08, 1 / (m.n + 2));
  b.mood += (s - b.mood) * 0.22;
  // tinkers with what he has
  if (b.stubborn < 0.75) {
    const k = (['line', 'press', 'direct', 'mentality', 'tempo', 'width'] as const)[Math.floor(rand(r) * 6)]!;
    const step = (rand(r) - 0.5) * 0.08 * (s < 0 ? 1.6 : 0.5);
    c.tactic[k] = Math.round(clamp(c.tactic[k] + step, 0.05, 0.95) * 100) / 100;
  }
  if (b.mood < -0.2 - 0.3 * b.stubborn && rand(r) < 0.55 - 0.4 * b.stubborn) {
    // rip it up
    if (rand(r) < 0.25 + 0.4 * b.bold) { const all = Object.keys(FORMATIONS).filter((x) => !b.belief[x]); const nf = all[Math.floor(rand(r) * all.length)]; if (nf) b.belief[nf] = { v: 0.02, n: 0 }; }
    const next = chooseFormation(r, w, c);
    b.mood *= 0.3;
    if (next !== f) {
      const old = c.tactic;
      c.tactic = schoolTactic(r, b, next);
      for (const k of ['line', 'press', 'direct', 'tempo'] as const) c.tactic[k] = Math.round((c.tactic[k] * 0.6 + old[k] * 0.4) * 100) / 100;
      return next;
    }
  }
  return null;
}
export const schoolOf = (c: Club): { name: string; say: string } => SCHOOLS[c.boss.school]!;
