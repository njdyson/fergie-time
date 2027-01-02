import { beforeAll, describe, expect, it } from 'vitest';
import { available, clubOf, selectSide, setupFor } from '../../world/brains.ts';
import { HABITS } from '../../engine/types.ts';
import { keepNumbers, turnPage } from '../../world/numbers.ts';
import { dangerMan } from '../../world/opponents.ts';
import { inWords, rivalReport, watches } from '../../world/rivals.ts';
import { runMatch } from '../../world/run.ts';
import { noteDown } from '../../world/seen.ts';
import { scoutsOf } from '../../world/staff.ts';
import type { Fixture, World } from '../../world/types.ts';
import { createWorld, takeCharge } from '../../world/world.ts';
import { askFor, onRival } from '../words.ts';
import { scouted } from '../assistant.ts';
import { scoutDesk } from '../scout.ts';

let w: World, next: Fixture;
/** One round of one division, counted as if it had been played ten times over. */
beforeAll(() => {
  w = createWorld('rivals', 'Tester'); takeCharge(w, w.clubs.find((c) => c.div === 1)!.id);
  for (const c of w.clubs) selectSide(w, c);
  const day = w.fixtures.filter((f) => f.comp === 'l1' && f.round === w.fixtures.find((x) => x.comp === 'l1')!.round);
  for (const f of day) { const r = runMatch(setupFor(w, f)); for (let md = 0; md < 10; md++) { keepNumbers(w, { ...f, md }, r); for (const l of r.lines) noteDown(w.players[l.id]!, l); } }
  next = w.fixtures.find((f) => f.comp === 'l1' && !day.includes(f) && f.home === w.me)!;
}, 60_000);

describe('the scout on the side we play next', () => {
  it('can be asked about them in the drawer', () => {
    const md = w.md; w.md = next.md;
    const said = scoutDesk(w, scoutsOf(w)[1]!, 'x', { r: null, heard: () => undefined, off: () => undefined, back: () => undefined, watch: () => undefined }).use('next_opponent', {});
    expect(said).toContain(clubOf(w, next.away).name); expect(said).toMatch(/Report by our scout/); w.md = md;
  });
  it('says how they play, who to watch and where to hurt them, with a figure behind everything', () => {
    const all = w.fixtures.filter((f) => f.comp === 'l1' && f.home === w.me).map((f) => rivalReport(w, f)!);
    for (const r of all) for (const x of r.found) { expect(inWords(w, x)).not.toMatch(/\d|undefined|NaN/); expect(x.figs.length).toBeGreaterThan(0); for (const g of x.figs) expect(g.them).not.toMatch(/NaN|undefined/); if (x.who) expect(clubOf(w, r.club).squad).toContain(x.who); if (x.meets) { expect(clubOf(w, w.me).xi).toContain(x.meets); expect(available(w.players[x.meets]!)).toBe(true); } }
    for (const k of ['plays', 'watch', 'hurt']) expect(all.some((r) => r.found.some((x) => x.part === k))).toBe(true);
    for (const r of all) expect(new Set(r.found.filter((x) => x.who).map((x) => x.who)).size).toBe(r.found.filter((x) => x.who).length);
  });
  it('goes by what they did: neither their ability nor their manager\'s orders change a word', () => {
    const read = (): string => JSON.stringify([rivalReport(w, next)!.found, scouted(w, next), askFor(onRival(w, rivalReport(w, next)!), [])]), before = read(), kept = structuredClone([w.players, w.clubs]) as [World['players'], World['clubs']];
    for (const p of Object.values(w.players)) { for (const k in p.skills) p.skills[k as 'pace'] = 0.5; for (const k in p.mind) p.mind[k as 'risk'] = 0.5; p.ceiling = 0.5; p.habits = HABITS.map(() => 0); }
    for (const c of w.clubs) for (const k of ['line', 'press', 'direct', 'width', 'tempo', 'mentality', 'compact'] as const) c.tactic[k] = 0.5;
    expect(read()).toBe(before); expect(before).not.toMatch(/undefined|NaN|—/);
    [w.players, w.clubs] = kept;
  });
  it('says who is the better side by the chances made and given away, and only inside a division', () => {
    const ps = w.fixtures.filter((f) => f.comp === 'l1' && f.home === w.me).map((f) => rivalReport(w, f)!), gaps = ps.flatMap((r) => r.found.filter((x) => x.key === 'gap')); expect(gaps.length).toBeGreaterThan(0);
    for (const r of ps) expect(r.found.findIndex((x) => x.key === 'gap')).toBeLessThan(1);
    for (const x of gaps) { const g = x.figs[0]!; expect(Math.sign(Number(g.them) - Number(g.ours))).toBe(Math.sign(x.z)); expect(x.say.includes('better side')).toBe(x.z > 0); }
    const other = w.clubs.find((c) => c.div !== clubOf(w, w.me).div)!; expect(rivalReport(w, { ...next, away: other.id })!.found.some((x) => x.key === 'gap')).toBe(false);
  });
  it('sees more with a better eye, and goes back to last season when he has to', () => {
    expect(watches(0.9)).toBeGreaterThan(watches(0.2));
    const ss = scoutsOf(w), was = ss.map((s) => s.eye); ss.forEach((s) => { s.eye = 0.1; }); const few = rivalReport(w, next)!; ss.forEach((s) => { s.eye = 1; }); const many = rivalReport(w, next)!;
    expect(few.seen).toBe(5); expect(many.seen).toBe(10); for (const t of few.all) expect(Math.abs(t.z)).toBeLessThanOrEqual(Math.abs(many.all.find((x) => x.key === t.key)!.z) + 1e-9);
    ss.forEach((s, i) => { s.eye = was[i]!; });
    const n = structuredClone(w.numbers!); turnPage(w); const old = rivalReport(w, next)!; expect(old.old).toBe(old.seen); expect(old.seen).toBeGreaterThan(0);
    w.numbers = { last: null, now: { ...n.now, games: [] } }; expect(rivalReport(w, next)).toMatchObject({ seen: 0, found: [] }); expect(onRival(w, rivalReport(w, next)!).plain[0]).toContain('not seen them'); w.numbers = n;
  });
  it('is not written when nobody scouts for us', () => { const s = w.staff; w.staff = s!.filter((x) => x.job !== 'scout'); expect(rivalReport(w, next)).toBeNull(); expect(scouted(w, next)).toContain('no scout'); w.staff = s; });
  it('never names a keeper as the man to stop', () => { for (const c of w.clubs) expect(dangerMan(w, c).pos[0]).not.toBe('GK'); });
});
