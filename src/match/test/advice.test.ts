import { describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import type { Staff } from '../../world/staff.ts';
import { figures, headOps, imagine, judge, speak, worth, type Plan, type Scene } from '../advice.ts';
import { glimpse, type Glimpse } from '../live.ts';

const man = (x: Partial<Staff> = {}): Staff => ({ id: 's', job: 'assistant', first: 'Joe', last: 'Bell', name: 'J. Bell', nation: 'ENG', age: 50, since: 1, look: 1, face: 0, manner: 'blunt', bold: 0.5, eye: 0.5, ...x });
const plans: Plan[] = [{ key: 'now', name: 'Stay as we are', dir: 0, tactic: null }, { key: 'go', name: 'Go for it', dir: 1, tactic: null }, { key: 'shut', name: 'Shut the door', dir: -1, tactic: null }];
const scene = (x: Partial<Scene> = {}): Scene => ({ side: 0, score: [0, 0], knockout: false, minute: 0, ours: ['a', 'b'], theirs: ['x', 'y'], squad: ['a', 'b', 'c'], names: { a: 'Ames', b: 'Boon', x: 'Xander', y: 'Yates' }, ...x });
/** twenty evenings with these chances, give or take the same luck for every plan */
const nights = (us: number, them: number, legs = 0.7): Glimpse[] => Array.from({ length: 20 }, (_, i) => { const l = ((i * 7) % 20) / 20 - 0.475, u = us + l * 0.6 + (i % 3) * 0.05; return { score: [0, 0], xg: [u, them - l * 0.4], by: { a: u * 0.8, b: u * 0.2, x: them * 0.5, y: them * 0.5 }, legs: { a: legs, b: 0.8 } }; });

describe('advice', () => {
  it('values a match by its chances and the score so far', () => {
    expect(worth(0, 1.4, 1.4, false)).toBeGreaterThan(1.2); expect(worth(0, 1.4, 1.4, false)).toBeLessThan(1.5);
    expect(worth(0, 1.4, 1.4, true)).toBeCloseTo(1.5, 2);
    expect(worth(2, 0.1, 0.1, false)).toBeGreaterThan(2.9);
    expect(worth(-1, 0.5, 0.2, false)).toBeLessThan(worth(0, 0.5, 0.2, false));
  });

  it('backs a plan that is plainly better, and says why', () => {
    const seen = [nights(1, 1.5), nights(2.2, 1.5), nights(0.6, 1.5)], v = judge(plans, seen, scene(), man()), sp = speak(v, plans, scene(), man(), 0);
    expect(v.pick).toBe(1); expect(v.sure).toBe('clear');
    expect(sp.say).toContain('go for it'); expect(sp.because).toContain('We make more chances.');
    expect(sp.others.map((o) => o.plan)).toEqual([0, 2]);
  });

  it('leaves things alone when nothing is better', () => {
    expect(judge(plans, [nights(1.8, 1), nights(0.9, 1), nights(0.8, 1)], scene(), man())).toMatchObject({ pick: 0, sure: 'clear' });
    expect(judge(plans, [nights(1.4, 1.4), nights(1.4, 1.4), nights(1.4, 1.4)], scene(), man())).toMatchObject({ pick: 0, sure: 'even' });
  });

  it('changes its mind with the score', () => {
    const seen = [nights(0.6, 0.6), nights(1.5, 1.5), nights(0.3, 0.15)];
    expect(judge(plans, seen, scene({ score: [0, 1] }), man()).pick).toBe(1);
    expect(judge(plans, seen, scene({ score: [1, 0] }), man()).pick).toBe(2);
    // the same evening from the other dugout
    expect(judge(plans, seen.map((gs) => gs.map((g) => ({ ...g, xg: [g.xg[1], g.xg[0]] as [number, number] }))), scene({ side: 1, score: [0, 1] }), man()).pick).toBe(2);
  });

  it('names tired men and dangerous ones only when it saw them', () => {
    const v = judge(plans, [nights(1.4, 1.4, 0.4), nights(1, 1.4), nights(1, 1.4)], scene(), man());
    expect(v.spent).toEqual(['a']); expect(v.hero).toBe('a'); expect(v.danger).toBeNull();
    const said = speak(v, plans, scene(), man(), 0).because.join(' ');
    expect(said).toContain('Ames will not have much left'); expect(said).not.toContain('Xander');
  });

  it('shows figures that bear out what he says', () => {
    const seen = [nights(1, 1.5), nights(2.2, 1.5), nights(0.6, 1.5)], v = judge(plans, seen, scene(), man()), f = figures(seen, scene(), v.pick), [now, go] = f.plans;
    for (const p of f.plans) { expect(p.win + p.level + p.lose).toBeCloseTo(1, 6); expect(p.matches).toBe(20); }
    expect(3 * go!.win + go!.level).toBeCloseTo(v.hope, 6);
    expect(go!.gain).toBeCloseTo(3 * go!.win + go!.level - 3 * now!.win - now!.level, 6); expect(go!.gain).toBeGreaterThan(go!.give);
    expect(f.ours[0]).toMatchObject({ id: 'a' }); expect(f.ours[0]!.legs).toBeCloseTo(0.7, 6);
    expect(f.ours.reduce((n, p) => n + p.xg, 0)).toBeCloseTo(go!.made, 6); expect(f.theirs.map((p) => p.id).sort()).toEqual(['x', 'y']);
    // a substitute who gets the chances is listed, and nobody on the pitch is given the credit
    const sub = seen.map((gs) => gs.map((g) => ({ ...g, by: { a: g.xg[0] * 0.2, c: g.xg[0] * 0.8, x: g.xg[1] } })));
    expect(judge(plans, sub, scene(), man()).hero).toBeNull(); expect(figures(sub, scene(), 1).ours[0]).toMatchObject({ id: 'c', legs: null });
    // two down with little to play for
    expect(figures(seen, scene({ score: [0, 2] }), 0).plans[0]!.lose).toBeGreaterThan(0.8);
  });

  it('has something to say in every voice, with no gaps in it', () => {
    for (const manner of ['warm', 'blunt', 'dry', 'keen'] as const) for (const sure of ['clear', 'lean', 'even'] as const) for (const pick of [0, 1]) for (const turn of [0, 1]) {
      const sp = speak({ pick, rival: 1, sure, hope: 1.4, change: plans.map(() => ({ made: 1, allowed: -1, legs: -1 })), spent: [], danger: 'x', hero: null }, plans, scene({ minute: 60 }), man({ manner }), turn);
      for (const t of [sp.say, ...sp.because, ...sp.others.map((o) => o.text)]) expect(t).toMatch(/^[A-Z][^{}]*[.!]$/);
      if (pick) expect(sp.say).toContain('go for it');
    }
  });

  it('thinks with the real engine, the same way every time', async () => {
    const h = labTeam('ah', 0.62, '4-3-3', {}, false), a = labTeam('aa', 0.62, '4-4-2'), m = labMatch('adv', h, a);
    const g = glimpse(m, 'head-0', headOps(0, null));
    expect(glimpse(m, 'head-0', headOps(0, null))).toEqual(g);
    expect(Object.values(g.by).reduce((x, y) => x + y, 0)).toBeCloseTo(g.xg[0] + g.xg[1], 1);
    for (const p of h.xi) expect(g.legs[p.id] ?? 0.5).toBeGreaterThan(0);
    let n = 0;
    const seen = await imagine(plans, async () => { n++; return g; }, scene(), man({ eye: 1 }));
    expect(seen.map((x) => x.length).sort((x, y) => x - y)).toEqual([6, 30, 30]); expect(n).toBe(66);
  });
});

describe('thinking harder about the best idea', () => {
  it('goes only by the evenings since, because the first few are why he chose it', () => {
    // it shone on the six evenings that got it noticed, and did nothing on the twenty after
    const now = [...nights(1.4, 1.4).slice(0, 6), ...nights(1.4, 1.4)], go = [...nights(3, 1.4).slice(0, 6), ...nights(1.4, 1.4)], seen = [now, go, nights(1, 1.4).slice(0, 6)];
    const v = judge(plans, seen, scene(), man());
    expect(v).toMatchObject({ pick: 0, rival: 1 });
    expect(figures(seen, scene(), v.pick).plans[1]!.gain).toBeCloseTo(0, 5);
    expect(judge(plans, [now, [...nights(1.4, 1.4).slice(0, 6), ...nights(2.6, 1.4)], seen[2]!], scene(), man()).pick).toBe(1);
  });
});
