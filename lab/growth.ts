/**
 * npm run lab:growth -- [matchdays]: real matches and real training for every club, then what people tried and how they grew,
 * to set USUAL in growing.ts. Optional file to keep the weeks in, so that setting it again takes no matches.
 */
import { runAll } from './pool.ts';
import type { MatchSetup, SkillKey } from '../src/engine/types.ts';
import type { Report } from '../src/world/report.ts';
import { runMatch } from '../src/world/run.ts';
import { hold, type Held, type Turn } from '../src/world/ground.ts';
import { allTurns, drive, landGround } from '../src/world/growing.ts';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../src/world/world.ts';
import { closeMatchday, openMatchday } from '../src/world/week.ts';
import { squadOf } from '../src/world/brains.ts';
import { isMainThread } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';

export const play = (m: MatchSetup): Report => runMatch(m);
export const train = (t: Turn): Held => hold(t);
export interface Week { pos: string; age: number; drive: number; mins: number; reps: Partial<Record<SkillKey, [number, number]>> }
if (isMainThread) {
  const N = Number(process.argv[2] ?? 3), w = createWorld('growth', 'Lab'), rows: Week[] = [];
  landFriendlies(w, await runAll<MatchSetup, Report>(import.meta.url, 'play', friendlies(w)));
  takeCharge(w, w.clubs[8]!.id); w.settings.autoSubs = true;
  for (let i = 0; i < N; i++) {
    const d = openMatchday(w), t0 = performance.now();
    const reps = await runAll<MatchSetup, Report>(import.meta.url, 'play', d.setups.map((x) => x.setup)), t1 = performance.now();
    closeMatchday(w, d.setups.map((x, k) => ({ id: x.id, report: reps[k]! }))); w.state = 'playing'; w.board.confidence = 60;
    const turns = allTurns(w), before = new Map(Object.values(w.players).map((p) => [p.id, structuredClone(p.did ?? {})]));
    const held = await runAll<Turn, Held>(import.meta.url, 'train', turns), t2 = performance.now();
    const mins = new Map(reps.flatMap((r) => r.lines.map((l) => [l.id, l.mins])));
    for (const h of held) for (const l of h.lessons) for (const k in l.reps) { const b = (before.get(l.id)![k as SkillKey] ??= [0, 0]), r = l.reps[k as SkillKey]!; b[0] += r[0]; b[1] += r[1]; }
    for (const c of w.clubs) for (const p of squadOf(w, c)) if (!p.injury) rows.push({ pos: p.pos[0]!, age: p.age, drive: drive(c, p), mins: mins.get(p.id) ?? 0, reps: before.get(p.id)! });
    console.log(`matchday ${w.md}, ${w.ground!.days} days: matches ${((t1 - t0) / 1000).toFixed(1)}s, ${turns.length} drills ${((t2 - t1) / 1000).toFixed(1)}s`);
    const sq = Object.values(w.players).map((p) => ({ p, was: { ...p.skills }, hab: [...p.habits] }));
    landGround(w, held, turns);
    const hab = sq.flatMap(({ p, hab }) => p.habits.map((h, j) => Math.abs(h - hab[j]!)));
    console.log('  mean habit move', (hab.reduce((a, b) => a + b, 0) / hab.length).toFixed(5), 'copied', w.session?.copied.length, 'session bytes', JSON.stringify(w.session).length, JSON.stringify(w.session!.tally.slice(0, 6)));
  }
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(rows));
}
