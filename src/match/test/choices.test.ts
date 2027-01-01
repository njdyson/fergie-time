import { expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { choicesOf } from '../choices.ts';
import { openReel, packReel, wholeMatch, passages } from '../film.ts';
import { LiveMatch } from '../live.ts';
import { Tape } from '../tape.ts';
import { commentate } from '../words.ts';

it('tells each spell on the ball once, and the same after the film is put away', () => {
  const m = labMatch('c1', labTeam('fa', 0.6, '4-3-3'), labTeam('fb', 0.6, '4-4-2')), tape = new Tape(), out = new LiveMatch(m).play((c) => tape.add(c));
  const p = { tape, words: commentate(tape.events, m, out.half, out.report.flow, out.report), half: out.half, ticks: out.ticks }, whole = wholeMatch(p), kit = { body: '#e23b4a', trim: '#ffffff', ink: '#ffffff' };
  const back = openReel(packReel({ half: p.half, kits: [kit, kit], seed: 7, passages: passages(p, 'extended'), whole }));
  let n = 0;
  for (let i = 0; i < 22; i++) {
    const cs = choicesOf(whole, i); n += cs.length;
    expect(choicesOf(back.whole!, i)).toEqual(cs);
    for (const [k, c] of cs.entries()) {
      // in words: the odds are on the pitch
      expect([c.did, ...c.over].join()).not.toMatch(/\d|undefined/);
      expect(c.over).not.toContain(c.did);
      expect(tape.thoughtAt(c.t)?.t).toBe(c.t);
      if (k) expect(c.t).toBeGreaterThan(cs[k - 1]!.t);
    }
  }
  expect(n).toBeGreaterThan(300); expect(n).toBeLessThan(tape.thoughts.length);
});
