import { describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { card } from '../../engine/rules.ts';
import type { MatchState } from '../../engine/types.ts';
import { applyOp, LiveMatch, type Sample } from '../live.ts';
import { standing } from '../standing.ts';

const start = (): { S: MatchState; look: () => Array<string | null> } => {
  const l = new LiveMatch(labMatch('off', labTeam('la', 0.62, '4-3-3'), labTeam('lb', 0.62, '4-4-2'))) as unknown as { S: MatchState; sample: () => Sample };
  return { S: l.S, look: () => standing(l.sample(), 1).map((m) => m?.id ?? null) };
};

describe('who stands where', () => {
  it('leaves a gap where a man was sent off', () => {
    const { S, look } = start(), was = look(); card(S, S.P[20]!, 'foul', true);
    expect(look()).toEqual(was.map((id, i) => (i === 9 ? null : id)));
  });
  it('puts whoever takes the gloves in goal, and follows him when he is moved again', () => {
    const { S, look } = start(), was = look(); card(S, S.P[11]!, 'foul', true);
    const now = look(), gap = now.indexOf(null); expect(gap).toBeGreaterThan(0); expect(now[0]).toBe(was[gap]);
    // he changes places with another man
    const t = structuredClone(S.teams[1].tactic), k = gap === 5 ? 6 : 5; [t.slots[0], t.slots[k]] = [t.slots[k]!, t.slots[0]!];
    applyOp(S, { kind: 'tactic', side: 1, tactic: t });
    expect(look()).toEqual(now); expect(S.P.find((p) => p.id === now[k])!.pos).toBe('GK'); expect(S.P.find((p) => p.id === now[0])!.pos).not.toBe('GK');
  });
});
