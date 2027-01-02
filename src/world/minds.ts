/** What happens to my players, and what they make of it. Only mine: nobody sees inside anybody else's. */
import { clamp } from '../engine/pitch.ts';
import { allOfThem } from './aides.ts';
import { atHome } from '../engine/roles.ts';
import { clubOf, squadOf } from './brains.ts';
import { allInAll, feelings, lean, learned, MEANS, takes, traitsOf, type Happening, type Inner, type Memory, type Trait } from './character.ts';
import { news } from './news.ts';
import { opinion, type Player } from './player.ts';
import { GONE } from './places.ts';
import type { Report } from './report.ts';
import { cupRound } from './season.ts';
import { assistantOf } from './staff.ts';
import type { Fixture, World } from './types.ts';
import { meant } from './voice.ts';

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const MOST = 12;
/** The same thing twice within this many matchdays is one memory, brought up to date. */
const SAME = 8;
/** What one thing can do to his mood, and to his confidence. */
const JOLT = 0.08, KNOCK = 0.1;

export function innerOf(p: Player): Inner {
  // the one thing about him that anybody notices first
  return (p.inner ??= { mem: [], was: '', shown: { [traitsOf(p)[0]!.t]: 0.6 } });
}
const shows = (p: Player, t: Trait, by: number): void => { const s = innerOf(p).shown, v = s[t] ?? 0; if (v < 1) s[t] = r3(Math.min(1, v + by)); };
const feel = (p: Player, by: number): void => { p.content = r3(clamp(p.content + JOLT * by, 0, 1)); p.morale = r3(clamp(p.morale + KNOCK * by, -1, 1)); };

/** Something happens to one of mine. Gives back how he took it. */
export function remember(w: World, p: Player, k: Happening, o: { x?: string; n?: number; much?: number } = {}): Memory {
  const I = innerOf(p), v = takes(p, k, o.much), m: Memory = { k, s: w.season, md: w.md, v, ...(o.x ? { x: o.x } : {}), ...(o.n ? { n: o.n } : {}) };
  const old = I.mem.find((q) => q.k === k && q.s === w.season && w.md - q.md <= SAME && (k !== 'friend' && k !== 'rival' || q.x === o.x));
  if (old) I.mem.splice(I.mem.indexOf(old), 1);
  // what he shrugs off is gone by the morning
  if (Math.abs(v) >= 0.05) I.mem.push(m);
  // the smallest goes when there are too many
  if (I.mem.length > MOST) I.mem.splice(I.mem.reduce((a, q, i) => (Math.abs(q.v) < Math.abs(I.mem[a]!.v) ? i : a), 0), 1);
  feel(p, v - (old ? 0.5 * old.v : 0));
  // how he takes it is how we find out what he is like
  for (const t in MEANS[k].by) { const d = Math.abs(MEANS[k].by[t as Trait]! * lean(p, t as Trait)); if (d > 0.09) shows(p, t as Trait, 2.5 * d); }
  return m;
}
/** It is put right: half of what it did is undone, and he lets go of it. */
export function letGo(p: Player, ...ks: Happening[]): void {
  const I = p.inner;
  if (!I) return;
  for (const m of I.mem) if (ks.includes(m.k) && m.v < 0) feel(p, -0.5 * m.v);
  I.mem = I.mem.filter((m) => !ks.includes(m.k) || m.v >= 0);
}
const everybody = (w: World, k: Happening, o: { x?: string; much?: number } = {}): void => { for (const p of squadOf(w, clubOf(w, w.me))) remember(w, p, k, o); };
export const weWon = (w: World, what: string): void => { if (w.me) { everybody(w, 'trophy', { x: what }); allOfThem(w, 'trophy', what); } };
export const weMoved = (w: World, up: boolean): void => { everybody(w, up ? 'up' : 'down'); allOfThem(w, up ? 'up' : 'down'); };

// ── What I do ───────────────────────────────────────────────────────────────

export function putUpForSale(w: World, p: Player, on: boolean): void { p.listed = on; if (on) remember(w, p, 'listed'); else letGo(p, 'listed'); }
export function newDeal(w: World, p: Player): void { letGo(p, 'waiting', 'listed'); remember(w, p, 'deal'); }
/** A man leaves my club. Those who were close to him mind. Call it before the bonds are cut. */
export function saysGoodbye(w: World, p: Player): void { for (const q of squadOf(w, clubOf(w, w.me))) { const b = q.bonds[p.id] ?? 0; if (q !== p && b > 0.3) remember(w, q, 'friend', { x: p.last, much: Math.min(1.3, 0.5 + b) }); } }
/** A man arrives who wants the same shirt. */
export function makesRoom(w: World, p: Player): void {
  for (const q of squadOf(w, clubOf(w, w.me))) if (q !== p && q.pos[0] === p.pos[0] && opinion(p) > opinion(q) - 0.02 && (q.inner?.was.slice(-8).match(/[SP]/g)?.length ?? 0) >= 4) remember(w, q, 'rival', { x: p.last });
}

// ── What a matchday does ────────────────────────────────────────────────────

/** A man this tired knows why he was left out. */
const RESTED = 0.78;
/** His part: S started, P started out of place, B came on, U not used, R rested, - not available. */
const last = (was: string, n: number): string => was.replace(/-/g, '').slice(-n);
const trailing = (was: string, yes: string, skip: string): number => { let n = 0; for (const c of [...was].reverse()) { if (yes.includes(c)) n++; else if (!skip.includes(c)) break; } return n; };

/** My match is over and its figures are in, but nobody has rested yet. `out` are those who could not have played. */
export function afterMatch(w: World, f: Fixture, rep: Report, out: ReadonlySet<string>): void {
  const c = clubOf(w, w.me), side = f.home === w.me ? 0 : 1, them = clubOf(w, side ? f.home : f.away).name, squad = squadOf(w, c), fresh: Array<{ p: Player; m: Memory }> = [];
  const big = f.comp === 'cup' && f.round >= 2, tie = big ? `the ${cupRound(f.round).toLowerCase()}` : them;
  const note = (p: Player, k: Happening, o: Parameters<typeof remember>[3] = {}): void => { fresh.push({ p, m: remember(w, p, k, o) }); };
  const run = (x: string, n: number): boolean => c.form.slice(-n) === x.repeat(n) && c.form.slice(-n - 1) !== x.repeat(n + 1);
  const leaders = squad.filter((p) => lean(p, 'lead') > 0.5 && p.content > 0.45), lost = run('L', 4), won = run('W', 5);
  for (const p of squad) {
    const I = innerOf(p), l = rep.lines.find((x) => x.id === p.id), before = I.was, strange = !!l && atHome(p, l.pos) < GONE;
    const now = l ? (l.started ? (strange ? 'P' : 'S') : 'B') : out.has(p.id) ? '-' : p.energy < RESTED ? 'R' : 'U';
    I.was = (before + now).slice(-14);
    if ((now === 'U' || now === 'B') && /^[SP]{4}$/.test(last(before, 4)) && (now === 'U' || big)) note(p, 'left', { x: tie, much: big ? 1.5 : 1 });
    const idle = trailing(I.was, 'U', '-R'), moved = trailing(I.was, 'P', '-BUR');
    // the youngest do not expect to play yet
    if (now === 'U' && idle % 5 === 0 && p.age > 20) note(p, 'frozen', { n: idle });
    if (now === 'P' && (moved === 3 || moved === 6 || moved === 10)) note(p, 'place', { x: l!.pos, n: moved, much: (moved === 3 ? 0.8 : moved === 6 ? 1.1 : 1.3) * (p.learning === l!.pos ? 0.5 : 1) });
    if (l?.started) {
      if (trailing(before, '-', '') >= 5) note(p, 'fit', { n: trailing(before, '-', '') });
      else if (/^[UB]{4}$/.test(last(before, 4))) { letGo(p, 'left', 'frozen'); note(p, 'back'); }
      if (l.off && l.mins < 50 && l.hurt < 0.1 && !l.red) note(p, 'early', { x: them });
    }
    if (l) {
      const at = p.lines.filter((x) => x.club === c.id), goals = at.reduce((a, x) => a + x.goals, 0), apps = at.reduce((a, x) => a + x.apps, 0);
      if (apps === 1 && p.age <= 20) note(p, 'debut', { x: them });
      if (l.st.goals >= 3) note(p, 'hat', { x: them }); else if (l.st.goals && goals === l.st.goals) note(p, 'first', { x: them });
      if (rep.motm === p.id) note(p, 'star', { x: them });
      if (l.red) note(p, 'red', { x: them });
    }
    // a good leader keeps heads up
    if (lost) note(p, 'losing', { n: 4, much: Math.max(0.5, 1 - 0.15 * leaders.filter((q) => q !== p).length) });
    if (won) note(p, 'winning', { n: 5 });
    if (w.md === Math.ceil(w.calendar.length / 2) && p.contract <= 1 && p.age < 33 && (I.was.match(/[SP]/g)?.length ?? 0) >= 7) note(p, 'waiting');
    // and some things come out just from being around him
    for (const x of traitsOf(p)) shows(p, x.t, 0.04);
  }
  if (lost) for (const p of leaders) shows(p, 'lead', 0.5);
  tellMe(w, fresh);
}
/** The assistant mentions the one who took something worst, but not every week. */
const WORST = -0.42, EVERY = 3;
export const NOT_HAPPY = ' is not happy';
function tellMe(w: World, fresh: Array<{ p: Player; m: Memory }>): void {
  const worst = fresh.filter((x) => x.m.v <= WORST && x.m.k !== 'losing').sort((a, b) => a.m.v - b.m.v)[0];
  if (!worst || w.inbox.some((m) => m.title.endsWith(NOT_HAPPY) && m.season === w.season && w.md - m.md < EVERY)) return;
  const { p, m } = worst, traits = learned(p).map((x) => x.word);
  news(w, 'player', `${p.last}${NOT_HAPPY}`, `${p.last} has taken it badly. ${meant(m)}${traits.length ? ` You know what ${p.last} is like: ${traits.slice(0, 2).join(' and ')}.` : ''}`, { player: p.id, from: assistantOf(w).id });
}

/** Where his mood settles if nothing else happens. */
export const settlesAt = (w: World, p: Player): number => 0.55 + 0.22 * allInAll(feelings(p, w));
