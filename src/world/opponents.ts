/** What we know about a side we are about to play. Only what anybody at the club could tell you. */
import { available, clubOf, prepare, squadOf } from './brains.ts';
import { goesIn, recipeIn } from './plan.ts';
import { opinion, type Player } from './player.ts';
import { scoutsOf } from './staff.ts';
import type { Club, Fixture, World } from './types.ts';

/** Players on both sides who have not forgotten each other. Of mine, only those who could play. */
export function oldScores(w: World, mine: Club, them: Club): Array<{ p: Player; q: Player; v: number }> {
  const out: Array<{ p: Player; q: Player; v: number }> = [];
  for (const p of squadOf(w, mine).filter((x) => available(x) && (mine.xi.includes(x.id) || mine.bench.includes(x.id)))) for (const [id, v] of Object.entries(p.foes ?? {})) { const q = w.players[id]; if (q && them.xi.includes(id) && available(q) && Math.abs(v) > 0.34) out.push({ p, q, v }); }
  return out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
export const dangerMan = (w: World, c: Club): Player => c.xi.map((id) => w.players[id]!).filter((p) => p && available(p) && p.pos[0] !== 'GK').sort((a, b) => threatOf(b) - threatOf(a))[0] ?? squadOf(w, c)[0]!;
const threatOf = (p: Player): number => opinion(p) + (['ST', 'LW', 'RW', 'AM'].includes(p.pos[0]!) ? 0.05 : p.pos[0] === 'CM' ? 0.02 : -0.04) + (p.form.length ? (p.form.reduce((a, b) => a + b, 0) / p.form.length - 6.7) * 0.03 : 0);

/** What training for the match turned up about their plans. A week of it tells us everything, a good scout tells us one thing. */
export function wordOnThem(w: World, f: Fixture): { notes: string[]; worked: boolean } {
  const c = clubOf(w, w.me), home = f.home === w.me, o = clubOf(w, home ? f.away : f.home);
  const keen = w.session?.week?.some((d) => goesIn(recipeIn(d), d.load, 'game') >= 8) ? 9 : Math.max(0, ...scoutsOf(w).map((s) => s.eye)) > 0.65 ? 1 : 0;
  return { notes: prepare(w, o, c, !home).notes.slice(0, keen), worked: keen > 0 };
}
