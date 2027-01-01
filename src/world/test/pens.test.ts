import { describe, expect, it } from 'vitest';
import { createMatch } from '../../engine/match.ts';
import { claims } from '../../engine/rules.ts';
import { clubOf, setupFor, squadOf } from '../brains.ts';
import { hold } from '../ground.ts';
import { allTurns, landGround } from '../growing.ts';
import { likely, onPens, spotKicks } from '../pens.ts';
import type { World } from '../types.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

const fresh = (): World => { const w = createWorld('pens', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[20]!.id); return w; };
const session = (w: World, md: number): void => { for (const p of squadOf(w, clubOf(w, w.me))) { p.energy = 1; p.injury = 0; } w.ground = { season: w.season, md, days: 2, mine: [{ drill: 'penalties', load: 'normal' }], others: {} }; const t = allTurns(w, 'us'); landGround(w, t.map((x) => hold(x)), t, 'us'); };

describe('penalties in training', () => {
  it('counts what every outfield player scores, centre backs too, and teaches them very little', () => {
    const w = fresh(), sq = spotKicks(w).map((r) => r.p), was = new Map(sq.map((p) => [p.id, { f: p.skills.finishing, n: p.mind.nerve }]));
    expect(onPens(w)[0]).toContain('could not tell you'); session(w, 1);
    expect(spotKicks(w).every((r) => r.n === 20 && r.ok <= 20)).toBe(true); expect(sq.some((p) => p.pos[0] === 'CB')).toBe(true); expect(onPens(w)[0]).toContain('not seen enough');
    for (let k = 2; k <= 6; k++) session(w, k);
    const up = (f: (p: (typeof sq)[number]) => number): number => sq.reduce((s, p) => s + f(p), 0) / sq.length;
    const nerve = up((p) => p.mind.nerve - was.get(p.id)!.n), shot = up((p) => p.skills.finishing - was.get(p.id)!.f);
    expect(nerve).toBeGreaterThan(0); expect(nerve).toBeLessThan(0.005); expect(shot).toBeLessThan(0.005);
    expect(spotKicks(w)[0]!.n).toBe(120); expect(onPens(w)[0]).not.toContain('not seen enough');
  });
  it('gives a likely range that narrows as the kicks add up', () => {
    const [a, b] = likely({ n: 20, ok: 14 }), [c, d] = likely({ n: 200, ok: 140 }); expect(a).toBeLessThan(0.7); expect(b).toBeGreaterThan(0.7); expect(d - c).toBeLessThan((b - a) / 2);
  });
  it('sends out the takers I chose, in my order, and the other side sorts it out for itself', () => {
    const w = fresh(), f = w.fixtures.find((x) => x.home === w.me)!, xi = clubOf(w, w.me).xi, pick = [xi[10]!, xi[2]!]; w.takers = pick;
    const S = createMatch(setupFor(w, f)), order = (s: 0 | 1) => S.P.filter((p) => p.side === s).sort((a, b) => claims(S, b) - claims(S, a));
    expect(order(0).slice(0, 2).map((p) => p.id)).toEqual(pick); expect(S.teams[1].takers).toEqual([]);
    // first choice off the pitch: it falls to the second
    S.P.find((p) => p.id === pick[0])!.off = true; expect(order(0).filter((p) => !p.off)[0]!.id).toBe(pick[1]);
  });
});
