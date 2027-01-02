import { gauss, int, pick, rand, range, type Rng } from '../engine/rng.ts';
import { FORMATIONS, makeTactic } from '../engine/roles.ts';
import type { Pos, Tactic } from '../engine/types.ts';
import { clamp } from '../engine/pitch.ts';
import { makePlayer, type Player } from './player.ts';
import { makeName } from './names.ts';
import { blankBooks } from './money.ts';
import { SMALL, type Size } from './season.ts';
import type { Boss, Club } from './types.ts';

/** name, short, nickname, ground, primary, secondary. All invented. */
const CLUBS: Array<[string, string, string, string, string, string]> = [
  ['Ashmere City', 'ASH', 'The Kilnmen', 'Furnace Lane', '#d7263d', '#ffffff'],
  ['Blackwater Rovers', 'BLR', 'The Tide', 'Estuary Park', '#1b1f3b', '#f2c14e'],
  ['Calderbridge United', 'CAL', 'The Weavers', 'Loom Street', '#7b2d8b', '#ffffff'],
  ['Dunholme Athletic', 'DUN', 'The Miners', 'Pit Road', '#f28f3b', '#1c1c1c'],
  ['Eastmoor Town', 'EAS', 'The Curlews', 'Moorside', '#2e86ab', '#ffffff'],
  ['Fenmarsh Albion', 'FEN', 'The Herons', 'The Sluice', '#2a9d5c', '#ffffff'],
  ['Greywick United', 'GRE', 'The Slaters', 'Quarry Hill', '#8d99ae', '#d90429'],
  ['Hallowby City', 'HAL', 'The Bells', 'Minster Road', '#f4d35e', '#0d3b66'],
  ['Ironmoor', 'IRO', 'The Tongs', 'Anvil Stadium', '#a4161a', '#161a1d'],
  ['Kingsmoor Rangers', 'KIN', 'The Stags', 'Deer Park', '#14532d', '#e9c46a'],
  ['Larkford Wanderers', 'LAR', 'The Larks', 'Meadow End', '#48cae4', '#03045e'],
  ['Merrowdale', 'MER', 'The Otters', 'Riverbank', '#006d77', '#ffddd2'],
  ['Northaven', 'NOR', 'The Lightshipmen', 'Harbour View', '#e63946', '#1d3557'],
  ['Oakenshaw Town', 'OAK', 'The Acorns', 'Timber Lane', '#6a994e', '#f2e8cf'],
  ['Pennard Vale', 'PEN', 'The Drovers', 'Vale Road', '#bc6c25', '#fefae0'],
  ['Quayside Athletic', 'QUA', 'The Dockers', 'Pier Head', '#023e8a', '#ff9f1c'],
  ['Ravensport', 'RAV', 'The Ravens', 'The Rookery', '#2b2d42', '#ef233c'],
  ['Saltmarsh Town', 'SAL', 'The Panmen', 'Brine Street', '#caf0f8', '#0077b6'],
  ['Thornwick City', 'THO', 'The Briars', 'Hedgerow', '#c9184a', '#ffb3c1'],
  ['Underhill County', 'UND', 'The Badgers', 'The Sett', '#f8f9fa', '#212529'],
  ['Valebrook', 'VAL', 'The Millers', 'Weir Lane', '#ffb703', '#023047'],
  ['Westerholt United', 'WES', 'The Smiths', 'Forge Park', '#5e548e', '#e0b1cb'],
  ['Yarrowby Town', 'YAR', 'The Shepherds', 'Fold Gate', '#dda15e', '#283618'],
  ['Aldermoor', 'ALD', 'The Aldermen', 'Guildhall Ground', '#780000', '#fdf0d5'],
  ['Brackenridge', 'BRA', 'The Bracken', 'Fell View', '#8338ec', '#ffbe0b'],
  ['Coldharbour Albion', 'COL', 'The Frost', 'Icehouse Lane', '#90e0ef', '#14213d'],
  ['Dray Valley', 'DRA', 'The Brewers', 'Maltings', '#9c6644', '#ede0d4'],
  ['Elmsworth Orient', 'ELM', 'The Easterners', 'Sunrise Road', '#fb5607', '#ffffff'],
  ['Foxhollow', 'FOX', 'The Foxes', 'The Earth', '#e76f51', '#264653'],
  ['Hexworth Celtic', 'HEX', 'The Crosses', 'Abbey Field', '#38b000', '#004b23'],
  ['Millgate Steel', 'MIL', 'The Rollers', 'Works Ground', '#6c757d', '#ffd60a'],
  ['Port Carrow', 'POR', 'The Buccaneers', 'Lantern Quay', '#0a9396', '#ee9b00'],
  // from here on only where the divisions are bigger. Add to the end: who is in a smaller world must not change
  ['Ambercliffe Town', 'AMB', 'The Jetsmen', 'Cliff Road', '#ff8c42', '#3d2b1f'],
  ['Brindlewick', 'BRI', 'The Tanners', 'Hide Lane', '#a0522d', '#f5deb3'],
  ['Crosswater City', 'CRO', 'The Ferrymen', 'Landing Stage', '#1d4e89', '#f7c59f'],
  ['Dovecastle', 'DOV', 'The Doves', 'Keep Street', '#e5e5e5', '#7d4f9e'],
  ['Eddlestone Rovers', 'EDD', 'The Anglers', 'Millpond Road', '#118ab2', '#06d6a0'],
  ['Farrowmere', 'FAR', 'The Ploughmen', 'Long Acre', '#606c38', '#fefae0'],
  ['Gildersby', 'GIL', 'The Goldsmiths', 'Assay Ground', '#e9b44c', '#1c110a'],
  ['Hollinbank United', 'HOL', 'The Hollies', 'Spinney Lane', '#0b6e4f', '#ef233c'],
  ['Kelderwick', 'KEL', 'The Cavers', 'Limestone Park', '#4a5759', '#b0c4b1'],
  ['Lanternsea', 'LAN', 'The Lamplighters', 'Beacon Road', '#ffd166', '#26547c'],
  ['Mossbridge Athletic', 'MOS', 'The Peatmen', 'Turf Lane', '#2d6a4f', '#d8f3dc'],
  ['Stannerby', 'STA', 'The Tinners', 'Stamp Mill', '#9a8c98', '#22223b'],
];

/** Ways of thinking about football. Managers belong to one, loosely. */
export const SCHOOLS: Record<string, { name: string; say: string; t: Partial<Tactic>; forms: string[] }> = {
  press: { name: 'Heavy metal', say: 'hunts the ball high up and never lets you settle', t: { press: 0.84, counterPress: 0.86, line: 0.7, tempo: 0.68, direct: 0.55, mentality: 0.6 }, forms: ['4-3-3', '4-2-3-1', '3-4-3', '4-4-2 diamond'] },
  keep: { name: 'Keep-ball', say: 'passes you to death and waits for the gap', t: { direct: 0.16, tempo: 0.4, width: 0.62, line: 0.62, press: 0.6, counterPress: 0.66, mentality: 0.55 }, forms: ['4-3-3', '4-2-3-1', '3-4-3'] },
  route: { name: 'Route one', say: 'gets it forward early and lives off the second ball', t: { direct: 0.88, tempo: 0.62, line: 0.42, press: 0.5, width: 0.45, counterPress: 0.4 }, forms: ['4-4-2', '3-5-2', '5-3-2'] },
  counter: { name: 'Sit and spring', say: 'gives you the ball, then breaks', t: { line: 0.39, press: 0.28, compact: 0.68, direct: 0.66, tempo: 0.62, mentality: 0.47, counterPress: 0.4 }, forms: ['4-1-4-1', '5-3-2', '4-4-2', '4-2-3-1'] },
  wide: { name: 'Get it wide', say: 'stretches the pitch and fills the box', t: { width: 0.88, direct: 0.5, mentality: 0.58, line: 0.52 }, forms: ['4-4-2', '4-3-3', '3-5-2'] },
  gung: { name: 'We will score one more', say: 'throws men forward and worries later', t: { mentality: 0.74, line: 0.62, press: 0.62, compact: 0.42, tempo: 0.62 }, forms: ['3-4-3', '4-3-3', '4-4-2'] },
  plain: { name: 'Sound football', say: 'does the simple things and picks men on merit', t: {}, forms: ['4-4-2', '4-2-3-1', '4-1-4-1', '4-3-3'] },
};
const lever = (r: Rng, v: number): number => Math.round(clamp(v + gauss(r) * 0.06, 0.05, 0.95) * 100) / 100;

export function makeBoss(r: Rng, season: number): Boss {
  const id = pick(r, Object.keys(SCHOOLS));
  const nm = makeName(r, 0.6);
  const belief: Boss['belief'] = {};
  for (const f of SCHOOLS[id]!.forms) belief[f] = { v: 0.1 + 0.2 * rand(r), n: 2 };
  // everybody has one odd idea at the back of his mind
  const odd = pick(r, Object.keys(FORMATIONS)); belief[odd] ??= { v: 0.05, n: 1 };
  return { name: `${nm.first} ${nm.last}`, school: id, bold: Math.round(rand(r) * 100) / 100, stubborn: Math.round(rand(r) * 100) / 100, sly: Math.round(rand(r) * 100) / 100, trustsYouth: Math.round(rand(r) * 100) / 100, belief, mood: 0, since: season };
}

export function schoolTactic(r: Rng, b: Boss, formation: string): Tactic {
  const s = SCHOOLS[b.school]!.t;
  const t = makeTactic(formation, s);
  for (const k of ['mentality', 'line', 'press', 'counterPress', 'width', 'tempo', 'direct', 'compact', 'marking'] as const) t[k] = lever(r, t[k]);
  t.corners = pick(r, ['near', 'far', 'far', 'crowd', 'short'] as const);
  t.offsideTrap = t.line > 0.6 && rand(r) < 0.4;
  return t;
}

/** Squad shape: positions and roughly how good relative to the first eleven. */
const SHAPE: Array<[Pos, number]> = [
  ['GK', 0], ['GK', -0.05], ['CB', 0.01], ['CB', 0], ['CB', -0.025], ['CB', -0.05], ['LB', 0], ['LB', -0.045], ['RB', 0], ['RB', -0.045],
  ['DM', 0], ['DM', -0.03], ['CM', 0.01], ['CM', -0.01], ['CM', -0.045], ['AM', 0], ['AM', -0.05], ['LW', 0], ['LM', -0.03], ['RW', 0], ['RM', -0.03], ['ST', 0.01], ['ST', -0.015], ['ST', -0.055],
];

/** A club's level is what a typical first-teamer is worth. The gap between top and bottom is kept honest. */
export const levelFor = (rep: number): number => 0.525 + 0.125 * rep;

export function makeSquad(r: Rng, rep: number): Player[] {
  const L = levelFor(rep);
  const taken = new Set<string>();
  const out = SHAPE.map(([pos, d], i) => {
    const age = i % 6 === 5 ? int(r, 17, 21) : clamp(Math.round(26 + gauss(r) * 4), 18, 36);
    const p = makePlayer(r, { level: L + d + gauss(r) * 0.018 - (age < 21 ? 0.035 : 0), pos, age, homeGrown: 0.5 });
    p.known = 0.12;
    p.joined = -int(r, 0, Math.min(6, age - 17));
    for (let k = 0; k < 8 && taken.has(p.last); k++) { const n = makeName(r, 0.5); p.first = n.first; p.last = n.last; p.nation = n.nation; p.name = `${n.first[0]}. ${n.last}`; }
    taken.add(p.last);
    return p;
  });
  const used = new Set<number>();
  for (const p of out) p.num = shirt(r, p.pos[0]!, used);
  // men who have played together for years
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const b = Math.round((0.12 + 0.3 * rand(r) * rand(r)) * 100) / 100;
    if (b > 0.2) { out[i]!.bonds[out[j]!.id] = b; out[j]!.bonds[out[i]!.id] = b; }
  }
  return out;
}

const SHIRTS: Record<Pos, number[]> = { GK: [1, 13, 12, 31], CB: [5, 4, 6, 15, 26], LB: [3, 23, 33], RB: [2, 22, 27], DM: [6, 14, 16, 28], CM: [8, 14, 18, 17, 24], AM: [10, 20, 25, 21], LM: [11, 19, 29], RM: [7, 17, 30], LW: [11, 21, 19], RW: [7, 27, 20], ST: [9, 10, 19, 29, 18] };
export function shirt(r: Rng, pos: Pos, used: Set<number>): number {
  for (const n of SHIRTS[pos]) if (!used.has(n)) { used.add(n); return n; }
  // most of a big squad may have been given numbers by hand
  let left = false; for (let n = 12; n <= 45; n++) left ||= !used.has(n);
  if (!left) { let n = 46; while (used.has(n)) n++; used.add(n); return n; }
  for (;;) { const n = int(r, 12, 45); if (!used.has(n)) { used.add(n); return n; } }
}

export function makeClubs(r: Rng, [first, second]: Size = SMALL): { clubs: Club[]; players: Player[] } {
  const players: Player[] = [];
  // shuffle who is big and who is small so no two worlds are alike
  const order = CLUBS.slice(0, first + second).map((c) => ({ c, k: rand(r) })).sort((a, b) => a.k - b.k).map((x) => x.c);
  const clubs = order.map((c, i): Club => {
    const div: 0 | 1 = i < first ? 0 : 1;
    const rank = div === 0 ? i / (first - 1) : (i - first) / (second - 1);
    const rep = clamp((div === 0 ? 1 - 0.52 * rank : 0.56 - 0.44 * rank) + gauss(r) * 0.03, 0.05, 1);
    const squad = makeSquad(r, rep);
    players.push(...squad);
    const boss = makeBoss(r, 1);
    const form = Object.keys(boss.belief)[0]!;
    const seats = Math.round((7000 + 48000 * rep * rep * (0.8 + 0.4 * rand(r))) / 500) * 500;
    return {
      id: c[1].toLowerCase(), name: c[0], short: c[1], nick: c[2], ground: c[3], seats, colours: [c[4], c[5]], div, rep: Math.round(rep * 1000) / 1000,
      cash: Math.round((5000 + 32000 * rep * rep) * (0.7 + 0.6 * rand(r))), squad: squad.map((p) => p.id), tactic: schoolTactic(r, boss, form), xi: [], bench: [], boss,
      youth: Math.round(range(r, 0.25, 0.5) * 100 + 40 * rep) / 100, coaching: Math.round(range(r, 0.25, 0.5) * 100 + 40 * rep) / 100, scouting: Math.round(range(r, 0.25, 0.5) * 100 + 30 * rep) / 100,
      form: '', history: [], honours: [], books: blankBooks(),
    };
  });
  return { clubs, players };
}
