import { beforeAll, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../../world/brains.ts';
import type { Reading } from '../../world/brief.ts';
import { field, giveBrief, inLimits } from '../../world/scouting.ts';
import { SKILL_KEYS } from '../../world/player.ts';
import { scoutNo } from '../../world/staff.ts';
import type { World } from '../../world/types.ts';
import { createWorld, takeCharge } from '../../world/world.ts';
import { converse } from '../converse.ts';
import type { Answer, Model } from '../model.ts';
import { asNoted, jobOf, noteDown, SCOUT_TOOLS, scoutBrief, scoutDesk, scoutKnows, scoutNow } from '../scout.ts';

let w: World;
beforeAll(() => { w = createWorld('tell', 'Tester'); takeCharge(w, w.clubs[4]!.id); });
const desk = (heard: (r: Reading) => void = () => undefined, r: Reading | null = null, off = (): void => undefined, watch: (id: string) => void = () => undefined) => scoutDesk(w, scoutNo(w, 0), 'text', { r, heard, off, watch });

describe('telling a scout', () => {
  it('turns what he wrote down into a brief', () => {
    const r = noteDown('a right sided full back who is good value', { position: 'right back', good_value: true });
    expect(r).toMatchObject({ group: 'FB', pos: ['RB'], limits: { value: true }, assumed: true }); expect(r.want.length).toBeGreaterThan(0);
    expect(noteDown('', { position: 'striker', qualities: ['air', 'finishes', 'air'], oldest: 27, fee_up_to: 2_500_000, wage_up_to: 20_000, cheap: true, foot: 'both', countries: ['Brazil'], league: 'the lower one', no_club: false }))
      .toMatchObject({ group: 'ST', pos: null, want: ['air', 'finishes'], assumed: false, limits: { maxAge: 27, fee: 2500, wage: 20, both: true, nations: ['BRA'], league: 'lower' } });
    // a fee was named, so "cheap" adds nothing
    expect(noteDown('', { position: 'striker', fee_up_to: 2_500_000, cheap: true }).limits).toEqual({ fee: 2500 });
  });

  it('takes nothing on trust', () => {
    for (const bad of [null, 'x', {}, { position: 'toString' }, { position: 'wizard' }, { position: 'goalkeeper', qualities: ['beats'] }, { position: 'striker', qualities: ['nonsense'] }, { position: 'striker', oldest: 'old' }, { position: 'striker', oldest: 20, youngest: 30 }, { position: 'striker', fee_up_to: 2 }, { position: 'striker', wage_up_to: 20 }, { position: 'striker', countries: ['Narnia'] }, { position: 'striker', at_least_metres: 185 }]) expect(() => noteDown('', bad), JSON.stringify(bad)).toThrow();
  });

  it('can read back every note, so that he remembers what was settled', () => {
    for (const x of [{ position: 'left winger', qualities: ['beats'], oldest: 22, good_value: true }, { position: 'full back, either side', qualities: ['upDown'], fee_up_to: 1_500_000, wage_up_to: 12_000, foot: 'left', at_most_metres: 1.8, countries: ['France'], league: 'our own' }, { position: 'centre back', qualities: ['air'], foot: 'both', could_be_available: true, contract_nearly_up: true, better_than_ours: true, modest_wages: true, cheap: true }]) {
      const r = noteDown('', x); expect(JSON.parse(asNoted(r))).toEqual(x); expect(noteDown('', JSON.parse(asNoted(r)))).toEqual(r);
    }
  });

  it('is told how many there are, and what stands in the way', () => {
    let got: Reading | null = null;
    const say = desk((r) => { got = r; }).use('note_down', { position: 'striker' }); expect(say).toMatch(/^Written down\. You will judge him on .* \d+ players? /); expect(got).toMatchObject({ group: 'ST', text: 'text' });
    expect(Number(/\d+/.exec(say)![0])).toBe(field(w, got!).length);
    expect(desk().use('note_down', { position: 'striker', at_least_metres: 2.08 })).toMatch(/No players .*Without the height there would be \d+/);
    const p = Object.values(w.players).find((x) => x.nation === 'FRA')!; expect(inLimits(w, { ...p, height: 1.7 }, { nations: ['BRA'] }, null)).toBe(false); expect(inLimits(w, { ...p, height: 1.9 }, { small: 1.8 }, null)).toBe(false);
  });

  it('goes only when there is somebody to look for', () => {
    let went = 0;
    const off = (): void => { went++; }, hard = noteDown('', { position: 'striker', at_least_metres: 2.08 });
    expect(() => desk(undefined, null, off).use('set_off', {})).toThrow(); expect(() => desk(undefined, hard, off).use('set_off', {})).toThrow(/nobody/); expect(went).toBe(0);
    desk(undefined, noteDown('', { position: 'striker' }), off).use('set_off', {}); expect(went).toBe(1);
    const d = desk(undefined, null, off); d.use('note_down', { position: 'striker' }); d.use('set_off', {}); expect(went).toBe(2);
  });

  it('knows our own men and nobody else, and hears nothing that is not on show', () => {
    const mine = squadOf(w, clubOf(w, w.me))[0]!, other = w.clubs.find((c) => c.id !== w.me)!, them = w.players[other.squad[0]!]!;
    expect(desk().use('our_player', { name: `${mine.first} ${mine.last}` })).toContain(mine.last); expect(() => desk().use('our_player', { name: `${them.first} ${them.last}` })).toThrow(); expect(() => desk().use('sims', {})).toThrow();
    const all = [scoutBrief(w, scoutNo(w, 0)), scoutKnows(w, null), JSON.stringify(SCOUT_TOOLS)].join(' ');
    expect(all).not.toMatch(/undefined|NaN|—|ceiling/);
  });

  it('puts a mistake right before he answers, and can come back to it', async () => {
    const xs: Array<Partial<Answer>> = [{ end: 'calls', calls: [{ id: '1', name: 'note_down', input: { position: 'right back', qualities: ['stops'] } }] }, { end: 'calls', calls: [{ id: '2', name: 'note_down', input: { position: 'right back', good_value: true } }] }, { text: 'A right back who will not cost the earth. Leave it with me.' }], got: Reading[] = [];
    const m: Model = { ask: async () => ({ text: '', calls: [], end: 'done', ...xs.shift()! }), check: async () => undefined };
    const a = await converse(m, desk((r) => got.push(r)), [{ who: 'me', text: 'x' }]);
    expect(a.text).toMatch(/right back/); expect(got).toHaveLength(1); expect(got[0]!.pos).toEqual(['RB']);
    expect(a.add[1]).toMatchObject({ results: [{ bad: true }] });
    expect(scoutKnows(w, got[0]!)).toContain('"position":"right back"');
  });

  it('says what the scouts are on and what they found, and nobody does two jobs at once', () => {
    const x = createWorld('two', 'Tester'); takeCharge(x, x.clubs[4]!.id); scoutNo(x, 1).duty = 'talent';
    const at = (n: number, watch: (id: string) => void = () => undefined) => scoutDesk(x, scoutNo(x, n), 'text', { r: null, heard: () => undefined, off: () => undefined, watch });
    expect(at(0).use('findings', {})).toMatch(/Nobody is out/); expect(scoutNow(x, 0)).toMatch(/free/);
    const b = giveBrief(x, noteDown('', { position: 'attacking midfielder' }))!;
    expect(jobOf(x, 0)).toBe('looking for an attacking midfielder'); expect(at(1).use('findings', {})).toContain(scoutNo(x, 0).last);
    for (const t of ['note_down', 'set_off', 'watch_him']) expect(() => at(0).use(t, { position: 'striker', name: 'x' })).toThrow(/looking for an attacking midfielder/);
    const p = field(x, b)[0]!; b.finds = [{ player: p.id, fit: 1, marks: b.want.map((k) => ({ k, z: 1, sure: 0.3 })) }];
    const full = `${p.first} ${p.last}`, went: string[] = [];
    expect(at(1).use('findings', {})).toContain(full);
    const said = at(1).use('other_player', { name: full }); expect(said).toContain(p.last); expect(said).not.toMatch(/undefined|NaN/);
    expect(said).toMatch(/not seen enough/);
    x.dossiers = [{ player: p.id, by: 'Smith' }]; expect(at(1).use('findings', {})).toContain(`Smith has finished a report on ${full}`);
    at(1, (id) => went.push(id)).use('watch_him', { name: full }); expect(went).toEqual([p.id]);
    // one who is on the next opponent takes nothing else on, and says so
    scoutNo(x, 1).duty = 'rivals'; expect(jobOf(x, 1)).toMatch(/^watching .*, who we play next$/); expect(() => at(1).use('set_off', {})).toThrow(/who we play next/); expect(scoutNow(x, 1)).toMatch(/move one off/);
    expect(() => at(1).use('other_player', { name: 'Nobody Atall' })).toThrow(/Nobody of that name/);
  });

  it('reads nothing that comes from a true rating', () => {
    const x = createWorld('two', 'Tester'); takeCharge(x, x.clubs[4]!.id);
    const p = x.players[x.clubs.find((c) => c.id !== x.me)!.squad[3]!]!, look = (): string => scoutDesk(x, scoutNo(x, 0), '', { r: null, heard: () => undefined, off: () => undefined, watch: () => undefined }).use('other_player', { name: `${p.first} ${p.last}` }), before = look();
    p.ceiling = 0.99; expect(look()).toBe(before);
    for (const k of SKILL_KEYS) p.skills[k] = 0.97;
    expect(look()).toBe(before);
  });
});
