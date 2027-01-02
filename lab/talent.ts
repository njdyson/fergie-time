/** npm run lab:talent -- [clubs]: how long a talent scout's list gets, how good his hunches are, and how often he writes. Everybody's usual side plays; no matches are needed. */
import { clubOf, levelOf } from '../src/world/brains.ts';
import { scoutsOf } from '../src/world/staff.ts';
import { PROSPECT, prospects, talentWeek } from '../src/world/talent.ts';
import { createWorld, takeCharge } from '../src/world/world.ts';

const N = Number(process.argv[2] ?? 12), avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), pc = (x: number): string => (100 * x).toFixed(1);
for (const eye of [0.2, 0.5, 0.8]) {
  const got: Record<string, number[]> = { special: [], useful: [] }, len: number[][] = [[], [], []], all: number[] = [], told: number[] = [], seen: number[] = [];
  for (let i = 0; i < N; i++) {
    const w = createWorld(`talent${i}`, 'Lab'); takeCharge(w, w.clubs[(i * 5) % 32]!.id);
    scoutsOf(w)[0]!.eye = eye; const was = w.inbox.length, L = levelOf(w, clubOf(w, w.me)), mins = new Map(w.clubs.flatMap((c) => c.xi.map((id) => [id, 90] as const)));
    for (const id of mins.keys()) if (w.players[id]!.age <= PROSPECT) all.push(w.players[id]!.ceiling - L);
    for (let md = 0; md < 20; md++) { for (const f of w.fixtures) if (f.md === md) f.score = [0, 0]; talentWeek(w, mins); w.md++; const k = [1, 5, 20].indexOf(md + 1); if (k >= 0) len[k]!.push(prospects(w).length); }
    for (const x of prospects(w)) got[x.special ? 'special' : 'useful']!.push(x.p.ceiling - L);
    told.push(w.inbox.length - was); seen.push(Object.keys(w.spotted!).length);
  }
  console.log(`eye ${eye}: ${avg(seen).toFixed(0)} seen of ${(all.length / N).toFixed(0)}; names after 1, 5 and 20 rounds ${len.map((x) => avg(x).toFixed(1)).join(', ')}; ${avg(told).toFixed(1)} messages`);
  for (const k in got) if (got[k]!.length) console.log(`  ${k}: ${(got[k]!.length / N).toFixed(1)} a club, ends ${pc(avg(got[k]!))} beside the side, from ${pc(Math.min(...got[k]!))} to ${pc(Math.max(...got[k]!))}; better than the side ${pc(avg(got[k]!.map((v) => Number(v > 0))))}%`);
  if (eye === 0.2) console.log(`  everybody young who plays ends ${pc(avg(all))}`);
}
