/**
 * Watching it back. A passage is a stretch of tape with what you need to follow
 * it: the score, who was on the pitch and what was said. Passages come either
 * straight from the tape of a match just played, or from a reel kept with the
 * career.
 *
 * A reel holds the positions themselves, not the seed. Playing the match again
 * would only give the same goals until the engine next changed; this always
 * shows what really happened. So the layout of POS and META in live.ts, and
 * the numbers in Act, are part of the format: change them and VERSION goes up.
 */
import type { MatchEvent, Side, Thought } from '../engine/types.ts';
import { minuteLabel } from '../world/report.ts';
import { pickClips, type Clip, type Watch } from './highlights.ts';
import { META, POS } from './live.ts';
import { Tape } from './tape.ts';
import type { Kit } from './pitchview.ts';
import type { Words } from './words.ts';
import { passesOf, type Pass } from './hisday.ts';
import { marksOf, type Mark } from './marks.ts';

export interface FilmGoal { t: number; side: Side; id: string; name: string; own: boolean }
/** everything about a passage except the pictures; times are ticks on its own tape */
export interface Scene {
  a: number; b: number;
  /** add this to a tick on the tape to get the tick of the match */
  at: number;
  kind: Clip['kind']; side: Side; weight: number;
  label: string; text: string;
  /** the score as it starts */
  from: [number, number];
  goals: FilmGoal[];
  /** goals, cards and the rest, for the timeline. Missing from film made before they were kept */
  marks?: Mark[];
  /** shirt number, name and id of all twenty-two, again each time somebody comes on */
  men: Array<{ t: number; who: Array<[number, string, string]> }>;
  /** the man it is about, by id, when it is about one man */
  focus?: string;
  /** what somebody made of it, shown in place of the commentary */
  caption?: string; good?: boolean;
}
export interface FilmClub { id: string; name: string; short: string; colours: [string, string] }
/** The match a passage is from. */
export interface Occasion { title: string; home: FilmClub; away: FilmClub; kits: [Kit, Kit]; seed: number; half: number; /** which side is mine; null when I had no part in it */ side: Side | null }
export interface Passage extends Scene { tape: Tape; /** set when passages from several matches are shown together */ of?: Occasion }
/** What the case says on the front: enough to list a reel without opening it. */
export interface Card {
  /** season and fixture */
  match: string;
  /** goals are kept for good, chances until the season is over, the match in full until the next one. Scouted film stays until it is discarded. */
  part: 'goals' | 'chances' | 'match' | 'scouted';
  /** the player it was kept for, when it is scouted film */
  who?: string;
  season: number; md: number; comp: string;
  home: FilmClub; away: FilmClub; side: Side | null;
  score: [number, number]; pens: [number, number] | null;
  scenes: Array<{ kind: Clip['kind']; side: Side; label: string; text: string; goals: Array<{ side: Side; id: string; name: string; own: boolean }>; caption?: string; good?: boolean }>;
}
export const cardKey = (c: Pick<Card, 'match' | 'part' | 'who'>): string => `${c.match}-${c.part}${c.who ? `-${c.who}` : ''}`;

/** The match a tape came from, once it is over. */
export interface Played { tape: Tape; words: readonly Words[]; half: number; ticks: number }

/** Any stretch of tape as a passage. Needs no screen, so it can be done in a worker. */
export function cut(p: Played, c: Pick<Clip, 'a' | 'b' | 'kind' | 'side' | 'weight'> & Pick<Scene, 'focus' | 'caption' | 'good'>): Passage {
  const from: [number, number] = [0, 0], goals: FilmGoal[] = [], men: Scene['men'] = [];
  const at = (t: number, id: string): string | undefined => p.tape.sampleAt(t)?.men.find((m) => m.id === id)?.name;
  // a man can score and be taken off in the same instant, so look a moment earlier too
  const name = (t: number, id: string): string => at(t, id) ?? at(t - 20, id) ?? '';
  let key: MatchEvent | null = null;
  for (const e of p.tape.events) {
    if (e.t > c.b) break;
    const goal = e.kind === 'goal' || e.kind === 'ownGoal';
    if (e.t < c.a) { if (goal) from[e.side]++; continue; }
    if (goal) { goals.push({ t: e.t, side: e.side, id: e.id, name: name(e.t, e.id), own: e.kind === 'ownGoal' }); key = e; }
    else if (key?.kind !== 'goal' && key?.kind !== 'ownGoal' && (e.kind === 'red' || e.kind === 'penalty' || (e.kind === 'shot' && !(key?.kind === 'shot' && key.v > e.v)))) key = e;
  }
  let last = '';
  for (const s of [p.tape.sampleAt(c.a), ...p.tape.samples.filter((x) => x.t > c.a && x.t <= c.b)]) {
    const ids = s?.men.map((m) => m.id).join() ?? '';
    if (s && ids !== last) { men.push({ t: men.length ? s.t : c.a, who: s.men.map((m) => [m.num, m.name, m.id]) }); last = ids; }
  }
  const said = p.words.filter((x) => x.t >= c.a && x.t <= c.b), when = key?.t ?? c.a;
  const best = said.find((x) => x.kind === 'goal') ?? said.filter((x) => x.kind === 'chance' || x.kind === 'card' || x.kind === 'big').sort((x, y) => Math.abs(x.t - when) - Math.abs(y.t - when))[0];
  return { tape: p.tape, a: c.a, b: c.b, at: 0, kind: c.kind, side: c.side, weight: c.weight, label: minuteLabel(Math.max(1, when), p.half).label, text: best?.text ?? '', from, goals, marks: marksOf(p.tape.events, name, c.a, c.b), men, ...(c.focus ? { focus: c.focus } : {}), ...(c.caption ? { caption: c.caption } : {}), ...(c.good === undefined ? {} : { good: c.good }) };
}

/** The parts worth another look. */
export const passages = (p: Played, watch: Exclude<Watch, 'full'>): Passage[] => pickClips(p.tape.events, p.ticks, watch).map((c) => cut(p, c));
/** One shot, however hopeless, or anything else that happened: the passage it belongs to, or the few seconds around it. */
export function around(whole: Passage, all: Passage[], t: number, side: Side, half: number, kind: Clip['kind'] = 'chance'): Passage {
  const a = Math.max(1, t - 70), b = Math.min(whole.b, t + 32);
  return all.find((x) => x.a <= t && x.b >= t) ?? { ...whole, a, b, kind, side, label: clockAt(whole, t, half), from: scoreAt(whole, a - 1), goals: whole.goals.filter((g) => g.t >= a && g.t <= b), ...(whole.marks ? { marks: whole.marks.filter((m) => m.t >= a && m.t <= b) } : {}) };
}
/** From the first whistle to the last. */
export const wholeMatch = (p: Played): Passage => ({ ...cut(p, { a: 1, b: p.ticks, kind: 'flow', side: 0, weight: 0 }), label: '', text: '' });

export const manAt = (s: Scene, t: number, i: number): [number, string, string] => { let k = 0; while (k + 1 < s.men.length && s.men[k + 1]!.t <= t) k++; return s.men[k]?.who[i] ?? [0, '', '']; };
export function scoreAt(s: Scene, t: number): [number, number] { const x: [number, number] = [...s.from]; for (const g of s.goals) if (g.t <= t) x[g.side]++; return x; }
/** What to show along the bar. Older film only knows its goals. */
export const marksIn = (s: Scene): Mark[] => s.marks ?? s.goals.map((g) => ({ t: g.t, kind: g.own ? 'own' : 'goal', side: g.side, id: g.id, name: g.name }));
export const clockAt = (s: Scene, t: number, half: number): string => minuteLabel(Math.max(1, Math.floor(t) + s.at), half).label;

// ── The tin ─────────────────────────────────────────────────────────────────

const VERSION = 1;
interface Head { half: number; kits: [Kit, Kit]; seed: number; scenes: Array<Scene & { thoughts: Thought[] }>; /** passages of the first scene, when that is the whole match */ within?: Scene[]; /** every pass, with a whole match. Missing from film made before this was kept */ passes?: Pass[] }
export interface Reel { half: number; kits: [Kit, Kit]; seed: number; passages: Passage[]; /** the match in full, whose tape the passages are cut from */ whole?: Passage; passes?: Pass[] }

/**
 * Players move smoothly, so what is written is how each path bends from tick to
 * tick, one path at a time with the low bytes together. That is nearly all
 * zeros, which is what makes a goal a few kilobytes once zipped.
 */
export function packReel(r: Reel): Uint8Array<ArrayBuffer> {
  const kept = r.whole ? [r.whole] : r.passages;
  const scenes = kept.map((p): Head['scenes'][number] => {
    const off = p.a - 1, { tape, of: _, ...s } = p;
    return {
      ...s, a: 1, b: p.b - off, at: p.at + off,
      goals: s.goals.map((g) => ({ ...g, t: g.t - off })), ...(s.marks ? { marks: s.marks.map((m) => ({ ...m, t: m.t - off })) } : {}), men: s.men.map((m) => ({ ...m, t: m.t - off })),
      thoughts: tape.thoughts.filter((x) => x.t >= p.a && x.t <= p.b).map((x) => ({ ...x, t: x.t - off })),
    };
  });
  const head = new TextEncoder().encode(JSON.stringify({ half: r.half, kits: r.kits, seed: r.seed, scenes, ...(r.whole ? { within: r.passages.map(({ tape: _, of: __, ...s }) => s) } : {}), ...(r.passes ? { passes: r.passes } : {}) } satisfies Head));
  const size = scenes.reduce((n, s) => n + s.b * (POS * 2 + META), 0), out = new Uint8Array(5 + head.length + size);
  out[0] = VERSION; new DataView(out.buffer).setUint32(1, head.length); out.set(head, 5);
  let o = 5 + head.length;
  scenes.forEach((s, k) => {
    const { tape, a } = kept[k]!, n = s.b;
    for (let c = 0; c < POS; c++) for (let i = 0, x = 0, d = 0; i < n; i++) {
      const v = tape.pos[(a + i) * POS + c]!, bend = (v - x - d) << 16 >> 16;
      // small bends either way become small numbers
      const z = ((bend << 1) ^ (bend >> 15)) & 0xffff;
      out[o + c * n + i] = z & 255; out[o + (POS + c) * n + i] = z >> 8;
      d = v - x; x = v;
    }
    o += POS * 2 * n;
    for (let c = 0; c < META; c++) for (let i = 0; i < n; i++) out[o++] = tape.meta[(a + i) * META + c]!;
  });
  return out;
}

export function openReel(data: Uint8Array): Reel {
  if (data[0] !== VERSION) throw new Error('This film was made by another version of the game.');
  const len = new DataView(data.buffer, data.byteOffset).getUint32(1), h = JSON.parse(new TextDecoder().decode(data.subarray(5, 5 + len))) as Head;
  let o = 5 + len;
  const film = h.scenes.map(({ thoughts, ...s }): Passage => {
    const n = s.b, tape = new Tape(n + 1);
    if (o + n * (POS * 2 + META) > data.length) throw new Error('This film is damaged.');
    for (let c = 0; c < POS; c++) for (let i = 0, x = 0, d = 0; i < n; i++) {
      const z = data[o + c * n + i]! | (data[o + (POS + c) * n + i]! << 8), v = (x + d + ((z >>> 1) ^ -(z & 1))) << 16 >> 16;
      tape.pos[(1 + i) * POS + c] = v; d = v - x; x = v;
    }
    o += POS * 2 * n;
    for (let c = 0; c < META; c++) for (let i = 0; i < n; i++) tape.meta[(1 + i) * META + c] = data[o++]!;
    tape.n = n; tape.thoughts = thoughts;
    return { ...s, tape };
  });
  const about = { half: h.half, kits: h.kits, seed: h.seed, ...(h.passes ? { passes: h.passes } : {}) };
  return h.within ? { ...about, whole: film[0]!, passages: h.within.map((s) => ({ ...s, tape: film[0]!.tape })) } : { ...about, passages: film };
}

/** Passages as they are written on the card. */
export const listed = (ps: Passage[]): Card['scenes'] => ps.map((x) => ({ kind: x.kind, side: x.side, label: x.label, text: x.text, goals: x.goals.map((g) => ({ side: g.side, id: g.id, name: g.name, own: g.own })), ...(x.caption ? { caption: x.caption } : {}), ...(x.good === undefined ? {} : { good: x.good }) }));
/** What a finished match leaves in the cupboard: every goal in one reel, the best of the rest in another, and for now all of it. */
export function reelsOf(p: Played, about: Omit<Card, 'part' | 'scenes'>, kits: [Kit, Kit], seed: number): Array<{ card: Card; reel: Reel }> {
  const all = passages(p, 'key');
  const full = { card: { ...about, part: 'match' as const, scenes: [] }, reel: { half: p.half, kits, seed, passages: passages(p, 'extended'), whole: wholeMatch(p), passes: passesOf(p.tape) } };
  return [...(['goals', 'chances'] as const).flatMap((part) => {
    const ps = all.filter((x) => (x.goals.length > 0) === (part === 'goals'));
    if (!ps.length) return [];
    return [{ card: { ...about, part, scenes: listed(ps) }, reel: { half: p.half, kits, seed, passages: ps } }];
  }), full];
}
