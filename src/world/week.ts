/** Time passing: results land, bodies mend, boys become men, bills arrive. */
import { chance, gauss, int, rand } from '../engine/rng.ts';
import type { MatchSetup, MindKey, SkillKey } from '../engine/types.ts';
import { c01, clamp } from '../engine/pitch.ts';
import { SKILL_KEYS, keySkills, price, rate, type Player, type SeasonLine } from './player.ts';
import type { Report } from './report.ts';
import { clubOf, levelOf, patchSide, reflect, selectSide, setupFor, squadOf } from './brains.ts';
import { clubOfPlayer, marketWeek, story, wageBill } from './market.ts';
import { makeBoss, SCHOOLS, schoolTactic } from './clubs.ts';
import { CUP_ROUNDS, drawCup, place, table, winnerOf } from './season.ts';
import { news } from './news.ts';
import { coachOf } from './staff.ts';
import { commonLesson, takeHome, type Common } from './learning.ts';
import { CUP_NAME, type Club, type Drill, type Fixture, type World } from './types.ts';

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const r2 = (v: number): number => Math.round(v * 100) / 100;

// ── Before the matches ──────────────────────────────────────────────────────

export interface Today { fixtures: Fixture[]; mine: Fixture | null; setups: Array<{ id: number; setup: MatchSetup }>; changed: string[] }

/** Everything that will be played today. My own side is only patched, never chosen. */
export function openMatchday(w: World): Today {
  const fixtures = w.fixtures.filter((f) => f.md === w.md && !f.score);
  const me = clubOf(w, w.me);
  let changed: string[] = [];
  for (const f of fixtures) {
    for (const id of [f.home, f.away]) { const c = clubOf(w, id); if (id === w.me) changed = patchSide(w, me); else selectSide(w, c); }
    f.gate = crowd(w, f);
  }
  const mine = fixtures.find((f) => f.home === w.me || f.away === w.me) ?? null;
  return { fixtures, mine, setups: fixtures.map((f) => ({ id: f.id, setup: setupFor(w, f) })), changed };
}

function crowd(w: World, f: Fixture): number {
  const h = clubOf(w, f.home), a = clubOf(w, f.away);
  const form = [...h.form].slice(-5).reduce((s, x) => s + (x === 'W' ? 1 : x === 'D' ? 0.3 : -0.4), 0) / 5;
  const pull = 0.62 + 0.16 * form + 0.26 * a.rep + (f.comp === 'cup' ? -0.12 + 0.09 * f.round : 0) + 0.05 * gauss(w.rng);
  if (f.comp === 'cup' && f.round === 4) return 60000;
  return Math.round(h.seats * clamp(pull, 0.25, 1));
}

// ── After the matches ───────────────────────────────────────────────────────

const blankLine = (season: number, club: string): SeasonLine => ({ season, club, apps: 0, mins: 0, goals: 0, assists: 0, xg: 0, shots: 0, passes: 0, passesOk: 0, tackles: 0, takeOns: 0, takeOnsOk: 0, keyPasses: 0, yellows: 0, reds: 0, motm: 0, rating: 0, cleanSheets: 0, saves: 0 });
export function lineOf(p: Player, season: number, club: string): SeasonLine {
  const l = p.lines[p.lines.length - 1];
  if (l && l.season === season && l.club === club) return l;
  const n = blankLine(season, club);
  p.lines.push(n);
  return n;
}
/** Totals across clubs for one season. */
export function seasonTotal(p: Player, season: number): SeasonLine {
  const t = blankLine(season, '');
  let rated = 0;
  for (const l of p.lines) {
    if (l.season !== season) continue;
    for (const k of ['apps', 'mins', 'goals', 'assists', 'xg', 'shots', 'passes', 'passesOk', 'tackles', 'takeOns', 'takeOnsOk', 'keyPasses', 'yellows', 'reds', 'motm', 'cleanSheets', 'saves'] as const) t[k] += l[k];
    rated += l.rating * l.apps;
    t.club = l.club;
  }
  t.rating = t.apps ? r2(rated / t.apps) : 0;
  return t;
}

const HURTS: Array<[string, number, number]> = [['a dead leg', 1, 1], ['a twisted ankle', 1, 3], ['a tight hamstring', 1, 3], ['a knock to the knee', 2, 4], ['a pulled calf', 2, 5], ['a torn hamstring', 4, 8], ['a broken metatarsal', 6, 10], ['knee ligament damage', 10, 24]];

function applyReport(w: World, f: Fixture, rep: Report, common: Common): void {
  f.score = rep.score; f.pens = rep.pens; f.xg = rep.xg;
  f.goals = rep.goals.map((g) => [g.side, g.label, g.id, g.own ? 1 : 0]);
  const teams = [clubOf(w, f.home), clubOf(w, f.away)] as const;
  for (const l of rep.lines) {
    const p = w.players[l.id];
    if (!p) continue;
    const c = teams[l.side], own = rep.score[l.side], opp = rep.score[1 - l.side]!;
    const me = c.id === w.me;
    p.habits = takeHome(p, l, common);
    for (const [id, b] of Object.entries(l.bonds)) if (b > 0.2 && c.squad.includes(id)) p.bonds[id] = r3(b);
    const foes = Object.entries({ ...(p.foes ?? {}), ...l.foes }).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    p.foes = Object.fromEntries(foes);
    p.energy = r3(l.energy);
    p.form.push(l.rating); if (p.form.length > 6) p.form.shift();
    for (const k of Object.keys(l.trace) as Array<keyof typeof l.trace>) p.trace[k] = Math.round(p.trace[k] + l.trace[k]);
    if (me && l.heat.length) { const h = (p.heat ??= new Array<number>(96).fill(0)); for (let i = 0; i < 96; i++) h[i]! += l.heat[i]!; }
    const s = lineOf(p, w.season, c.id);
    s.rating = r2((s.rating * s.apps + l.rating) / (s.apps + 1));
    s.apps++; s.mins += l.mins; s.goals += l.st.goals; s.assists += l.st.assists; s.xg = r2(s.xg + l.st.xg); s.shots += l.st.shots; s.passes += l.st.passes; s.passesOk += l.st.passesOk;
    s.tackles += l.st.tacklesOk; s.takeOns += l.st.takeOns; s.takeOnsOk += l.st.takeOnsOk; s.keyPasses += l.st.keyPasses; s.saves += l.st.saves;
    if (opp === 0 && l.mins > 60) s.cleanSheets++;
    if (rep.motm === p.id) { s.motm++; if (me) story(w, p, `Man of the match against ${teams[1 - l.side]!.name}`); }
    // discipline
    if (l.red) { s.reds++; p.ban = Math.max(p.ban, l.yellow ? 1 : int(w.rng, 1, 3)); if (me) { news(w, 'player', `${p.last} suspended`, `Out for ${p.ban} ${p.ban === 1 ? 'match' : 'matches'} after his red card.`, { player: p.id }); story(w, p, `Sent off against ${teams[1 - l.side]!.name}`); } }
    else if (l.yellow) { s.yellows++; p.yellows++; if (p.yellows % 5 === 0) { p.ban = Math.max(p.ban, 1); if (me) news(w, 'player', `${p.last} banned for one match`, `That was yellow card number ${p.yellows} this season.`, { player: p.id }); } }
    // injuries
    if (l.hurt > 0.3) {
      const sev = clamp(l.hurt + gauss(w.rng) * 0.12, 0, 1);
      const h = HURTS[clamp(Math.floor(Math.pow(sev, 1.4) * HURTS.length), 0, HURTS.length - 1)]!;
      p.injury = int(w.rng, h[1], h[2]); p.injuryNote = h[0];
      if (me) { news(w, 'injury', `${p.last} out for ${p.injury} ${p.injury === 1 ? 'week' : 'weeks'}`, `The physio says it is ${h[0]}.`, { player: p.id }); if (p.injury > 5) story(w, p, `Out for ${p.injury} weeks with ${h[0]}`); }
    }
    // the head
    const res = own > opp ? 0.1 : own < opp ? -0.1 : 0;
    p.morale = r3(clamp(p.morale + (clamp(0.9 * (p.content - 0.5) + 0.2 * (l.rating - 6.6) + res * 1.6, -1, 1) - p.morale) * 0.3, -1, 1));
    // big moments leave a mark on character
    const late = rep.goals.find((g) => g.id === p.id && g.min >= 85 && !g.own && Math.abs(own - opp) <= 1);
    if (late) { p.mind.nerve = r3(c01(p.mind.nerve + 0.012)); if (me) story(w, p, `Scored in the ${late.label} minute ${own > opp ? 'to beat' : 'against'} ${teams[1 - l.side]!.name}`); }
    for (const k of rep.kicks) if (k.id === p.id) { p.mind.nerve = r3(c01(p.mind.nerve + (k.scored ? 0.01 : -0.014))); if (me && !k.scored) story(w, p, `Missed in the shoot-out against ${teams[1 - l.side]!.name}`); }
    if (l.st.goals >= 3 && me) story(w, p, `Hat-trick against ${teams[1 - l.side]!.name}`);
    if (s.apps === 1 && p.age <= 19 && me && p.lines.length === 1) story(w, p, `Debut at ${p.age}`);
  }
  // clubs
  for (const side of [0, 1] as const) {
    const c = teams[side], o = teams[1 - side]!, d = rep.score[side] - rep.score[1 - side]!;
    c.form = (c.form + (d > 0 ? 'W' : d < 0 ? 'L' : 'D')).slice(-8);
    const expect = clamp((levelOf(w, c) - levelOf(w, o)) * 26 + (side === 0 ? 0.3 : -0.3), -2.6, 2.6);
    if (c.id === w.me) boardAfter(w, c, o, d, expect, f);
    else {
      const nf = reflect(w.rng, w, c, d - expect);
      if (nf && (c.div === clubOf(w, w.me).div || c.rep > 0.75)) news(w, 'world', `${c.name} change shape`, `${c.boss.name} has lost patience and switched to ${nf}.`, { club: c.id });
    }
  }
  const home = teams[0];
  const take = Math.round(f.gate * (0.017 + 0.012 * home.rep));
  if (f.comp === 'cup') { const half = Math.round(take / 2); for (const c of teams) { c.cash += half; c.books.gate += half; } } else { home.cash += take; home.books.gate += take; }
}

function boardAfter(w: World, c: Club, o: Club, d: number, expect: number, f: Fixture): void {
  const b = w.board;
  const s = clamp(d, -3, 3) - expect;
  b.confidence = clamp(b.confidence + s * 2.4 + (d > 0 ? 1.5 : d < 0 ? -1.8 : 0) + (f.comp === 'cup' ? (d > 0 ? 1 : -0.5) : 0), 0, 100);
  w.career.p++; if (d > 0) w.career.w++; else if (d < 0) w.career.l++; else w.career.d++;
  if (d >= 4) news(w, 'result', `${c.name} hit ${f.home === c.id ? f.score![0] : f.score![1]}`, `The fans will be talking about that win over ${o.name} for a while.`, { club: o.id });
}

/** What the engine cannot see: the table, the cup and the back pages. */
function paperRound(w: World, played: Fixture[]): void {
  const me = clubOf(w, w.me);
  for (const f of played) {
    if (f.home === w.me || f.away === w.me || !f.score) continue;
    const h = clubOf(w, f.home), a = clubOf(w, f.away), d = f.score[0] - f.score[1];
    const shock = f.comp === 'cup' && ((h.div < a.div && (d < 0 || (d === 0 && f.pens && f.pens[0] < f.pens[1]))) || (a.div < h.div && (d > 0 || (d === 0 && f.pens && f.pens[0] > f.pens[1]))));
    if (shock) { const win = clubOf(w, winnerOf(f)!), lose = win === h ? a : h; news(w, 'cup', `${win.name} knock out ${lose.name}`, `${f.score[0]}-${f.score[1]}${f.pens ? ', on penalties' : ''}. A second division side sends a first division one home.`, { club: win.id }); }
    else if (Math.abs(d) >= 6 && h.div === me.div) news(w, 'world', `${h.name} ${f.score[0]}-${f.score[1]} ${a.name}`, 'One of those afternoons.', { club: d > 0 ? h.id : a.id });
  }
}

// ── The week ────────────────────────────────────────────────────────────────

const DRILLS: Record<Drill, { up: SkillKey[]; tire: number; injure: number; grow: number }> = {
  balanced: { up: [], tire: 0, injure: 1, grow: 1 },
  possession: { up: ['passing', 'technique', 'vision'], tire: 0, injure: 1, grow: 1 },
  finishing: { up: ['finishing', 'longShots', 'heading', 'crossing'], tire: 0, injure: 1, grow: 1 },
  defending: { up: ['tackling', 'marking', 'positioning', 'concentration'], tire: 0, injure: 1, grow: 1 },
  fitness: { up: ['stamina', 'strength', 'pace', 'accel', 'agility', 'jumping'], tire: 0.12, injure: 1.5, grow: 1.05 },
  setPieces: { up: ['crossing', 'heading', 'jumping', 'longShots'], tire: 0, injure: 0.9, grow: 0.9 },
  rest: { up: [], tire: -0.35, injure: 0.5, grow: 0.35 },
  matchPrep: { up: ['anticipation', 'positioning', 'concentration'], tire: 0, injure: 0.9, grow: 0.7 },
};
export const DRILL_NAMES: Record<Drill, [string, string]> = {
  balanced: ['Balanced', 'A bit of everything.'], possession: ['Keep the ball', 'Passing, touch and vision. Bonds between players form faster.'], finishing: ['Finishing', 'Shooting, crossing and heading.'],
  defending: ['Defending', 'Tackling, marking and shape.'], fitness: ['Fitness', 'Builds engines and speed. Legs are heavier on matchday and injuries are likelier.'], setPieces: ['Dead balls', 'Deliveries, headers and free kicks.'],
  rest: ['Rest', 'Little growth, fresh legs.'], matchPrep: ['Match preparation', 'Reading the game. Helps you to know the next opponent.'],
};

/** How much a body and brain still have to give at this age. */
const springs = (age: number): number => (age <= 18 ? 1.25 : age <= 20 ? 1.1 : age <= 22 ? 0.85 : age <= 24 ? 0.58 : age <= 26 ? 0.34 : age <= 28 ? 0.16 : 0.05);
const LEGS: SkillKey[] = ['pace', 'accel', 'agility', 'stamina', 'jumping'];
const WISE: SkillKey[] = ['anticipation', 'positioning', 'concentration', 'vision', 'command'];

function develop(w: World, c: Club, p: Player, days: number, drill: Drill): void {
  const R = w.rng, wk = days / 7, D = DRILLS[drill];
  const last = p.lines[p.lines.length - 1];
  const share = last && last.season === w.season ? c01(last.mins / Math.max(90, 90 * (w.md + 1) * 0.86)) : 0.15;
  const room = c01((p.ceiling - rate(p)) / 0.09);
  const g = springs(p.age) * Math.sqrt(room) * (0.7 + 0.6 * c.coaching) * (0.45 + 0.85 * share) * D.grow * (0.8 + 0.4 * p.mind.workRate) * (p.injury > 0 ? 0.15 : 1) * wk;
  const keys = keySkills(p.pos[0]!);
  const t = p.trace, n = Math.max(80, t.n);
  // you become what you do
  const does: Partial<Record<SkillKey, number>> = { dribbling: (t.takeOn + t.carry * 0.3) / n * 5, crossing: t.cross / n * 9, longShots: t.shootFar / n * 16, finishing: t.shootBox / n * 14, vision: (t.through + t.switch) / n * 7, passing: t.short / n * 0.7 };
  for (const k of SKILL_KEYS) {
    const at = keys.indexOf(k);
    const base = at < 0 ? 0.12 : 1.25 - 0.07 * at;
    const w_ = base * (D.up.includes(k) ? 1.7 : D.up.length ? 0.85 : 1) * (p.focus === k ? 2.8 : p.focus && p.focus !== 'rest' ? 0.86 : 1) + 0.25 * Math.min(1.5, does[k] ?? 0);
    let d = 0.00125 * g * w_ * (0.4 + 1.2 * rand(R));
    if (p.age > 29 && LEGS.includes(k)) d -= 0.00036 * (p.age - 29) * wk * (0.6 + 0.8 * rand(R)) * (1.25 - 0.5 * p.skills.stamina);
    if (p.age > 32 && !WISE.includes(k) && !LEGS.includes(k)) d -= 0.00022 * (p.age - 32) * wk;
    if (p.age > 23 && p.age < 35 && WISE.includes(k)) d += 0.0002 * share * wk * (at >= 0 || k === 'concentration' ? 1 : 0.3);
    if (d === 0) continue;
    const v = clamp(p.skills[k] + d, 0.02, 0.985);
    p.growth[k] = r3((p.growth[k] ?? 0) + v - p.skills[k]);
    p.skills[k] = Math.round(v * 1e4) / 1e4;
  }
  // growing up
  if (p.age < 25) p.mind.composure = r3(c01(p.mind.composure + 0.0006 * share * wk));
  if (p.age > 27) p.mind.temper = r3(c01(p.mind.temper - 0.0004 * wk));
  // form fades from the legs of habit
  p.habits = p.habits.map((h) => r3(h * (1 - 0.004 * wk)));
  if (p.coach) {
    const i = p.coach.habit, h = p.habits[i]!;
    // some listen, some nod
    const listens = 0.35 + 0.55 * p.mind.discipline + 0.3 * p.content - 0.3 * p.mind.ego;
    p.habits[i] = r3(clamp(h + p.coach.dir * 0.034 * wk * clamp(listens, 0.1, 1.1) * (0.7 + 0.6 * c.coaching) * (1 - Math.abs(h) * (Math.sign(h) === p.coach.dir ? 0.9 : 0)), -0.95, 0.95));
  }
}

/** The dressing room: old heads rub off on young ones who play alongside them. */
function rubOff(w: World, c: Club, days: number): void {
  const sq = squadOf(w, c);
  for (const p of sq) {
    if (p.age > 22) continue;
    let m: Player | null = null, b = 0.24;
    for (const q of sq) if (q.age >= 28 && (p.bonds[q.id] ?? 0) > b) { b = p.bonds[q.id]!; m = q; }
    if (!m) continue;
    for (const k of ['workRate', 'discipline', 'composure', 'nerve', 'ego', 'temper'] as MindKey[]) p.mind[k] = r3(p.mind[k] + (m.mind[k] - p.mind[k]) * 0.006 * b * 2 * (days / 7));
  }
}

function mend(w: World, c: Club, p: Player, days: number, drill: Drill): void {
  const back = days * (0.03 + 0.038 * p.skills.stamina) * (p.age > 30 ? 0.86 : 1) * (1 - DRILLS[drill].tire) * (p.focus === 'rest' ? 1.35 : 1);
  p.energy = r3(Math.min(1, p.energy + back));
  if (p.injury > 0) {
    p.injury = Math.max(0, r2(p.injury - days / 7));
    if (p.injury < 0.05) { p.injury = 0; p.energy = Math.min(p.energy, 0.88); if (c.id === w.me) news(w, 'injury', `${p.last} is fit again`, `He has recovered from ${p.injuryNote}, but is short of match sharpness.`, { player: p.id }); p.injuryNote = ''; }
  } else if (chance(w.rng, 0.0035 * DRILLS[drill].injure * (days / 7) * (p.focus === 'rest' ? 0.4 : 1))) {
    p.injury = int(w.rng, 1, 3); p.injuryNote = 'a training ground strain';
    if (c.id === w.me) news(w, 'injury', `${p.last} hurt in training`, `Out for ${p.injury} ${p.injury === 1 ? 'week' : 'weeks'}.`, { player: p.id });
  }
}

/** Is he playing as much as he thinks he should? */
function brood(w: World, c: Club, p: Player, played: boolean, mins: number): void {
  const rank = squadOf(w, c).filter((q) => rate(q) > rate(p) + 0.004).length;
  const wants = clamp((rank < 11 ? 0.8 : rank < 16 ? 0.5 : 0.2) + 0.25 * (p.mind.ego - 0.5) - (p.age < 21 ? 0.25 : 0) - (p.injury > 0 ? 0.8 : 0), 0, 1);
  if (!played) return;
  const got = mins / 90;
  const last = [...c.form].slice(-1)[0];
  p.content = r3(clamp(p.content + (got >= wants ? 0.02 : -0.036 * (wants - got) * (0.7 + 0.8 * p.mind.ego)) + (last === 'W' ? 0.008 : last === 'L' ? -0.007 : 0) + (0.55 - p.content) * 0.01, 0, 1));
  if (c.id !== w.me) { if (p.content < 0.15) p.listed = true; return; }
  if (!p.unhappy && p.content < 0.2) { p.unhappy = true; news(w, 'player', `${p.last} wants to talk`, `${rank < 13 ? 'He believes he should be playing.' : 'He sees no future here.'} If nothing changes he will ask to leave.`, { player: p.id }); }
  else if (p.unhappy && p.content > 0.4) { p.unhappy = false; news(w, 'player', `${p.last} is happy again`, 'He has put it behind him.', { player: p.id }); }
}

/** Land today's results and let the days pass until the next matchday. */
export function closeMatchday(w: World, results: Array<{ id: number; report: Report }>): void {
  const played: Fixture[] = [];
  const mins = new Map<string, number>();
  const busy = new Set<string>();
  const common = commonLesson(w.players, results.map((r) => r.report));
  for (const { id, report } of results) {
    const f = w.fixtures.find((x) => x.id === id);
    if (!f || f.score) continue;
    // a man who was banned has now served one
    for (const cid of [f.home, f.away]) { busy.add(cid); for (const p of squadOf(w, clubOf(w, cid))) if (p.ban > 0) p.ban--; }
    applyReport(w, f, report, common);
    for (const l of report.lines) mins.set(l.id, l.mins);
    played.push(f);
    if (f.home === w.me || f.away === w.me) { w.reports.push({ fixture: f.id, season: w.season, report }); if (w.reports.length > 3) w.reports.shift(); }
    meetAgain(w, f, report);
  }
  paperRound(w, played);
  const day = w.calendar[w.md]!;
  if (day.kind === 'cup') cupNext(w, played, day.round);
  const next = w.calendar[w.md + 1];
  const days = next ? next.day - day.day : 7;
  for (const c of w.clubs) {
    const drill = c.id === w.me ? w.drill : days < 5 ? 'rest' : 'balanced';
    for (const p of squadOf(w, c)) {
      brood(w, c, p, busy.has(c.id), mins.get(p.id) ?? 0);
      develop(w, c, p, days, drill);
      mend(w, c, p, days, drill);
      if (w.md % 4 === 0) price(p);
    }
    rubOff(w, c, days);
    if (c.id === w.me && drill === 'possession') for (const p of squadOf(w, c)) for (const id in p.bonds) p.bonds[id] = r3(Math.min(0.95, p.bonds[id]! + 0.003));
    const wages = Math.round((wageBill(w, c) * days) / 7), tv = Math.round(((c.div === 0 ? 330 : 250) + 230 * c.rep) * days / 7);
    c.cash += tv - wages; c.books.wages += wages; c.books.tv += tv;
  }
  scouting(w, days);
  marketWeek(w);
  dugouts(w);
  w.md++;
  boardMood(w);
  const nd = w.calendar[w.md];
  if (nd && nd.kind === 'cup') { const ties = drawCup(w, nd.round); const t = ties.find((f) => f.home === w.me || f.away === w.me); if (t) { const o = clubOf(w, t.home === w.me ? t.away : t.home); news(w, 'cup', `${CUP_NAME} ${CUP_ROUNDS[nd.round]}: ${o.name} ${nd.round === 4 ? 'at the national stadium' : t.home === w.me ? 'at home' : 'away'}`, `They are in the ${o.div === 0 ? 'First' : 'Second'} Division.`, { club: o.id }); } }
  // sacked on the last day still means sacked: the summer waits until there is a new job
  if (!nd && w.state !== 'sacked') w.state = 'seasonEnd';
}

/** Old scores: tell the manager when a duel is becoming a story. */
function meetAgain(w: World, f: Fixture, rep: Report): void {
  if (f.home !== w.me && f.away !== w.me) return;
  const side = f.home === w.me ? 0 : 1;
  let told = false;
  for (const l of rep.lines) {
    const p = w.players[l.id];
    if (!p) continue;
    if (l.side === side) { p.known = Math.min(1, p.known + 0.018 * (l.mins / 90)); continue; }
    p.known = Math.min(0.8, p.known + 0.03 * (l.mins / 90));
    if (told) continue;
    for (const [id, r] of Object.entries(l.foes)) {
      if (r > -0.72) continue;
      const mine = w.players[id];
      if (!mine || !chance(w.rng, 0.3)) continue;
      news(w, 'coach', `${p.last} had the better of ${mine.last}`, `${mine.last} never worked him out, and he will remember it next time they meet.`, { player: mine.id, from: coachOf(w).id });
      told = true;
      break;
    }
  }
}

function cupNext(w: World, played: Fixture[], round: number): void {
  const through = played.filter((f) => f.comp === 'cup').map((f) => winnerOf(f)!).filter(Boolean);
  const wasIn = w.cupIn.includes(w.me);
  w.cupIn = through;
  const prize = [180, 350, 700, 1500, 4000][round]!;
  for (const id of through) { const c = clubOf(w, id); c.cash += prize; c.books.prize += prize; }
  if (round === 4 && through[0]) {
    const c = clubOf(w, through[0]);
    c.honours.push(`${CUP_NAME} ${2025 + w.season}/${(26 + w.season) % 100}`);
    c.rep = clamp(c.rep + 0.02, 0, 1);
    if (c.id === w.me) { w.career.honours.push(`${CUP_NAME}, season ${w.season}`); w.board.confidence = clamp(w.board.confidence + 25, 0, 100); }
    news(w, 'cup', `${c.name} win the ${CUP_NAME}`, c.id === w.me ? 'Your name is on the trophy.' : `${c.boss.name} lifts it.`, { club: c.id });
  } else if (wasIn && !through.includes(w.me)) news(w, 'cup', `Out of the ${CUP_NAME}`, `Your run ends in the ${CUP_ROUNDS[round]!.toLowerCase()}.`);
}

function scouting(w: World, days: number): void {
  const me = clubOf(w, w.me);
  const done: string[] = [];
  for (const j of w.scouts) {
    const p = w.players[j.player];
    if (!p) { done.push(j.player); continue; }
    p.known = Math.min(0.92, r3(p.known + (0.1 + 0.12 * me.scouting) * (days / 7)));
    j.weeks++;
    if (p.known >= 0.85) { done.push(j.player); news(w, 'coach', `Scout report ready: ${p.first} ${p.last}`, `We know what we need to know about the ${clubOfPlayer(w, p.id)?.name ?? 'free agent'} man.`, { player: p.id }); }
  }
  w.scouts = w.scouts.filter((j) => !done.includes(j.player));
  // living with a man teaches you about him
  for (const p of squadOf(w, me)) p.known = Math.min(1, r3(p.known + 0.012 * (days / 7)));
}
export const SCOUTS = 3;

/** Other clubs lose patience too. */
function dugouts(w: World): void {
  if (w.md < 7) return;
  for (const div of [0, 1] as const) {
    const t = table(w, div);
    t.forEach((row, i) => {
      const c = clubOf(w, row.id);
      if (c.id === w.me) return;
      const rank = [...w.clubs].filter((x) => x.div === div).sort((a, b) => b.rep - a.rep).indexOf(c);
      const short = i - rank;
      if (short < 5 || c.boss.mood > -0.05 || !chance(w.rng, 0.012 * short)) return;
      const old = c.boss.name;
      c.boss = makeBoss(w.rng, w.season);
      const nf = Object.keys(c.boss.belief)[0]!;
      c.tactic = schoolTactic(w.rng, c.boss, nf);
      news(w, 'world', `${c.name} sack ${old}`, `${c.boss.name} takes over. Expect a side that ${schoolSay(c)}.`, { club: c.id });
    });
  }
}
const schoolSay = (c: Club): string => SCHOOLS[c.boss.school]!.say;

function boardMood(w: World): void {
  const b = w.board, me = clubOf(w, w.me);
  if (w.md < 6) return;
  const pos = place(w, w.me);
  b.confidence = clamp(b.confidence + clamp((b.target - pos) * 0.22, -1.4, 0.9) + (me.cash < -3000 ? -1.2 : 0), 0, 100);
  if (b.confidence < 22 && !b.warned) { b.warned = true; news(w, 'board', 'The board is losing patience', `You were asked to ${b.text.toLowerCase()} and sit ${ordinal(pos)}. Results have to improve.`); }
  else if (b.confidence > 45) b.warned = false;
  if (b.confidence <= 4) sack(w);
}
export function sack(w: World): void {
  const me = clubOf(w, w.me);
  news(w, 'board', `${me.name} have sacked you`, 'The board thanks you for your efforts. Other clubs may still be interested.');
  w.state = 'sacked';
  w.jobs = [...w.clubs].filter((c) => c.id !== w.me).sort((a, b) => Math.abs(a.rep - (me.rep - 0.15)) - Math.abs(b.rep - (me.rep - 0.15))).slice(0, 8).sort((a, b) => a.boss.mood - b.boss.mood).slice(0, 3).map((c) => c.id);
}
export const ordinal = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
