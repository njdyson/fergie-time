import { describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { HABITS, type Side } from '../../engine/types.ts';
import { runMatch } from '../../world/run.ts';
import { MANNERS } from '../../world/staff.ts';
import type { GoalNote, Report } from '../../world/report.ts';
import { kindOf, notice, put } from '../review.ts';

const goal = (min: number, side: Side): GoalNote => ({ min, label: String(min), side, id: 'x', name: 'X', assist: '', own: false, pen: false, header: false, xg: 0.3, t: min * 600 });
const bare = (goals: GoalNote[], xg: [number, number] = [1.2, 1.2], more: Partial<Report> = {}): Report => ({ score: [goals.filter((g) => g.side === 0).length, goals.filter((g) => g.side === 1).length], pens: null, kicks: [], xg, poss: [50, 50], goals, shots: [], moments: [], lines: [], links: [], flow: new Array<number>(90).fill(0), motm: '', added: [0, 0], ticks: 54000, ...more });
const keys = (r: Report, us: Side = 0): string[] => notice(r, us, null).map((f) => f.key);

describe('the assistant after a match', () => {
  it('reads the result from the score and the chances together', () => {
    expect(kindOf(bare([goal(10, 0)], [0.5, 1.8]), 0)).toBe('stolen');
    expect(kindOf(bare([goal(10, 0)], [0.5, 1.8]), 1)).toBe('robbed');
    expect(kindOf(bare([goal(10, 1), goal(20, 1)], [1.5, 1.4]), 0)).toBe('clinical');
    expect(kindOf(bare([1, 2, 3, 4].map((m) => goal(m * 20, 1)), [0.9, 1.8]), 0)).toBe('beaten');
    expect(kindOf(bare([], [1, 1], { pens: [3, 4] }), 1)).toBe('shootWin');
  });

  it('tells the story of the goals as it happened', () => {
    expect(keys(bare([goal(10, 1), goal(40, 0), goal(88, 0)]))).toContain('lateWin');
    // a late one that changed nothing is not what settled it
    expect(keys(bare([goal(10, 0), goal(40, 0), goal(88, 1)])).some((k) => k.startsWith('late'))).toBe(false);
    expect(keys(bare([goal(10, 0), goal(30, 0), goal(60, 1), goal(80, 1)]))).toContain('threwAway');
    expect(notice(bare([goal(45, 1), goal(55, 1), goal(59, 1)]), 0, null).find((f) => f.key === 'quickTheirs')?.n).toBe(4);
    expect(keys(bare([], [1, 1], { flow: [...new Array<number>(45).fill(0.1), ...new Array<number>(45).fill(-0.1)] }), 1)).toContain('grew');
  });

  it('has words for everything he notices, naming only men who played, whatever he is like', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const r = runMatch(labMatch(`rv${i}`, labTeam(`ra${i}`, 0.5 + 0.1 * i), labTeam(`rb${i}`, 0.6, '4-3-3')));
      for (const us of [0, 1] as Side[]) {
        const ls = r.lines.filter((l) => l.side === us), foe = r.lines.find((l) => l.side !== us)!, facts = notice(r, us, { habits: HABITS.slice(i, i + 2).map((habit, k) => ({ id: ls[k]!.id, habit, more: k === 0 })), duels: [{ id: ls[4]!.id, foe: foe.id, hard: i % 2 === 0 }] });
        for (const f of facts) seen.add(f.key);
        for (const manner of MANNERS) for (let turn = 0; turn < 12; turn++) {
          const said = put(facts, { manner }, turn).flat();
          expect(said).toHaveLength(facts.length);
          for (const x of said) {
            for (const [, id] of `${x.text} ${x.about} ${x.figure}`.matchAll(/\{([^}]*)\}/g)) expect(r.lines.some((l) => l.id === id), x.text).toBe(true);
            // the figures stay under the fold, and staff do not talk in numbers
            expect(x.text).not.toMatch(/\d|undefined|—/.test(x.text.replace(/\{[^}]*\}/g, '')) ? /./ : /^$/);
            expect(x.figure).not.toMatch(/undefined|NaN/);
          }
        }
        expect(new Set(Array.from({ length: 12 }, (_, t) => put(facts, { manner: 'dry' }, t)[0]![0]!.text)).size).toBeGreaterThan(1);
      }
    }
    expect(seen.size).toBeGreaterThan(12);
  });
});
