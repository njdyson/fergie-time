/** Drills from the training ground, played again exactly as they went and put on tape for the pitch to show. */
import { FULL_H, FULL_W } from '../engine/pitch.ts';
import { hold, SMALL, STAND_IN, type Turn, type Work } from '../world/ground.ts';
import { META, POS, write, type Chunk } from './live.ts';

/** One go, or a whole game: when it starts, whose turn it was, and which man each dot is: those taking part first, then those waiting in line. */
export interface Leg { from: number; turn: number; who: Array<[dot: number, id: string]> }
/** What happened, and when. `score` is how everyone in that turn stands: goes so far, and how many came off. */
export interface Said { t: number; text: string; turn: number; score?: Array<[number, number]> }
export interface Reel { chunk: Chunk; said: Said[]; legs: Leg[] }
/** Ticks to stand still after each go, so that you can see how it ended. */
const PAUSE = 9;
/** Where the drills put their two men. */
const DOTS: Partial<Record<Work, [number, number]>> = { duel: [9, 13], finish: [9, 11], range: [9, 11], pen: [9, 11], pass: [6, 7], cross: [9, 10] };
/** Played from start to finish, not go by go. */
export const NONSTOP: readonly Work[] = ['game', 'small', 'run', 'setPiece'];

interface Strip { c: Chunk; /** the end of each go */ cuts: number[]; said: Array<Omit<Said, 'turn'>> }
function blank(size: number): Chunk { return { epoch: 0, from: 1, n: 0, pos: new Int16Array(size * POS), meta: new Uint8Array(size * META), events: [], thoughts: [], samples: [] }; }
function room(c: Chunk, more: number): void {
  const has = c.meta.length / META;
  if (c.n + more + 1 < has) return;
  const size = Math.max(2 * has, c.n + more + 2), p = new Int16Array(size * POS), m = new Uint8Array(size * META);
  p.set(c.pos); m.set(c.meta); c.pos = p; c.meta = m;
}

function strip(turn: Turn): Strip {
  // a small pitch is marked out in the middle of the big one
  const dx = turn.work === 'small' ? 50 * (FULL_W - SMALL.w) : 0, dy = turn.work === 'small' ? 50 * (FULL_H - SMALL.h) : 0, match = turn.work === 'game' || turn.work === 'small' || turn.work === 'run';
  const c = blank(1000), cuts: number[] = [], said: Strip['said'] = [];
  hold(turn, (S, words, score) => {
    for (let i = 0; i < (words === undefined || match ? 1 : PAUSE); i++) {
      room(c, 1); write(S, c);
      if (dx) { const o = (c.n - 1) * POS; c.pos[o]! += dx; c.pos[o + 1]! += dy; for (let k = 3; k < POS; k += 2) { c.pos[o + k]! += dx; c.pos[o + k + 1]! += dy; } }
    }
    if (words === undefined) return;
    if (words) said.push({ t: c.n - (match ? 0 : PAUSE - 1), text: words, ...(score ? { score } : {}) });
    cuts.push(c.n);
  });
  return { c, cuts, said };
}

/** Where the next ones in the line stand, `i` places from the front, for a go that starts with the ball at x, y. */
function queue(work: Work, job: number, i: number, x: number, y: number): [number, number] {
  const side = y < 34 ? 1 : -1;
  switch (work) {
    case 'duel': return job ? [75 + 1.8 * i, y + side * 10] : [x - 5 - 1.8 * i, y + side * 1.5];
    case 'finish': case 'range': return job ? [103.5, 34 - side * (7 + 1.8 * i)] : [x - 6 - 1.8 * i, y + side * 3];
    case 'pen': return job ? [103.5, 41 + 1.8 * i] : [85, 27 + 1.9 * i];
    case 'cross': return job ? [84 - 1.8 * i, 34] : [x - 5 - 1.8 * i, y];
    case 'pass': return [37 - 1.8 * (i >> 1), 33 + 2 * (i % 2)];
    default: return [27 - 2.2 * Math.floor(i / 4), 19 + 10 * (i % 4)];
  }
}
/** Dots nobody is using, in shirts or in bibs. */
const spare = (meta: Uint8Array, at: number, bibs: boolean): number[] => Array.from({ length: 22 }, (_, d) => d).filter((d) => meta[at * META + d] === 255 && (bibs ? d > 10 : d < 11));
/** The most to show waiting for each job. */
const LINE = 6;

/** One turn, or a whole drill: everyone goes once, then they all go again, with the others waiting in line. */
export function reelOf(what: Turn | Turn[]): Reel {
  const turns = Array.isArray(what) ? what : [what], strips = turns.map(strip), out = blank(strips.reduce((s, x) => s + x.c.n, 2)), said: Said[] = [], legs: Leg[] = [];
  const order: Array<[turn: number, go: number]> = [];
  if (NONSTOP.includes(turns[0]!.work)) turns.forEach((_, k) => order.push([k, -1]));
  else for (let go = 0; go < Math.max(...strips.map((s) => s.cuts.length)); go++) strips.forEach((s, k) => { if (go < s.cuts.length) order.push([k, go]); });
  for (const [k, go] of order) {
    const { c, cuts, said: words } = strips[k]!, { work, men } = turns[k]!, a = go < 1 ? 0 : cuts[go - 1]!, b = go < 0 ? c.n : cuts[go]!, at = out.n, dots = DOTS[work];
    if (b <= a) continue;
    out.pos.set(c.pos.subarray(a * POS, b * POS), at * POS); out.meta.set(c.meta.subarray(a * META, b * META), at * META); out.n += b - a;
    for (const w of words) if (w.t > a && w.t <= b) said.push({ ...w, t: w.t - a + at, turn: k });
    const who: Leg['who'] = men.map((q, i) => [dots ? dots[work === 'pass' && go % 2 ? 1 - i : i]! : work === 'small' && i >= SMALL.side ? i - SMALL.side + 11 : i, q.id]);
    if (go >= 0) {
      const x = c.pos[a * POS]! / 100, y = c.pos[a * POS + 1]! / 100, here = new Set(men.map((q) => q.id));
      for (const job of dots && work !== 'pass' ? [0, 1] : [0]) {
        // both men in a crossing drill wear shirts
        const free = spare(c.meta, a, !!job && work !== 'cross').filter((d) => !who.some(([x]) => x === d)); let i = 0;
        for (let j = 1; j < turns.length && i < Math.min(LINE, free.length); j++) for (const q of dots && work !== 'pass' ? [turns[(k + j) % turns.length]!.men[job]!] : turns[(k + j) % turns.length]!.men) {
          if (here.has(q.id) || q.id.startsWith(STAND_IN) || i >= Math.min(LINE, free.length)) continue;
          here.add(q.id);
          const d = free[i]!, [qx, qy] = queue(work, job, i++, x, y);
          for (let t = at; t < out.n; t++) { out.pos[t * POS + 3 + 2 * d] = Math.round(100 * qx); out.pos[t * POS + 4 + 2 * d] = Math.round(100 * qy); out.meta[t * META + d] = 0; }
          who.push([d, q.id]);
        }
      }
    }
    legs.push({ from: at + 1, turn: k, who });
  }
  return { chunk: out, said, legs };
}
