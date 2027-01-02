/**
 * Whose face is whose. The portraits are a fixed library of invented men, made
 * once and shared by every career. A career deals each man out once and never
 * again, not even after he retires, so two footballers in the same story never
 * share a face.
 */
import { like } from './names.ts';
import type { Player } from './player.ts';
import { ladsOf } from './lads.ts';
import type { World } from './types.ts';
import { LIBRARY } from './faces.data.ts';
import { STAFF_LIBRARY } from './stafffaces.data.ts';

export type FaceGroup = 'north' | 'south' | 'black' | 'mixed' | 'maghreb' | 'asia' | 'desi';
export const FACE_GROUPS: FaceGroup[] = ['north', 'south', 'black', 'mixed', 'maghreb', 'asia', 'desi'];
type Mix = Partial<Record<FaceGroup, number>>;
const FROM: Record<ReturnType<typeof like>, Mix> = {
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
  const m = Object.entries(FROM[like(p.nation)]) as Array<[FaceGroup, number]>;
  let x = roll(p.look, 1) * m.reduce((a, [, n]) => a + n, 0);
  for (const [g, n] of m) { x -= n; if (x < 0) return g; }
  return m[0]![0];
}

/** Portraits come in three ages: young, in his prime, and a veteran. */
export const stageOf = (age: number): 0 | 1 | 2 => (age < 22 ? 0 : age < 30 ? 1 : 2);
/** One letter per man: his group, and the youngest portrait we have of him. */
const men = [...LIBRARY].map((c) => { const n = c.charCodeAt(0) - 65; return { group: FACE_GROUPS[Math.floor(n / 3)]!, from: n % 3 }; });
export const FACES = men.length;

/** Seasons before the face of a man who came on to the market and went again unsigned may be seen on somebody else: one whole season has to pass. */
const AWAY = 2;
/** Give a face to everybody who has none yet. Safe to call at any time, on any save. */
export function dealFaces(w: World): void {
  w.lent = w.lent?.filter(([, s]) => w.season - s < AWAY);
  const lent = new Set((w.lent ?? []).map(([f]) => f)), used = new Set([...(w.faces ?? []), ...lent]), all = [...Object.values(w.players), ...ladsOf(w)], waiting = all.filter((p) => p.face === undefined && !p.mug);
  for (const p of all) if (p.face !== undefined) used.add(p.face);
  if (waiting.length) {
    const free = new Map<string, number[]>();
    men.forEach((m, i) => { if (!used.has(i)) { const k = `${m.group}${m.from}`, f = free.get(k); if (f) f.push(i); else free.set(k, [i]); } });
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
      i ??= anyone(p);
      if (i !== undefined) { p.face = i; used.add(i); }
    }
  }
  w.faces = [...used].filter((f) => !lent.has(f)).sort((a, b) => a - b);
}
// ── The staff ───────────────────────────────────────────────────────────────

/** Older men, drawn for the staff and never worn by a player. One picture each, so a man is the age he looks. */
const staffMen = STAFF_LIBRARY.split(' ').map((x) => ({ group: FACE_GROUPS[x.charCodeAt(0) - 65]!, age: Number(x.slice(1)) }));
export const STAFF_FACES = staffMen.length;
/** Somebody this career has not met, of the right kind if there is one. If you have met them all, the one you saw longest ago comes round again, never one who is still about. */
export function staffFace(w: World, s: Pick<Player, 'nation' | 'first' | 'last' | 'look'>): { face: number; age: number } {
  const met = new Set(w.staffFaces ?? []), now = new Set([...(w.staff ?? []), ...(w.hands ?? [])].map((x) => x.face)), g = faceGroup(s), all = staffMen.map((_, i) => i), free = all.filter((i) => !met.has(i));
  const from = [[g], NEXT[g], FACE_GROUPS].map((gs) => free.filter((i) => gs.includes(staffMen[i]!.group))).find((xs) => xs.length) ?? [[...met].find((i) => !now.has(i)) ?? 0];
  const face = from[Math.floor(roll(s.look, 3) * from.length)]!;
  met.delete(face);
  w.staffFaces = [...met.add(face)];
  return { face, age: staffMen[face]!.age };
}
export const staffPortrait = (face: number): string => `/staff/${face}.webp`;

/** Which picture to show, or null for a man the library had no room for. */
export function portrait(p: Pick<Player, 'face' | 'age' | 'mug'>): string | null {
  if (p.mug) return p.mug;
  const m = p.face === undefined ? undefined : men[p.face];
  return m ? `/faces/${p.face}-${Math.max(stageOf(p.age), m.from)}.webp` : null;
}
