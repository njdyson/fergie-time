/** Puts the clubs and players of a file into a new world, each as good at each thing as his published ratings say. */
import { gauss, int, makeRng, type Rng } from '../../src/engine/rng.ts';
import { clamp } from '../../src/engine/pitch.ts';
import type { MindKey, SkillKey } from '../../src/engine/types.ts';
import { selectSide } from '../../src/world/brains.ts';
import { SCHOOLS, schoolTactic, shirt } from '../../src/world/clubs.ts';
import { dealFaces } from '../../src/world/faces.ts';
import { makePlayer, MIND_KEYS, price, rate, resetSerial, serialNow, SKILL_KEYS, wageFor, type Player } from '../../src/world/player.ts';
import { FULL } from '../../src/world/season.ts';
import { groupOf, type Group } from '../../src/world/style.ts';
import type { World } from '../../src/world/types.ts';
import { createWorld, fixtures } from '../../src/world/world.ts';
import { GROUPS, levelOfPoint, MIND, PLACES, seasonIn, SKILL, STYLES, type Pack, type PackMan } from './pack.ts';

const KEEPER = new Set<SkillKey>(['reflexes', 'handling', 'command', 'oneOnOne', 'kicking']);
interface Fit { a: number; b: number; sd: number }
const fit = (xs: Array<[number, number]>): Fit => {
  const n = xs.length, mx = xs.reduce((a, p) => a + p[0], 0) / n, my = xs.reduce((a, p) => a + p[1], 0) / n, sxx = xs.reduce((a, p) => a + (p[0] - mx) ** 2, 0) || 1, b = xs.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / sxx, a = my - b * mx;
  return { a, b, sd: Math.sqrt(xs.reduce((s, p) => s + (p[1] - a - b * p[0]) ** 2, 0) / n) || 1 };
};
/** What a man of each kind has for how good he is, out there and in here, so that what sets him apart there sets him apart here by as much. */
function rulers(pack: Pack): (m: PackMan, k: SkillKey, level: number) => number {
  const r = makeRng('rulers'), there = new Map<string, Fit>(), here = new Map<string, Fit>(), ours = new Map<Group, Player[]>();
  for (const pos of Object.values(PLACES)) { const g = groupOf(pos), men = ours.get(g) ?? []; for (let i = 0; i < 260; i++) men.push(makePlayer(r, { level: 0.5 + 0.2 * ((i % 20) / 20), pos, age: int(r, 20, 31) })); ours.set(g, men); }
  for (const g of GROUPS) {
    const men = pack.pool.filter((p) => groupOf(PLACES[p.ea]!) === g);
    for (const k of SKILL_KEYS) { there.set(g + k, fit(men.map((p) => [p.ovr, SKILL[k](p.stats, g)]))); here.set(g + k, fit(ours.get(g)!.map((p) => [rate(p), p.skills[k]]))); }
  }
  return (m, k, level) => { const g = groupOf(m.pos[0]!), t = there.get(g + k)!, h = here.get(g + k)!, z = m.stats ? clamp((SKILL[k](m.stats, g) - t.a - t.b * m.ovr) / t.sd, -2.6, 2.6) : 0; return h.a + h.b * level + z * h.sd; };
}
function natures(pack: Pack): (m: PackMan, k: MindKey) => number {
  const f = new Map<string, Fit>();
  for (const [k, of] of Object.entries(MIND)) for (const g of GROUPS) f.set(g + k, fit(pack.pool.filter((p) => groupOf(PLACES[p.ea]!) === g).map((p) => [p.ovr, of(p.stats)])));
  return (m, k) => { const t = f.get(groupOf(m.pos[0]!) + k); return t && m.stats ? clamp((MIND[k]!(m.stats) - t.a - t.b * m.ovr) / t.sd, -2.5, 2.5) : 0; };
}
/** Move everything together until he is as good as he should be. */
export function settle(p: Player, level: number): void {
  for (let n = 0; n < 5; n++) { const off = level - rate(p); for (const s of SKILL_KEYS) if (p.pos[0] === 'GK' || !KEEPER.has(s)) p.skills[s] = clamp(p.skills[s] + off, 0.03, 0.98); }
}
/** The years he has been at the club he is at, without a break, the latest first. */
const stay = (m: PackMan, pack: Pack): number[] => {
  const at = new Set(m.seasons.filter((s) => pack.ours[s[2]] === m.club).map((s) => s[1])), out: number[] = [];
  for (let y = at.has(2026) ? 2026 : 2025; at.has(y); y--) out.push(y);
  return out;
};
const YOUTH = 0.0145;

export interface Seated { w: World; /** the man in the file behind each player */ who: Map<string, PackMan> }
/** A year early, like any new world, with everybody already at the club he is at now. */
export function seat(seed: string, pack: Pack): Seated {
  const w = createWorld(seed, 'The Gaffer', FULL), r: Rng = w.rng, skill = rulers(pack), nature = natures(pack), who = new Map<string, PackMan>();
  resetSerial(w.serial);
  w.called = { leagues: pack.history.leagues, cup: pack.history.cup, others: {} };
  const left = [...w.clubs];
  for (const k of pack.clubs) {
    const c = left.splice(left.findIndex((x) => x.div === k.div), 1)[0]!;
    for (const id of c.squad) delete w.players[id];
    const used = new Set<number>(), men = pack.men.filter((m) => m.club === k.key).map((m): Player => {
      const level = levelOfPoint(m.ovr), age = m.age - 1, p = makePlayer(r, { level, pos: m.pos[0]!, age }), years = stay(m, pack);
      for (const s of SKILL_KEYS) if (m.pos[0] === 'GK' || !KEEPER.has(s)) p.skills[s] = skill(m, s, level);
      for (const q of MIND_KEYS) { let v = 0.5 + 0.12 * nature(m, q); for (const s of m.styles) v += (STYLES[s.replace('+', '')]?.[q] ?? 0) * (s.endsWith('+') ? 1.5 : 1); p.mind[q] = clamp(v, 0.03, 0.97); }
      Object.assign(p, { first: m.first, last: m.last || m.first, name: m.last ? `${m.first[0]}. ${m.last}` : m.first, nation: m.nation, pos: m.pos, foot: m.foot, weakFoot: clamp(0.02 + 0.18 * m.weak, 0.05, 0.95), height: m.height ?? p.height, kind: 'real', known: 0.12, joined: years.length ? seasonIn(years[years.length - 1]!) : 1, contract: int(r, 2, 4) });
      settle(p, level);
      const room = age < 28 ? (28 - age) * YOUTH * (0.4 + 0.9 * Math.abs(gauss(r))) : 0;
      p.ceiling = clamp(level + room, level, 0.93); p.fame = level; price(p); p.wage = wageFor(p);
      if (m.face) p.mug = m.face;
      p.num = m.num && !used.has(m.num) ? m.num : 0; used.add(p.num);
      who.set(p.id, m);
      return p;
    });
    for (const p of men) if (!p.num) p.num = shirt(r, p.pos[0]!, used);
    // men who have been team-mates for years know each other's game
    for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
      const a = stay(who.get(men[i]!.id)!, pack), b = stay(who.get(men[j]!.id)!, pack), n = Math.min(a.length, b.length), v = Math.min(0.5, 0.1 + 0.08 * n);
      if (v > 0.2) { men[i]!.bonds[men[j]!.id] = v; men[j]!.bonds[men[i]!.id] = v; }
    }
    for (const p of men) w.players[p.id] = p;
    Object.assign(c, { id: k.id, name: k.name, short: k.short, nick: k.nick, ground: k.ground, seats: k.seats, colours: k.colours, rep: k.rep, cash: k.cash, squad: men.map((p) => p.id), xi: [], bench: [] });
    c.boss.name = k.boss; if (SCHOOLS[k.school]) c.boss.school = k.school; c.boss.belief = { ...c.boss.belief, [k.form]: { v: 0.5, n: 4 } }; c.tactic = schoolTactic(r, c.boss, k.form);
    selectSide(w, c);
  }
  w.cupIn = w.clubs.map((c) => c.id);
  fixtures(w);
  w.serial = serialNow(); w.faces = [];
  for (const p of Object.values(w.players)) delete p.face;
  dealFaces(w);
  return { w, who };
}
