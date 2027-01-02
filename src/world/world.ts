/** Making a world, and turning one season into the next. */
import { chance, gauss, int, makeRng, pick, rand } from '../engine/rng.ts';
import type { MatchSetup, Pos } from '../engine/types.ts';
import { clamp } from '../engine/pitch.ts';
import { dealFaces } from './faces.ts';
import { blankTrace, makePlayer, price, rate, resetSerial, serialNow, wageFor, type Player } from './player.ts';
import { makeBoss, makeClubs, levelFor, schoolTactic, shirt } from './clubs.ts';
import { chooseFormation, clubOf, pickBench, pickEleven, selectSide, sheet, squadOf, bestRole } from './brains.ts';
import { FINAL, makeCalendar, makeLeague, roundsFor, seasonName, sizeOf, SMALL, table, winnerOf, type Size } from './season.ts';
import { makeTactic } from '../engine/roles.ts';
import { makeName, settleName } from './names.ts';
import { trainNow } from './growing.ts';
import { christen, joinUp, makeLad } from './academy.ts';
import { news, trim } from './news.ts';
import { boardroom, lookBack } from './boardroom.ts';
import { fade, noteDown } from './seen.ts';
import { keepFriendlies, turnPage } from './numbers.ts';
import { asJudged, firstWord, wordOfSeason } from './repute.ts';
import { goal, shake, type Deal } from './welcome.ts';
import { assistantOf, hireStaff, staffId, trustOf, youthCoachOf } from './staff.ts';
import { backroomSummer, leaveBehind, openBackroom } from './backroom.ts';
import { commonLesson, takeHome } from './learning.ts';
import { PRICES, openMarket, story, summerWindow, transfer } from './market.ts';
import { blankBooks, leaguePrize, noteBalance } from './money.ts';
import { goneAway } from './outsiders.ts';
import { saysGoodbye, weMoved, weWon } from './minds.ts';
import { ordinal, seasonTotal } from './week.ts';
import type { Report } from './report.ts';
import { leagues, type Club, type SeasonSummary, type World } from './types.ts';

export function createWorld(seed: string, manager: string, size: Size = SMALL): World {
  const r = makeRng(seed);
  resetSerial(0);
  const { clubs, players } = makeClubs(r, size);
  for (let i = 0; i < among(clubs, 26); i++) {
    const p = makePlayer(r, { level: levelFor(0.05 + 0.4 * rand(r)) - 0.02, pos: pick(r, ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as Pos[]), age: int(r, 19, 34) });
    p.contract = 0; players.push(p);
  }
  const taken = new Set(clubs.map((c) => c.boss.name)); for (const p of players) settleName(r, p, taken);
  const refs = Array.from({ length: among(clubs, 14) }, () => { const n = makeName(r, 2); return { name: `${n.first} ${n.last}`, strict: round(clamp(0.5 + gauss(r) * 0.2, 0.08, 0.95)), cards: round(clamp(0.5 + gauss(r) * 0.2, 0.08, 0.95)), generous: round(clamp(0.5 + gauss(r) * 0.24, 0.05, 0.98)) }; });
  const w: World = {
    v: 2, seed, rng: r, ids: 1, serial: 0, season: 1, md: 0, calendar: makeCalendar(size), me: '', manager, clubs,
    players: Object.fromEntries(players.map((p) => [p.id, p])), fixtures: [], cupIn: clubs.map((c) => c.id), refs,
    board: { text: '', target: 8, confidence: 55, warned: false }, offers: [], scouts: [], shortlist: [], inbox: [], past: [], reports: [], state: 'playing', jobs: [], summary: null,
    career: { p: 0, w: 0, d: 0, l: 0, honours: [] }, settings: { autoSubs: false }, prices: PRICES,
  };
  firstWord(w, true);
  for (const c of clubs) { const f = chooseFormation(r, w, c); c.tactic = schoolTactic(r, c.boss, f); selectSide(w, c); }
  fixtures(w);
  w.serial = serialNow();
  dealFaces(w);
  return w;
}
/** So many in a world of thirty-two clubs, and more in a bigger one. */
const among = (clubs: Club[], n: number): number => Math.round((n * clubs.length) / 32);
const round = (v: number): number => Math.round(v * 100) / 100;

/** Everybody's league matches for the season to come. */
export function fixtures(w: World): void {
  w.fixtures = [];
  for (const div of [0, 1] as const) {
    const fs = makeLeague(w.rng, w.clubs.filter((c) => c.div === div), `l${div}`, w.calendar, w.ids);
    w.ids += fs.length;
    w.fixtures.push(...fs);
  }
}

/** Three friendlies each before anybody is judged: habits, bonds and a first impression. */
export function friendlies(w: World): MatchSetup[] {
  const out: MatchSetup[] = [];
  for (let k = 0; k < 3; k++) {
    const t = w.clubs.map((c) => ({ c, x: rand(w.rng) })).sort((a, b) => a.x - b.x).map((x) => x.c);
    for (let i = 0; i < t.length; i += 2) {
      const [a, b] = [t[i]!, t[i + 1]!];
      out.push({ seed: `${w.seed}-f${k}-${i}`, home: sheet(w, a, a.tactic, true), away: sheet(w, b, b.tactic, true), referee: w.refs[i % w.refs.length]!, crowd: 0.2 });
    }
  }
  return out;
}
export function landFriendlies(w: World, reps: Report[]): void {
  const common = commonLesson(w.players, reps);
  keepFriendlies(w, reps);
  for (const rep of reps) for (const l of rep.lines) {
    const p = w.players[l.id];
    if (!p) continue;
    noteDown(p, l);
    p.habits = takeHome(p, l, common, 0.8);
    for (const k of Object.keys(l.trace) as Array<keyof typeof l.trace>) p.trace[k] = Math.round(p.trace[k] + l.trace[k]);
    for (const [id, b] of Object.entries(l.bonds)) if (b > 0.2) p.bonds[id] = Math.round(b * 1000) / 1000;
  }
}

/** The day you walk in. */
export function takeCharge(w: World, clubId: string, rename?: { name: string; short: string; colours: [string, string] }, deal?: Deal): void {
  const c = clubOf(w, clubId);
  if (rename) { c.name = rename.name; c.short = rename.short; c.colours = rename.colours; }
  if (w.me && w.me !== clubId) leaveBehind(w);
  w.me = clubId;
  w.state = w.md >= w.calendar.length ? 'seasonEnd' : 'playing'; w.jobs = [];
  const f = chooseFormation(w.rng, w, c);
  c.tactic = makeTactic(f);
  for (const p of squadOf(w, c)) p.known = Math.max(p.known, 0.45);
  // he may have met his staff already. They pick the first side, and can only judge what they see
  if (w.staff?.[0]?.id !== staffId(w.season, c.id, 0)) hireStaff(w, c);
  w.hands = w.hands?.filter((s) => s.club !== c.id); openBackroom(w);
  const seen = squadOf(w, c).map((p) => asJudged(w, p, trustOf(assistantOf(w))));
  c.xi = pickEleven(seen, c.tactic.slots);
  c.bench = pickBench(seen, c.xi);
  c.tactic.slots.forEach((s, i) => { s.role = bestRole(seen.find((p) => p.id === c.xi[i])!, s.pos); });
  w.offers = []; w.scouts = []; w.briefs = []; w.dossiers = []; w.spotted = {}; w.reports = [];
  if (deal) shake(w, c, deal); else w.board = target(w, c);
  noteBalance(w, true);
  if (!Object.values(w.players).some((p) => p.until !== undefined)) openMarket(w);
  news(w, 'board', `Welcome to ${c.name}`, `The board want you to ${w.board.text.toLowerCase()}. You have ${c.cash >= 1000 ? `£${(c.cash / 1000).toFixed(1)}m` : `£${c.cash}k`} to spend and the window is ${w.md < 7 ? 'open' : 'closed'}.`, { club: c.id });
}

/** What a club's board would ask of anyone. */
export const target = (w: World, c: Club): World['board'] => goal(w, c);

// ── The end of a season ─────────────────────────────────────────────────────

export function summarise(w: World): SeasonSummary {
  const t0 = table(w, 0), t1 = table(w, 1);
  const cup = w.fixtures.find((f) => f.comp === 'cup' && f.round === FINAL);
  const all = Object.values(w.players).map((p) => ({ p, s: seasonTotal(p, w.season) })).filter((x) => x.s.apps > 0);
  const top = all.filter((x) => clubOf(w, x.s.club)?.div === 0).sort((a, b) => b.s.goals - a.s.goals || a.s.mins - b.s.mins)[0];
  const best = all.filter((x) => x.s.apps >= 0.6 * roundsFor(t0.length) && clubOf(w, x.s.club)?.div === 0).sort((a, b) => b.s.rating - a.s.rating)[0];
  const me = w.clubs.find((c) => c.id === w.me), mt = me?.div === 0 ? t0 : t1, pos = mt.findIndex((r) => r.id === me?.id) + 1;
  return {
    season: w.season, champion: t0[0]!.id, second: t1[0]!.id, cup: cup ? winnerOf(cup) ?? '' : '', up: t1.slice(0, 3).map((r) => r.id), down: t0.slice(-3).map((r) => r.id),
    scorer: top ? [`${top.p.first} ${top.p.last}`, top.s.club, top.s.goals] : ['', '', 0], player: best ? [`${best.p.first} ${best.p.last}`, best.s.club, best.s.rating] : ['', '', 0],
    // nobody's season, when it is the one before he came
    mine: me ? { club: me.id, div: me.div, pos, pts: mt[pos - 1]!.pts } : { club: '', div: 1, pos: 0, pts: 0 },
  };
}
/** Clubs that would have you after the season you have just had. */
export function offersForMe(w: World): string[] {
  const s = summarise(w), me = clubOf(w, w.me);
  const over = w.board.target - s.mine.pos + (s.mine.pos === 1 ? 3 : 0) + (s.cup === w.me ? 3 : 0);
  if (over < 3) return [];
  return w.clubs.filter((c) => c.id !== w.me && c.rep > me.rep + 0.04 && c.rep < me.rep + 0.1 + 0.05 * over && c.boss.mood < 0.05).sort((a, b) => b.rep - a.rep).slice(0, 2).map((c) => c.id);
}

export function nextSeason(w: World): void {
  trainNow(w);
  for (const p of Object.values(w.players)) if (p.until !== undefined) goneAway(w, p);
  const R = w.rng, s = summarise(w), gates = lookBack(w);
  resetSerial(w.serial);
  w.past.push(s);
  // money and memory
  for (const div of [0, 1] as const) {
    const t = table(w, div), last = t.length - 1;
    t.forEach((row, i) => {
      const c = clubOf(w, row.id);
      c.history.push({ season: w.season, div, pos: i + 1, pts: row.pts });
      const prize = leaguePrize(div, i + 1, t.length);
      c.cash += prize; c.books.league += prize;
      if (i === 0) { c.honours.push(`${leagues(w)[div]} ${seasonName(w.season)}`); if (c.id === w.me) { w.career.honours.push(`${leagues(w)[div]}, season ${w.season}`); weWon(w, leagues(w)[div]); } }
      const deserved = div === 0 ? 1 - 0.52 * (i / last) : 0.56 - 0.44 * (i / last);
      c.rep = Math.round(clamp(c.rep + (deserved - c.rep) * 0.16, 0.05, 1) * 1000) / 1000;
    });
  }
  for (const id of s.up) { const c = clubOf(w, id); c.div = 0; c.rep = clamp(c.rep + 0.04, 0, 1); }
  for (const id of s.down) { const c = clubOf(w, id); c.div = 1; c.rep = clamp(c.rep - 0.04, 0, 1); if (c.id !== w.me && chance(R, 0.55)) c.boss = makeBoss(R, w.season + 1); }
  if (s.up.includes(w.me)) weMoved(w, true); else if (s.down.includes(w.me)) weMoved(w, false);
  w.season++;
  w.md = 0;
  turnPage(w);
  w.inbox = w.inbox.filter((m) => m.season >= w.season - 1 && !m.at); trim(w, 30, 10);

  // people
  wordOfSeason(w, w.season - 1);
  const retired: string[] = [];
  for (const p of Object.values(w.players)) {
    const c = w.clubs.find((x) => x.squad.includes(p.id));
    p.age++; p.growth = {}; p.yellows = 0; p.ban = 0; p.energy = 1; p.injury = Math.max(0, p.injury - 8); p.form = []; p.heat = undefined;
    for (const k of Object.keys(p.trace) as Array<keyof typeof p.trace>) p.trace[k] = Math.round(p.trace[k] * 0.45);
    fade(p);
    p.content = clamp(p.content + 0.1, 0, 0.8); p.unhappy = p.content < 0.25;
    p.contract--;
    if (p.age >= 33 && chance(R, (p.age - 32) * 0.17 + (c ? 0 : 0.35))) {
      retired.push(p.id);
      if (c?.id === w.me) news(w, 'player', `${p.first} ${p.last} retires`, `He hangs up his boots at ${p.age}.`, { club: c.id, desk: 'left' });
      if (c) drop(c, p.id);
      delete w.players[p.id];
      continue;
    }
    if (!c) { if (p.age > 22 && chance(R, 0.4)) { delete w.players[p.id]; } continue; }
    if (p.contract <= 0) {
      if (c.id === w.me) { saysGoodbye(w, p); drop(c, p.id); p.contract = 0; news(w, 'player', `${p.first} ${p.last} leaves on a free`, 'His contract ran out.', { player: p.id, desk: 'left' }); }
      else if (chance(R, rate(p) > levelFor(c.rep) - 0.05 ? 0.92 : 0.5)) { p.contract = int(R, 2, 4); p.wage = Math.max(p.wage, wageFor(p)); } else { drop(c, p.id); p.contract = 0; }
    }
    price(p);
  }
  for (const p of Object.values(w.players)) for (const id of retired) delete p.bonds[id];
  // the next generation
  for (const c of w.clubs) youth(w, c);
  for (const c of w.clubs) if (c.id !== w.me) restock(w, c);
  for (const c of w.clubs) {
    c.form = ''; c.lastBooks = c.books; c.books = blankBooks(); c.boss.mood *= 0.3;
    if (c.id === w.me) continue;
    // reputations change what a club can keep and attract
    const f = chooseFormation(R, w, c);
    if (f !== c.tactic.name) c.tactic = schoolTactic(R, c.boss, f);
    c.coaching = round(clamp(c.coaching + (c.rep - 0.45) * 0.03, 0.1, 1)); c.youth = round(clamp(c.youth + (c.rep - 0.45) * 0.03, 0.1, 1));
    selectSide(w, c);
  }
  while (Object.values(w.players).filter((p) => !w.clubs.some((c) => c.squad.includes(p.id))).length < among(w.clubs, 18)) {
    const p = makePlayer(R, { level: levelFor(0.05 + 0.4 * rand(R)) - 0.02, pos: pick(R, ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as Pos[]), age: int(R, 19, 33), season: w.season });
    christen(w.rng, w, p); p.contract = 0; w.players[p.id] = p;
  }
  w.calendar = makeCalendar(sizeOf(w.clubs));
  w.cupIn = w.clubs.map((c) => c.id);
  w.offers = [];
  summerWindow(w);
  if (w.me) { w.serial = serialNow(); openMarket(w); }
  fixtures(w);
  w.state = 'playing'; w.jobs = []; w.summary = s;
  noteBalance(w, true);
  if (!w.me) { w.serial = serialNow(); dealFaces(w); return; }
  backroomSummer(w);
  boardroom(w, gates, s);
  const conf = w.board.confidence;
  w.board = target(w, clubOf(w, w.me)); w.board.confidence = clamp(45 + (conf - 45) * 0.4 + (s.mine.pos <= w.board.target ? 8 : 0), 35, 85);
  news(w, 'board', `Season ${seasonName(w.season)}`, `The board want you to ${w.board.text.toLowerCase()}. ${s.up.includes(w.me) ? 'Promotion has raised everybody\'s sights.' : s.down.includes(w.me) ? 'They expect you to lead the way back.' : `You finished ${ordinal(s.mine.pos)} last time.`}`);
  w.serial = serialNow();
  dealFaces(w);
}
const drop = (c: Club, id: string): void => { c.squad = c.squad.filter((x) => x !== id); c.xi = c.xi.map((x) => (x === id ? '' : x)); c.bench = c.bench.filter((x) => x !== id); };

/** What a squad cannot do without: so many who can play in each part of the side. */
const NEED: Array<[Pos[], number]> = [[['GK'], 2], [['CB'], 4], [['LB'], 2], [['RB'], 2], [['DM', 'CM'], 5], [['AM', 'LM', 'RM', 'LW', 'RW'], 5], [['ST'], 3]];
const short = (w: World, c: Club): Pos[][] => NEED.map(([ps, n]) => ({ ps, gap: n - squadOf(w, c).filter((p) => ps.includes(p.pos[0]!)).length })).filter((x) => x.gap > 0).sort((a, b) => b.gap - a.gap).map((x) => x.ps);
/** Too few to get through a season. */
const THIN = 18;

/** The other clubs bring up two lads each. Mine wait in the academy until I ask for them, unless I am so short that somebody has to step up. */
function youth(w: World, c: Club): void {
  const R = w.rng, mine = c.id === w.me, came: Player[] = [];
  const up = (pos: Pos): void => { const p = makeLad(R, w, c, pos); joinUp(R, w, c, p); came.push(p); };
  if (!mine) { for (let i = 0; i < 2; i++) up(pick(R, ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'AM', 'LW', 'RW', 'ST', 'ST'] as Pos[])); return; }
  while (c.squad.length < THIN) up(pick(R, short(w, c)[0] ?? ['CM']));
  for (const p of came) story(w, p, 'Came through the academy');
  const there = 'There are some new faces in the youth side too. Tell me which position you want to fill and I will show you who we have.';
  if (came.length) news(w, 'youth', `${came.length === 1 ? 'A lad steps' : 'Lads step'} up from the academy`, `We were short of players, so I have brought up ${came.map((p) => `${p.first} ${p.last} (${p.pos[0]}, ${p.age})`).join(', ')}. ${there}`, { from: youthCoachOf(w).id });
  else news(w, 'youth', 'New lads in the academy', there.replace(' too', ''), { from: youthCoachOf(w).id });
}

/** AI clubs keep a workable squad. */
function restock(w: World, c: Club): void {
  const R = w.rng;
  let sq = squadOf(w, c);
  // too many: let the weakest go
  for (const p of sq.filter((q) => q.age > 21).sort((a, b) => rate(a) - rate(b)).slice(0, Math.max(0, sq.length - 27))) { drop(c, p.id); p.contract = 0; }
  sq = squadOf(w, c);
  for (const [ps, n] of NEED) {
    let have = sq.filter((p) => ps.includes(p.pos[0]!)).length;
    while (have < n) {
      const free = Object.values(w.players).filter((p) => ps.includes(p.pos[0]!) && p.contract <= 0 && !w.clubs.some((x) => x.squad.includes(p.id)) && rate(p) > levelFor(c.rep) - 0.06).sort((a, b) => rate(b) - rate(a))[0];
      if (free) transfer(w, free, c, 0, wageFor(free));
      else {
        const p = makePlayer(R, { level: levelFor(c.rep) - 0.02 + gauss(R) * 0.02, pos: pick(R, ps), age: int(R, 19, 28), season: w.season });
        christen(R, w, p, c);
        p.num = shirt(R, p.pos[0]!, new Set(squadOf(w, c).map((q) => q.num)));
        w.players[p.id] = p; c.squad.push(p.id);
      }
      have++;
    }
  }
}
export { blankTrace };
export const ratePlayer = (p: Player): number => rate(p);
