import { expect, it } from 'vitest';
import type { MatchEvent } from '../../engine/types.ts';
import { pickClips } from '../highlights.ts';

const ev = (t: number, kind: MatchEvent['kind'], v = 0): MatchEvent => ({ t, kind, side: 0, id: 'a', to: '', x: 90, y: 34, tx: 0, ty: 0, v, note: '' }) as unknown as MatchEvent;

it('shows a goal that went in off a defender, a keeper or a post', () => {
  for (const off of ['block', 'save', 'post'] as const) {
    const clips = pickClips([ev(1000, 'shot', 0.05), ev(1004, off), ev(1009, 'goal', 0.05)], 5000, 'key');
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ kind: 'goal', tag: 'Goal' });
    expect(clips[0]!.b).toBeGreaterThan(1050);
  }
});
