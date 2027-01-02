/**
 * Makes the file the owner uploads: the world on the day a career with real teams begins, and the portraits.
 * node --import tsx lab/real/finish.ts <pack.json> <played> <folder of portraits> <out.teams>
 * The season that was played is only there for its figures. Everybody goes back to where he really is, as good
 * as he really is, and what is known of last season and the years before takes the place of what was played.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { gzipSync } from 'node:zlib';
import { gauss, int, pick } from '../../src/engine/rng.ts';
import { selectSide, squadOf } from '../../src/world/brains.ts';
import { schoolTactic, shirt } from '../../src/world/clubs.ts';
import { christen } from '../../src/world/academy.ts';
import { ABROAD, BELOW } from '../../src/world/elsewhere.ts';
import { dealFaces } from '../../src/world/faces.ts';
import { cell, type Tally } from '../../src/world/numbers.ts';
import { givePasts, groupIn } from '../../src/world/past.ts';
import { makePlayer, price, rate, resetSerial, serialNow, wageFor, type Player } from '../../src/world/player.ts';
import { endYear } from '../../src/world/prologue.ts';
import { makeCalendar, sizeOf } from '../../src/world/season.ts';
import { groupOf, type Group } from '../../src/world/style.ts';
import type { World } from '../../src/world/types.ts';
import { fixtures } from '../../src/world/world.ts';
import { reader, SIGNS, whole } from './fit.ts';
import { GROUPS, type Pack } from './pack.ts';
import type { Played } from './play.ts';
import { settle } from './seat.ts';
import { lastYear, pastOf, tallyFor, type Scale } from './record.ts';

const [file, from, faces, out] = process.argv.slice(2) as [string, string, string, string];
const pack = JSON.parse(readFileSync(file, 'utf8')) as Pack, { w, men, who } = deserialize(readFileSync(from)) as Played, of = new Map(who.map(([id, eid]) => [id, pack.men.find((m) => m.eid === eid)!]));

// how often things are counted in life beside in here
const scale: Scale = {}, read = reader(pack), got: Record<string, number> = {};
for (const g of GROUPS) for (const [c, real, full] of SIGNS) {
  let a = 0, am = 0, b = 0, bm = 0;
  for (const p of men) { const m = of.get(p.id)!; if (groupIn(p) !== g) continue; for (const s of m.seasons) if (s[1] >= 2024 && s[0].startsWith('eng') && (!full || whole(s))) { a += real(read(s)); am += read(s)('minutes'); } for (const l of w.players[p.id]?.lines ?? []) { b += l[c]; bm += l.mins; } }
  scale[g + c] = b && am ? (a / am) / (b / bm) : 1; got[g + c] = scale[g + c]!;
}
console.log('in life for each one in here'); for (const g of GROUPS) console.log(g, SIGNS.map(([c]) => `${c} ${got[g + c]!.toFixed(2)}`).join('  '));

const played = w.numbers!.now.men, H = pack.history;
endYear(w);
resetSerial(w.serial);
const real = new Set(men.map((p) => p.id)), R = w.rng;
for (const id of Object.keys(w.players)) if (!real.has(id) && w.clubs.some((c) => c.squad.includes(id))) delete w.players[id];
for (const m of men) {
  const was = w.players[m.id], k = of.get(m.id)!;
  const p: Player = { ...structuredClone(m), age: m.age + 1, energy: 1, habits: was?.habits ?? m.habits, trace: was?.trace ?? m.trace, seen: was?.seen };
  p.lines = pastOf(p, k, pack, scale);
  delete p.story; delete p.unhappy; if (!p.seen) delete p.seen;
  price(p); p.wage = wageFor(p);
  w.players[p.id] = p;
}
for (const c of w.clubs) {
  const k = pack.clubs.find((x) => x.id === c.id)!, was = H.tables.find((t) => t[0] === c.id);
  Object.assign(c, { div: k.div, rep: k.rep, cash: k.cash, seats: k.seats, form: '', honours: [], history: was ? [{ season: 0, div: was[1], pos: was[2], pts: was[3] }] : [], squad: men.filter((p) => of.get(p.id)!.club === k.key).map((p) => p.id), xi: [], bench: [] });
  delete c.home;
  if (c.boss.name !== k.boss) { c.boss.name = k.boss; c.boss.belief[k.form] = { v: 0.5, n: 4 }; c.tactic = schoolTactic(R, c.boss, k.form); }
  c.boss.mood = 0;
  // two keepers and eighteen men are the least a club can begin with, and the rest is as it is in life
  const short = (): boolean => squadOf(w, c).filter((p) => p.pos[0] === 'GK').length < 2;
  while (short() || c.squad.length < 20) {
    const lad = makePlayer(R, { level: squadOf(w, c).reduce((a, p) => a + rate(p), 0) / c.squad.length - 0.07 + 0.01 * gauss(R), pos: short() ? 'GK' : (['CB', 'CM', 'RW', 'ST'] as const)[int(R, 0, 3)]!, age: int(R, 18, 20), season: 1 });
    christen(R, w, lad, c); lad.num = shirt(R, lad.pos[0]!, new Set(squadOf(w, c).map((q) => q.num))); w.players[lad.id] = lad; c.squad.push(lad.id); console.log('made up', lad.pos[0], 'for', c.name);
  }
}
// men without a club, so that somebody can be signed for nothing
const idle: Player[] = [];
while (Object.keys(w.players).length - w.clubs.reduce((a, c) => a + c.squad.length, 0) < 25) {
  const p = makePlayer(R, { level: 0.55, pos: pick(R, ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'] as const), age: int(R, 20, 33), season: 1 });
  settle(p, 0.56 + 0.025 * gauss(R)); p.ceiling = Math.max(rate(p), Math.min(p.ceiling, rate(p) + 0.04)); p.fame = rate(p); price(p); p.wage = wageFor(p);
  christen(R, w, p); p.contract = 1; w.players[p.id] = p; idle.push(p);
}
givePasts({ ...w, players: Object.fromEntries(idle.map((p) => [p.id, p])) }, Object.fromEntries(w.clubs.map((c) => { const best = squadOf(w, c).map((p) => rate(p)).sort((a, b) => b - a).slice(0, 15); return [c.id, (best.reduce((a, v) => a + v, 0) / best.length - 0.525) / 0.125]; })));
for (const p of idle) p.contract = 0;
// clubs elsewhere: the real ones these players have been at, and real names for those the invented ones have
const others: Record<string, string> = {};
for (const p of men) for (const l of w.players[p.id]!.lines) if (!w.clubs.some((c) => c.id === l.club)) others[l.club] = pack.teams[l.club.slice(1)] ?? 'Another club';
BELOW.forEach((b, i) => { others[b.id] = H.below[i % H.below.length]!; });
for (const [land, cs] of Object.entries(ABROAD)) cs!.forEach((c, i) => { const xs = H.abroad[land]; if (xs) others[c.id] = xs[i % xs.length]!; });
w.called = { leagues: H.leagues, cup: H.cup, others };
const name = (id: string): string => w.clubs.find((c) => c.id === id)!.name;
w.clubs.find((c) => c.id === H.champion)!.honours.push(`${H.leagues[0]} 2025/26`); w.clubs.find((c) => c.id === H.second)!.honours.push(`${H.leagues[1]} 2025/26`); w.clubs.find((c) => c.id === H.cupWinner)!.honours.push(`${H.cup} 2025/26`);
w.past = [{ season: 0, champion: H.champion, second: H.second, cup: H.cupWinner, up: H.up, down: H.down, scorer: H.scorer, player: H.player, mine: { club: '', div: 1, pos: 0, pts: 0 } }];

// the analysis room
const usual = new Map<Group, Tally>();
for (const g of GROUPS) { const ts = Object.values(played).flatMap((t) => (t[g] && cell(t[g]!.n, 'mins') > 900 ? [t[g]!] : [])); if (ts.length) usual.set(g, { n: ts[0]!.n.map((_, i) => ts.reduce((a, t) => a + (t.n[i] ?? 0), 0) / ts.length), q: ts[0]!.q.map((_, i) => ts.reduce((a, t) => a + (t.q[i] ?? 0), 0) / ts.length) }); }
const last = w.numbers!.last!; last.men = {}; last.games = []; last.mine = {};
let full = 0;
for (const p of men) { const g = groupOf(p.pos[0]!), t = tallyFor(played[p.id]?.[g] && cell(played[p.id]![g]!.n, 'mins') > 270 ? played[p.id]![g]! : usual.get(g)!, lastYear(of.get(p.id)!), w.players[p.id]!.lines.filter((l) => l.season === 0), pack); if (t) { last.men[p.id] = { [g]: t }; full++; } }
console.log(full, 'men with figures for last season');

w.calendar = makeCalendar(sizeOf(w.clubs)); w.cupIn = w.clubs.map((c) => c.id); w.md = 0; w.offers = []; w.inbox = []; w.summary = null; w.state = 'playing'; w.me = '';
for (const c of w.clubs) selectSide(w, c);
fixtures(w);
w.serial = serialNow();
for (const p of Object.values(w.players)) delete p.face;
w.faces = []; dealFaces(w);

// ── The file ────────────────────────────────────────────────────────────────
const world = gzipSync(JSON.stringify({ app: 'fergie-time', format: 2, world: w satisfies World }), { level: 9 }), files: Array<[string, Buffer]> = Object.values(w.players).flatMap((p) => (p.mug ? [[`faces/${p.mug.split('/').pop()!}`, readFileSync(`${faces}/${p.mug.split('/').pop()!}`)] as [string, Buffer]] : []));
const MOST = 6 * 1024 * 1024, parts: Buffer[] = [], u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }, put = (fs: Array<[string, Buffer]>): void => { const list = Buffer.from(JSON.stringify(fs.map(([n, d]) => [n, d.length]))), body = Buffer.concat([u32(list.length), list, ...fs.map(([, d]) => d)]); parts.push(u32(body.length), body); };
let some: typeof files = [], size = 0;
for (const f of files) { if (size + f[1].length > MOST) { put(some); some = []; size = 0; } some.push(f); size += f[1].length; }
if (some.length) put(some);
// the world goes last, so that nobody can begin before the portraits are there
put([['world.bin', world]]);
writeFileSync(out, Buffer.concat(parts));
console.log(`${files.length} portraits, world ${(world.length / 1e6).toFixed(2)} MB, file ${(Buffer.concat(parts).length / 1e6).toFixed(1)} MB in ${parts.length / 2} parts. Champions ${name(H.champion)}`);

