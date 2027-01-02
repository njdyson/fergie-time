import { expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { createMatch, step } from '../match.ts';
import { W } from '../pitch.ts';

const SHAPES = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'];

it('lines up for a kick-off in formation, in its own half, and never as one straight line', () => {
  let seen = 0;
  for (let i = 0; i < 4; i++) {
    const S = createMatch(labMatch(`line${i}`, labTeam(`la${i}`, 0.62, SHAPES[i]), labTeam(`lb${i}`, 0.62, SHAPES[(i + 1) % 4])));
    while (S.phase !== 'end' && S.tick < 80000) {
      const due = S.restart?.kind === 'kickoff';
      step(S); S.events.length = 0;
      if (!due || S.restart) continue;
      seen++;
      for (const side of [0, 1] as const) {
        const men = S.P.filter((p) => p.side === side && !p.off && p.pos !== 'GK'), up = men.map((p) => (S.dir[side] > 0 ? p.x : W - p.x));
        expect(Math.max(...up)).toBeLessThan(W / 2 + 2.5);
        expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(14);
        // no more than half of them level with any one of them
        for (const x of up) expect(up.filter((u) => Math.abs(u - x) < 1.5).length).toBeLessThanOrEqual(6);
        expect(Math.max(...men.map((p) => p.y)) - Math.min(...men.map((p) => p.y))).toBeGreaterThan(30);
      }
    }
  }
  expect(seen).toBeGreaterThan(8);
}, 180_000);

it('sends one man to the ball and not a crowd', () => {
  let both = 0, all = 0, crowds = 0;
  for (let i = 0; i < 8; i++) {
    const S = createMatch(labMatch(`few${i}`, labTeam(`fa${i}`, 0.62, SHAPES[i % 4]), labTeam(`fb${i}`, 0.62, SHAPES[(i + 1) % 4])));
    let run = 0;
    while (S.phase !== 'end' && S.tick < 80000) {
      step(S); S.events.length = 0;
      const b = S.ball;
      if (S.phase !== 'play' || b.own < 0 || b.hands) { run = 0; continue; }
      const has = S.P[b.own]!.side, near = S.P.filter((p) => !p.off && p.side !== has && p.pos !== 'GK' && Math.hypot(p.x - b.x, p.y - b.y) < 5).length;
      all++; if (near >= 3) both++;
      run = near >= 3 && (S.dir[has] > 0 ? W - b.x : b.x) > 25 ? run + 1 : 0;
      if (run === 10) crowds++;
    }
  }
  // over 100 matches it is 5.3% of the time, and a match varies by 0.6 either way
  // it was 8% of the time, and ninety times a match counting loose balls, when two and three of them went at once
  expect(both / all).toBeLessThan(0.06);
  expect(crowds / 8).toBeLessThan(45);
}, 180_000);
