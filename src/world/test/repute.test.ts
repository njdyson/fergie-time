import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, friendlies, landFriendlies, takeCharge } from '../world.ts';
import { clubOf, squadOf } from '../brains.ts';
import { asking } from '../market.ts';
import { opinion, rate, typical, type Player } from '../player.ts';
import { asJudged, wordOfSeason } from '../repute.ts';
import { BROAD, scoresOf, type Broad } from '../numbers.ts';
import { groupOf } from '../style.ts';
import { runMatch } from '../run.ts';
import type { World } from '../types.ts';

let w: World;
beforeAll(() => { w = createWorld('repute', 'Test'); landFriendlies(w, friendlies(w).map(runMatch)); takeCharge(w, w.clubs[5]!.id); }, 120_000);

describe('what football thinks of a player', () => {
  it('goes by the season he has just had, so a worse player can cost more', () => {
    const c = clubOf(w, w.me), [a, b] = squadOf(w, c).filter((p) => groupOf(p.pos[0]!) === 'ST' || groupOf(p.pos[0]!) === 'W').sort((x, y) => rate(y) - rate(x)) as [Player, Player];
    const line = (goals: number): Player['lines'][number] => ({ season: 1, club: c.id, apps: 30, mins: 2700, goals, assists: 2, xg: 9, shots: 60, passes: 600, passesOk: 480, tackles: 20, takeOns: 40, takeOnsOk: 18, keyPasses: 20, yellows: 1, reds: 0, motm: 1, rating: 6.8, cleanSheets: 0, saves: 0 });
    const was = Object.values(w.players).map((p) => [p, p.fame, p.lines] as const);
    for (const p of Object.values(w.players)) p.lines = [line(7 + (p.look % 5))];
    a.lines = [line(1)]; b.lines = [line(25)];
    a.fame = b.fame = 0.6;
    wordOfSeason(w, 1);
    expect(rate(a)).toBeGreaterThan(rate(b)); expect(opinion(b)).toBeGreaterThan(opinion(a) + 0.03);
    for (const [p, fame, lines] of was) { p.fame = fame; p.lines = lines; }
  });
  it('gives everybody a name from the first day, and it is not his rating', () => {
    const men = w.clubs.flatMap((c) => squadOf(w, c)), gap = men.map((p) => Math.abs(opinion(p) - rate(p)));
    expect(men.every((p) => p.fame !== undefined && p.value > 0)).toBe(true);
    expect(gap.reduce((a, b) => a + b, 0) / gap.length).toBeGreaterThan(0.015);
  });
  it('makes the price a club asks the same whatever he is really like', () => {
    const c = w.clubs.find((x) => x.id !== w.me)!, p = squadOf(w, c)[3]!, was = p.skills, ask = asking(w, c, p);
    p.skills = typical(p.pos[0]!, 0.9); expect(asking(w, c, p)).toBe(ask); p.skills = was;
  });
  it('pictures other clubs\' players from what anybody can see, and nothing else', () => {
    const c = w.clubs.find((x) => x.id !== w.me)!, p = squadOf(w, c)[3]!, was = p.skills, saw = asJudged(w, p).skills;
    p.skills = typical(p.pos[0]!, 0.9); expect(asJudged(w, p).skills).toEqual(saw); p.skills = was;
  });
  it('builds a typical man who rates what was asked', () => { for (const pos of ['GK', 'CB', 'CM', 'ST'] as const) expect(rate({ skills: typical(pos, 0.6), pos: [pos] })).toBeCloseTo(0.6, 2); });
});

describe('overall scores', () => {
  it('have something to say after the friendlies, average about 50, and never use a rating', () => {
    const men = Object.values(w.players), at = men.map((p) => scoresOf(w, p.id)).filter((s) => s !== null);
    expect(at.length).toBeGreaterThan(250); expect(at.every((s) => s.pre)).toBe(true);
    for (const k of Object.keys(BROAD) as Broad[]) { const xs = at.map((s) => s.at[k]).filter((v) => v !== undefined), m = xs.reduce((a, b) => a + b, 0) / xs.length; expect(m, k).toBeGreaterThan(46); expect(m, k).toBeLessThan(54); }
    const keeper = men.find((p) => p.pos[0] === 'GK' && scoresOf(w, p.id))!; expect(Object.keys(scoresOf(w, keeper.id)!.at).sort()).toEqual(['gk', 'pas']);
  });
});
