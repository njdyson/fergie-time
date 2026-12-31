/** npm run lab:season -- [seasons]: play whole seasons and see what sort of world comes out. Optional seed, and a file to keep the world in. */
import { runAll } from './pool.ts';
import { HABITS, type MatchSetup } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { createWorld, friendlies, landFriendlies, nextSeason, summarise, takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday, seasonTotal } from '../src/world/week.ts';
import { hold, type Held, type Turn } from '../src/world/ground.ts';
import { allTurns, landGround } from '../src/world/growing.ts';
import { clubOf, levelOf, squadOf } from '../src/world/brains.ts';
import { table } from '../src/world/season.ts';
import { normsOf, readings, title } from '../src/world/style.ts';
import { rate } from '../src/world/player.ts';
import { wageBill } from '../src/world/market.ts';
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';

export const train = (t: Turn): Held => hold(t);
export const job = (m: MatchSetup): Report => runMatch(m);
if (isMainThread) {
  const seasons = Number(process.argv[2] ?? 1), seed = process.argv[3] ?? 'lab';
  const w = createWorld(seed, 'Lab');
  landFriendlies(w, await runAll<MatchSetup, Report>(import.meta.url, 'job', friendlies(w)));
  takeCharge(w, w.clubs[8]!.id);
  w.settings.autoSubs = true;
  const lv = (div: number): string => { const xs = w.clubs.filter((c) => c.div === div).map((c) => levelOf(w, c)).sort((a, b) => b - a); return xs.map((x) => (x * 100).toFixed(1)).join(' '); };
  console.log('levels', lv(0), '|', lv(1));
  for (let s = 0; s < seasons; s++) {
    let goals = 0, n = 0, hw = 0, dr = 0;
    const t0 = performance.now();
    while (w.state === 'playing') {
      const d = openMatchday(w);
      const reps = await runAll<MatchSetup, Report>(import.meta.url, 'job', d.setups.map((x) => x.setup));
      reps.forEach((r) => { goals += r.score[0] + r.score[1]; n++; if (r.score[0] > r.score[1]) hw++; if (r.score[0] === r.score[1]) dr++; });
      closeMatchday(w, d.setups.map((x, i) => ({ id: x.id, report: reps[i]! })));
      const turns = allTurns(w); landGround(w, await runAll<Turn, Held>(import.meta.url, 'train', turns), turns);
      if ((w.state as string) === 'sacked') { console.log(`sacked on matchday ${w.md}`); w.state = w.md >= w.calendar.length ? 'seasonEnd' : 'playing'; w.board.confidence = 50; }
    }
    const sum = summarise(w);
    console.log(`\nSeason ${w.season}: ${n} matches, ${(goals / n).toFixed(2)} goals, home ${(100 * hw / n).toFixed(0)}% draw ${(100 * dr / n).toFixed(0)}%, ${((performance.now() - t0) / 1000).toFixed(0)}s`);
    for (const div of [0, 1] as const) console.log(table(w, div).map((r, i) => `${String(i + 1).padStart(2)} ${clubOf(w, r.id).name.padEnd(20)} ${String(r.pts).padStart(3)} ${String(r.gd).padStart(4)}  L${(levelOf(w, clubOf(w, r.id)) * 100).toFixed(1)}  £${(clubOf(w, r.id).cash / 1000).toFixed(1)}m wages ${wageBill(w, clubOf(w, r.id))}  ${clubOf(w, r.id).boss.school} ${clubOf(w, r.id).tactic.name}`).join('\n'), '\n');
    console.log('cup', sum.cup, 'scorer', sum.scorer.join(' '), 'best', sum.player.join(' '), 'me', JSON.stringify(sum.mine), 'conf', w.board.confidence.toFixed(0));
    const all = Object.values(w.players).map((p) => ({ p, t: seasonTotal(p, w.season) }));
    console.log('scorers', all.sort((a, b) => b.t.goals - a.t.goals).slice(0, 8).map((x) => `${x.p.last} ${x.t.goals}(${x.t.xg}) in ${x.t.apps}`).join(', '));
    console.log('ratings', all.filter((x) => x.t.apps > 15).sort((a, b) => b.t.rating - a.t.rating).slice(0, 8).map((x) => `${x.p.last} ${x.p.pos[0]} ${x.t.rating}`).join(', '), 'mean', (all.filter((x) => x.t.apps > 15).reduce((a, x) => a + x.t.rating, 0) / all.filter((x) => x.t.apps > 15).length).toFixed(2));
    const norms = normsOf(Object.values(w.players));
    const mine = clubOf(w, w.me);
    for (const p of squadOf(w, mine).slice(0, 14)) console.log(`  ${p.last.padEnd(14)} ${p.pos[0]} ${p.age} ${(rate(p) * 100).toFixed(0)}/${(p.ceiling * 100).toFixed(0)} ${title(p, norms).padEnd(28)} ${readings(p, norms).slice(0, 3).map((r) => r.text).join('; ')}  [hab ${p.habits.map((h) => h.toFixed(1)).join(' ')}] c${p.content.toFixed(2)} m${p.morale.toFixed(2)}`);
    console.log(w.inbox.slice(0, 14).map((m) => `  - ${m.title}: ${m.body}`).join('\n'));
    const text = JSON.stringify(w);
    console.log('save bytes', text.length, 'inbox', w.inbox.length, 'injured', Object.values(w.players).filter((p) => p.injury > 0).length);
    if (process.argv[4] && s === seasons - 1) writeFileSync(process.argv[4], text);
    const pro = w.clubs.flatMap((c) => squadOf(w, c)).filter((p) => seasonTotal(p, w.season).apps > 10);
    console.log('habits, regulars, mean (spread):', HABITS.map((h, i) => { const xs = pro.map((p) => p.habits[i]!), m = xs.reduce((a, b) => a + b, 0) / xs.length; return `${h} ${m.toFixed(2)} (${Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length).toFixed(2)})`; }).join(', '));
    nextSeason(w);
    console.log('levels', lv(0), '|', lv(1));
  }
}
