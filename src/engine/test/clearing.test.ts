import { expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { createMatch } from '../match.ts';
import { clearing, CY, GOAL_HALF, H, W } from '../pitch.ts';

it('a man running back at his own goal puts it out, and never up the pitch or into his own net', () => {
  const S = createMatch(labMatch('clear', labTeam('ca', 0.62), labTeam('cb', 0.62))), p = S.P[2]!, own = S.dir[p.side] > 0 ? 0 : W, up = S.dir[p.side];
  for (const deep of [3, 8, 14, 22]) for (let y = 6; y <= H - 6; y += 4) {
    S.ball.x = own + up * deep; S.ball.y = y; p.x = S.ball.x; p.y = y;
    // he is facing his own goal, and would love to put it forty metres the other way
    p.face = Math.atan2(0, -up);
    const a = clearing(S, p, Math.atan2(0, up)), c = Math.cos(a);
    expect(c * up).toBeLessThan(0.95);
    if (c * up < 0) expect(Math.abs(y + Math.tan(a) * (own - p.x) - CY)).toBeGreaterThan(GOAL_HALF);
    // with the play in front of him he puts it where he likes
    p.face = Math.atan2(0, up); expect(clearing(S, p, 0.3 + p.face)).toBeCloseTo(0.3 + p.face);
  }
});
