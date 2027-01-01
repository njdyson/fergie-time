import { expect, it } from 'vitest';
import { clubOf, squadOf } from '../brains.ts';
import { moodOf } from '../mood.ts';
import { lineOf } from '../week.ts';
import { createWorld, landFriendlies, takeCharge } from '../world.ts';

it('puts how a player feels in words, and knows whether minutes are the reason', () => {
  const w = createWorld('mood', 'Tester'); landFriendlies(w, []); takeCharge(w, w.clubs[20]!.id);
  const p = squadOf(w, clubOf(w, w.me))[0]!; p.contract = 1; p.content = 0.3;
  expect(moodOf(w, p).head).toBe('He is not happy at the club');
  w.fixtures.filter((f) => f.home === w.me || f.away === w.me).slice(0, 5).forEach((f) => { f.score = [0, 0]; });
  expect(moodOf(w, p).head).toBe('He wants more first team football'); expect(moodOf(w, p).say[0]).toContain('not played in any of our 5 matches');
  Object.assign(lineOf(p, w.season, w.me), { apps: 5, mins: 450 });
  expect(moodOf(w, p).head).toBe('He is not happy at the club'); expect(moodOf(w, p).say.join(' ')).toContain('100% of the minutes'); expect(moodOf(w, p).say.join(' ')).toContain('ends this summer');
  p.content = 0.8; expect(moodOf(w, p).tone).toBe('good'); p.unhappy = true; expect(moodOf(w, p).head).toBe('He wants to leave');
});
