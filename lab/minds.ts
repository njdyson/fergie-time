/** npm run lab:minds -- [clubs] [seed]: a season in charge of different clubs, to see what minds do. */
import { runAll } from './pool.ts';
import type { MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { clubOf, selectSide, squadOf } from '../src/world/brains.ts';
import { anger, feelings, learned, type Memory } from '../src/world/character.ts';
import { fact } from '../src/world/voice.ts';
import { place } from '../src/world/season.ts';
import { isMainThread } from 'node:worker_threads';

export const job = (m: MatchSetup): Report => runMatch(m);
if (isMainThread) {
  const clubs = Number(process.argv[2] ?? 2), seed = process.argv[3] ?? 'minds', mean = (a: number[]): string => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(2);
  for (let i = 0; i < clubs; i++) {
    const w = createWorld(seed, 'Lab'); landFriendlies(w, await runAll<MatchSetup, Report>(import.meta.url, 'job', friendlies(w)));
    takeCharge(w, w.clubs[4 + i * 9]!.id); w.settings.autoSubs = true;
    const kinds: Record<string, number[]> = {}, seen = new Set<Memory>(), cross: number[] = []; let letters = 0, talks = 0, from = w.ids;
    while (w.state === 'playing') {
      // the best side each week, as a manager who rotates a little would pick it
      selectSide(w, clubOf(w, w.me));
      for (const id of clubOf(w, w.me).xi) cross.push(anger(w.players[id]!, w));
      const d = openMatchday(w), reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', d.setups.map((x) => x.setup));
      closeMatchday(w, d.setups.map((x, k) => ({ id: x.id, report: reps[k]! })));
      if ((w.state as string) === 'sacked') { w.state = w.md >= w.calendar.length ? 'seasonEnd' : 'playing'; w.board.confidence = 50; }
      for (const p of squadOf(w, clubOf(w, w.me))) for (const m of p.inner?.mem ?? []) if (!seen.has(m)) { seen.add(m); (kinds[m.k] ??= []).push(m.v); }
      for (const m of w.inbox) if (m.id >= from) { if (m.title.endsWith('is not happy')) letters++; if (m.title.endsWith('wants to talk')) talks++; }
      from = w.ids;
      if (w.md % 12 === 0 || (w.state as string) === 'seasonEnd') { const sq = squadOf(w, clubOf(w, w.me)), c = sq.map((p) => p.content).sort((a, b) => a - b); console.log(`  after ${w.md}: content ${c[0]} / ${c[c.length >> 1]} / ${c[c.length - 1]}, unhappy ${sq.filter((p) => p.unhappy).length} of ${sq.length}, traits known ${mean(sq.map((p) => learned(p).length))}, morale ${mean(sq.map((p) => p.morale))}, boss ${mean(sq.map((p) => feelings(p, w).boss))}`); }
    }
    const c = clubOf(w, w.me), sum = (k: 'yellows' | 'reds'): number => squadOf(w, c).reduce((a, p) => a + p.lines.filter((l) => l.season === w.season).reduce((x, l) => x + l[k], 0), 0);
    console.log(`${c.name}: ${place(w, c.id)}th, cards ${sum('yellows')} and ${sum('reds')}, anger ${mean(cross.map((x) => x * 100))} of 100, most ${Math.max(...cross).toFixed(3)}, "not happy" ${letters}, "wants to talk" ${talks}`);
    for (const [k, v] of Object.entries(kinds).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${k.padEnd(9)} ${String(v.length).padStart(3)}  ${Math.min(...v).toFixed(2)} ${mean(v)} ${Math.max(...v).toFixed(2)}`);
    for (const p of squadOf(w, c).slice(0, 5)) console.log(`  ${p.last} (${learned(p).map((x) => x.word).join(', ')}): ${p.inner?.mem.slice(-3).map((m) => `${fact(m)} ${m.v}`).join('; ')}`);
  }
}
