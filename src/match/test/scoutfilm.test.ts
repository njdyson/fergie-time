import { describe, expect, it } from 'vitest';
import { createWorld, takeCharge } from '../../world/world.ts';
import { openMatchday } from '../../world/week.ts';
import { runMatch } from '../../world/run.ts';
import { openReel } from '../film.ts';
import { filmMatch } from '../scoutfilm.ts';

describe('scouts with a camera', () => {
  it('films a man without changing the match, and keeps it small', () => {
    const w = createWorld('film', 'Lab'); takeCharge(w, w.clubs[0]!.id);
    const day = openMatchday(w), s = day.setups.find((x) => x.id !== day.mine?.id)!.setup, kit = { body: '#fff', trim: '#000', ink: '#000' };
    const men = [s.home.xi[0]!.id, s.home.xi[7]!.id, s.away.xi[9]!.id, 'nobody'], f = filmMatch(s, men, [kit, kit], 1);
    expect(f.report).toEqual(runMatch(s));
    expect(f.footage.length).toBeGreaterThan(0); expect(f.footage.map((x) => x.who)).not.toContain('nobody');
    for (const x of f.footage) for (const p of openReel(x.data).passages) {
      expect(p.focus).toBe(x.who); expect(p.caption).toBeTruthy(); expect(typeof p.good).toBe('boolean');
      expect(p.men[0]!.who.some((m) => m[2] === x.who)).toBe(true);
      expect(p.b - p.a).toBeLessThan(230);
    }
  }, 30_000);
});
