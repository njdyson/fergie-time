import { describe, expect, it } from 'vitest';
import { createMatch, step } from '../match.ts';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import type { MatchState } from '../types.ts';

/** A match some minutes in, with the ball in open play. */
function going(seed: string): MatchState {
  const S = createMatch(labMatch(seed, labTeam(seed + 'a', 0.6), labTeam(seed + 'b', 0.6)));
  while (S.tick < 1200 || S.phase !== 'play') step(S);
  return S;
}

/** Leave a shot lying still just short of a goal line, where nobody kicked it in. */
function dead(S: MatchState, x: number, y: number): void {
  const b = S.ball, shooter = S.P.findIndex((p) => p.side === 0 && p.pos === 'ST');
  Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0, curl: 0, own: -1, hands: 0, kind: 'shot', last: shooter, lastSide: 0, kicker: shooter, kickedAt: S.tick, target: -1, sp: -1 });
  S.path.n = 0;
}

describe('the ball never gets stuck', () => {
  it('a shot that stops before the line is anybody\'s ball', () => {
    for (let i = 0; i < 6; i++) {
      const S = going('stop' + i);
      dead(S, i % 2 ? 0.05 : 104.9, 30 + i * 1.5);
      const { x, y } = S.ball;
      for (let t = 0; t < 200 && S.phase === 'play' && Math.hypot(S.ball.x - x, S.ball.y - y) < 2; t++) step(S);
      expect(S.phase !== 'play' || Math.hypot(S.ball.x - x, S.ball.y - y) >= 2, `match ${i}`).toBe(true);
    }
  });

  it('the referee steps in if it ever does', () => {
    for (const x of [3, 50]) {
      const S = going('ref' + x);
      let t = 0;
      for (; t < 400 && S.phase === 'play'; t++) { dead(S, x, 30); step(S); }
      expect(S.phase).toBe('dead');
      expect(t).toBeGreaterThan(250);
      expect(t).toBeLessThan(320);
      for (let k = 0; k < 600 && S.phase !== 'play'; k++) step(S);
      expect(S.phase).toBe('play');
    }
  });
});
