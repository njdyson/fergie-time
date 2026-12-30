import { describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { runMatch } from '../../world/run.ts';
import { LiveMatch, POS, type Chunk } from '../live.ts';

const setup = () => labMatch('live', labTeam('la', 0.62, '4-3-3'), labTeam('lb', 0.62, '4-4-2'));
const at = (cs: Chunk[], epoch: number, t: number): number[] => {
  const c = cs.find((x) => x.epoch === epoch && t >= x.from && t < x.from + x.n)!;
  const o = (t - c.from) * POS;
  return [...c.pos.subarray(o, o + POS)];
};

describe('live match', () => {
  it('shows the same match the rest of the world would have seen', () => {
    const m = setup(), l = new LiveMatch(structuredClone(m));
    const out = l.play(() => undefined), ref = runMatch(m);
    expect(out.report.score).toEqual(ref.score);
    expect(out.report.xg).toEqual(ref.xg);
    expect(out.ticks).toBe(ref.ticks);
    expect(out.report.flow).toEqual(ref.flow);
  });

  it('rewinds to the tick, changes the future and keeps the past', () => {
    const l = new LiveMatch(setup()), cs: Chunk[] = [];
    const first = l.play((c) => cs.push(c));
    const t = 20345, before = at(cs, 0, t);
    const bench = setup().home.bench;
    l.change(t, [{ kind: 'sub', side: 0, out: setup().home.xi[10]!.id, on: bench.find((b) => b.pos[0] !== 'GK')!.id }]);
    const second = l.play((c) => cs.push(c));
    expect(cs.find((c) => c.epoch === 1)!.from).toBe(t + 1);
    // one tick later nothing can have moved far from where it was
    const after = at(cs, 1, t + 1);
    for (let i = 3; i < POS; i++) expect(Math.abs(after[i]! - before[i]!)).toBeLessThan(120);
    expect(second.report.moments.some((m) => m.kind === 'sub' && m.side === 0 && m.t >= t)).toBe(true);
    expect(second.report.goals.filter((g) => g.t < t)).toEqual(first.report.goals.filter((g) => g.t < t));
  });

  it('forecasts from any moment without disturbing the match', () => {
    const l = new LiveMatch(setup());
    const a = l.play(() => undefined);
    const s = l.stateAt(30000);
    expect(s.tick).toBe(30000);
    const goals = a.report.goals.filter((g) => g.t <= 30000).length;
    expect(s.score[0] + s.score[1]).toBe(goals);
  });
});
