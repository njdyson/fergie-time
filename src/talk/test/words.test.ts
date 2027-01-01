import { describe, expect, it } from 'vitest';
import type { Answer, Ask, Model } from '../model.ts';
import { askFor, onFollowed, onLife, onMessage, onPlayer, onSpotKicks, tidy, whoSpeaks, whoWrites, write, type Piece } from '../words.ts';
import { clubOf, squadOf } from '../../world/brains.ts';
import { remember } from '../../world/minds.ts';
import { askCoach, reportOn } from '../../world/coaching.ts';
import { news } from '../../world/news.ts';
import { SKILL_KEYS } from '../../world/player.ts';
import { coachOf } from '../../world/staff.ts';
import { createWorld, takeCharge } from '../../world/world.ts';

const w = createWorld('words', 'Tester'); takeCharge(w, w.clubs[4]!.id);
const x: Piece = { kind: 'k', task: 'A word.', plain: ['Smith is quick.'], must: ['Smith'] };
const model = (...said: string[]): Model & { asked: Ask[] } => { const asked: Ask[] = []; return { asked, check: async () => undefined, ask: async (a): Promise<Answer> => { asked.push({ ...a, turns: [...a.turns] }); return { text: said.shift() ?? '', calls: [], end: 'done' }; } }; };

describe('what the staff write', () => {
  it('takes plain words, and nothing with a figure in it or somebody missing', () => {
    expect(tidy('**Smith** is quick — very quick.\n\nI like him.', x)).toEqual(['Smith is quick, very quick.', 'I like him.']);
    expect(tidy('"Smith is quick."', x)).toEqual(['Smith is quick.']);
    for (const bad of ['', 'Smith won 7 of his tackles.', 'He is quick.', `Smith ${'is quick '.repeat(200)}`]) expect(typeof tidy(bad, x)).toBe('string');
  });
  it('gets one more go, then gives up', async () => {
    const m = model('Smith got 9 out of 10.', 'Smith can run.');
    expect(await write(m, 's', x, ['Before.'])).toEqual(['Smith can run.']);
    expect(m.asked[0]!.turns).toHaveLength(1); expect(m.asked[1]!.turns).toHaveLength(3); expect(JSON.stringify(m.asked[0]!.turns)).toContain('Before.');
    await expect(write(model('1', '2', 'Smith.'), 's', x, [])).rejects.toThrow();
  });
  it('keeps everybody who is named in a message', () => {
    const [a, b] = squadOf(w, clubOf(w, w.me));
    news(w, 'youth', 'This year', `${a!.last} and ${b!.last} are in.`, { from: coachOf(w).id });
    expect(onMessage(w, w.inbox[0]!).must).toEqual(expect.arrayContaining([a!.last, b!.last]));
  });
  it('lets a player speak for himself, from what happened and how he took it', () => {
    const p = squadOf(w, clubOf(w, w.me))[3]!; remember(w, p, 'first', { x: 'Somebody Town' });
    const x = onLife(w, p), told = askFor(x, []) + whoSpeaks(w, p);
    expect(x.plain.join(' ')).toContain('first goal'); expect(x.more!.join(' ')).toContain('against Somebody Town'); expect(told).toContain(`You are ${p.first} ${p.last}`); expect(told).not.toMatch(/undefined|0\.\d/);
  });
  it('gives the coach facts and one point to make, never the built-in lines, and not the same point for everybody', () => {
    const men = squadOf(w, clubOf(w, w.me)).filter((p) => p.pos[0] !== 'GK'), c = coachOf(w);
    askCoach(w, men[0]!.id);
    w.training!.due = []; for (const [i, p] of men.entries()) { w.training!.asked[p.id] = w.md; w.training!.men[p.id] = { rounds: 1, t: Object.fromEntries(['quick', 'lasts', 'pass', 'cross', 'shoot', 'beat', 'tackle'].map((k, j) => [k, { n: 200, ok: 90, v: 0.5 + 0.3 * Math.sin(i * (j + 2)) }])) }; }
    const xs = men.map((p) => onPlayer(w, p, reportOn(w, p)!));
    for (const x of xs) { const t = askFor(x, [], 'I like him.'); expect(x.facts!.length).toBeGreaterThan(5); expect(t).toContain('last time'); expect(t).not.toMatch(/undefined|NaN/); for (const l of x.plain) expect(t).not.toContain(l); }
    expect(new Set(xs.map((x) => x.lead)).size).toBeGreaterThan(5); expect(new Set(xs.map((x) => x.shape)).size).toBeGreaterThan(3);
    expect(onPlayer(w, men[0]!, reportOn(w, men[0]!)!)).toEqual(xs[0]); expect(whoWrites(w, c)).toContain('What you believe');
  });
  it('will not let him open the same way twice', async () => {
    const m = model('Smith is quick and strong.', 'Play Smith.');
    expect(await write(m, 's', x, ['Smith is quick, for a start.'])).toEqual(['Play Smith.']); expect(m.asked).toHaveLength(2);
  });
  it('is never given a true rating', () => {
    const p = w.players[w.clubs.find((c) => c.id !== w.me)!.squad[3]!]!, all = (): string => [whoWrites(w, coachOf(w)), askFor(onFollowed(w, p, true), []), askFor(onSpotKicks(w), [])].join('\n'), before = all();
    p.ceiling = 0.99; for (const k of SKILL_KEYS) p.skills[k] = 0.97;
    expect(all()).toBe(before); expect(before).not.toMatch(/undefined|NaN|—/);
  });
});
