/**
 * Whose face is whose. The portraits are a fixed library of invented men, made
 * once and shared by every career. A career deals each man out once and never
 * again, not even after he retires, so two footballers in the same story never
 * share a face.
 */
import type { Nation } from './names.ts';
import type { Player } from './player.ts';
import type { World } from './types.ts';
import { LIBRARY } from './faces.data.ts';

export type FaceGroup = 'north' | 'south' | 'black' | 'mixed' | 'maghreb' | 'asia' | 'desi';
export const FACE_GROUPS: FaceGroup[] = ['north', 'south', 'black', 'mixed', 'maghreb', 'asia', 'desi'];
type Mix = Partial<Record<FaceGroup, number>>;
const FROM: Record<Nation, Mix> = {
  ENG: { north: 66, black: 18, mixed: 11, desi: 2, south: 2, maghreb: 1 }, SCO: { north: 95, mixed: 3, black: 2 }, IRL: { north: 93, black: 4, mixed: 3 }, WAL: { north: 91, mixed: 6, black: 3 },
  FRA: { north: 36, black: 28, mixed: 20, south: 16 }, ESP: { south: 92, black: 4, mixed: 4 }, GER: { north: 83, mixed: 9, black: 6, maghreb: 2 }, NED: { north: 62, black: 16, mixed: 17, maghreb: 5 },
  POR: { south: 74, black: 12, mixed: 14 }, ITA: { south: 93, mixed: 4, black: 3 }, BRA: { south: 36, mixed: 40, black: 24 }, ARG: { south: 1 }, NGA: { black: 1 }, SEN: { black: 1 }, GHA: { black: 1 },
  SWE: { north: 82, black: 9, mixed: 6, maghreb: 3 }, DEN: { north: 86, black: 6, mixed: 5, maghreb: 3 }, JPN: { asia: 1 }, KOR: { asia: 1 }, CRO: { south: 50, north: 50 }, USA: { north: 50, south: 20, black: 18, mixed: 12 }, MAR: { maghreb: 1 },
};
/** Some names say more about a family than the passport does. */
const NAMED: Record<string, FaceGroup> = { Diabaté: 'black', Camara: 'black', Traoré: 'black', Sissako: 'black', Moussa: 'black', Ibrahim: 'black', Sékou: 'black', Sylla: 'black', Touré: 'black', Yanis: 'maghreb', Rayan: 'maghreb', Yildirim: 'maghreb', Emre: 'maghreb' };
/** Who stands in when a group has been used up. */
const NEXT: Record<FaceGroup, FaceGroup[]> = { north: ['south'], south: ['north', 'maghreb'], black: ['mixed'], mixed: ['black', 'maghreb'], maghreb: ['south', 'mixed'], asia: ['south'], desi: ['maghreb', 'mixed'] };

/** The same for a player's whole life, and it costs the world no dice. */
const roll = (look: number, salt: number): number => { let h = Math.imul(look ^ (salt * 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function faceGroup(p: Pick<Player, 'nation' | 'first' | 'last' | 'look'>): FaceGroup {
  const named = p.nation === 'FRA' || p.nation === 'GER' ? NAMED[p.last] ?? NAMED[p.first] : undefined;
  if (named) return named;
  const m = Object.entries(FROM[p.nation]) as Array<[FaceGroup, number]>;
  let x = roll(p.look, 1) * m.reduce((a, [, n]) => a + n, 0);
  for (const [g, n] of m) { x -= n; if (x < 0) return g; }
  return m[0]![0];
}

/** Portraits come in three ages: young, in his prime, and a veteran. */
export const stageOf = (age: number): 0 | 1 | 2 => (age < 22 ? 0 : age < 30 ? 1 : 2);
/** One letter per man: his group, and the youngest portrait we have of him. */
const men = [...LIBRARY].map((c) => { const n = c.charCodeAt(0) - 65; return { group: FACE_GROUPS[Math.floor(n / 3)]!, from: n % 3 }; });
export const FACES = men.length;
/** Older-looking men, kept back for the staff. Players only get them when nobody else is left. */
export const STAFF_FACES: readonly number[] = [285, 294, 296, 298, 299, 681, 685, 686, 689, 695, 928, 930, 932, 933, 934, 937, 944, 948, 956, 957, 964, 966, 970, 971, 975, 979, 987, 991, 1133, 1134, 1136, 1139, 1141, 1142, 1145, 1148, 1153, 1524, 1525, 1534, 1540, 1543, 1546];

/** Give a face to everybody who has none yet. Safe to call at any time, on any save. */
export function dealFaces(w: World): void {
  const used = new Set(w.faces ?? []), all = Object.values(w.players), waiting = all.filter((p) => p.face === undefined);
  for (const p of all) if (p.face !== undefined) used.add(p.face);
  if (waiting.length) {
    const free = new Map<string, number[]>();
    const kept = new Set(STAFF_FACES);
    men.forEach((m, i) => { if (!used.has(i) && !kept.has(i)) { const k = `${m.group}${m.from}`, f = free.get(k); if (f) f.push(i); else free.set(k, [i]); } });
    const take = (p: Player, g: FaceGroup): number | undefined => {
      // the portraits that start at his age first, so the ones with a boyhood are kept for boys
      for (let s = stageOf(p.age) as number; s >= 0; s--) { const f = free.get(`${g}${s}`); if (f?.length) return f.splice(Math.floor(roll(p.look, 2) * f.length), 1)[0]; }
      return undefined;
    };
    const anyone = (p: Player): number | undefined => { for (const g of FACE_GROUPS) { const i = take(p, g); if (i !== undefined) return i; } return undefined; };
    // the youngest first: only a full set will do for them
    for (const p of waiting.sort((a, b) => a.age - b.age || a.look - b.look)) {
      const g = faceGroup(p); let i = take(p, g);
      for (const n of NEXT[g]) i ??= take(p, n);
      i ??= anyone(p) ?? STAFF_FACES.find((x) => !used.has(x));
      if (i !== undefined) { p.face = i; used.add(i); }
    }
  }
  w.faces = [...used].sort((a, b) => a - b);
}
/** A face for somebody on the staff, out of the same library and under the same rule: nobody else in the career has it. */
export function staffFace(w: World, s: Pick<Player, 'nation' | 'first' | 'last' | 'look'>): number | undefined {
  const used = new Set(w.faces ?? []), g = faceGroup(s);
  for (const p of Object.values(w.players)) if (p.face !== undefined) used.add(p.face);
  const kept = STAFF_FACES.filter((i) => !used.has(i)), old = men.flatMap((m, i) => (m.from === 2 && !used.has(i) ? [i] : [])), rest = men.flatMap((_, i) => (used.has(i) ? [] : [i]));
  const fits = (xs: number[], gs: FaceGroup[]): number[] => xs.filter((i) => gs.includes(men[i]!.group));
  const from = [fits(kept, [g]), fits(old, [g]), fits(kept, NEXT[g]), fits(rest, [g]), kept, rest].find((xs) => xs.length);
  if (!from) return undefined;
  const i = from[Math.floor(roll(s.look, 3) * from.length)]!;
  w.faces = [...used, i].sort((a, b) => a - b);
  return i;
}
/** Which picture to show, or null for a man the library had no room for. */
export function portrait(p: Pick<Player, 'face' | 'age'>): string | null {
  const m = p.face === undefined ? undefined : men[p.face];
  return m ? `/faces/${p.face}-${Math.max(stageOf(p.age), m.from)}.webp` : null;
}
