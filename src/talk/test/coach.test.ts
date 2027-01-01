import { beforeEach, describe, expect, it } from 'vitest';
import { clubOf, squadOf } from '../../world/brains.ts';
import { refit } from '../../world/plan.ts';
import { keySkills, SKILL_KEYS, SKILL_NAME, type Player } from '../../world/player.ts';
import type { World } from '../../world/types.ts';
import { createWorld, takeCharge } from '../../world/world.ts';
import { COACH_TOOLS, coachBrief, coachDesk, coachKnows, readTraining, setTraining, trainingTerms, type Training } from '../coach.ts';

let w: World, men: Player[];
const desk = (offer: (o: Training) => void = () => undefined, look: (id: string) => void = () => undefined) => coachDesk(w, coachBrief(w), { offer, look });
const full = (p: Player): string => `${p.first} ${p.last}`;
beforeEach(() => {
  w = createWorld('coach', 'Tester'); takeCharge(w, w.clubs[4]!.id); men = squadOf(w, clubOf(w, w.me)).filter((p) => p.pos[0] !== 'GK');
  w.md = 2; w.ground = { season: w.season, md: 1, days: 7 }; refit(w);
  // last week's training, as growing.ts leaves it
  w.session = { season: w.season, md: 0, week: [{ drill: 'finishing', load: 'normal' }], men: {}, turns: [], tally: [], copied: [{ id: men[0]!.id, from: men[1]!.id, work: 'finish' }] };
  men.forEach((p, i) => { p.goes = { finish0: [[w.season * 100, 10, i % 10]] }; p.marks = { race: [[w.season * 100, 1.8, 4 + i / 100]] }; });
});

describe('the coach', () => {
  it('can say how one man got on this week', () => {
    const said = desk().use('player', { name: full(men[7]!) });
    expect(said).toMatch(/Chance conversion: this week 7 of 10/); expect(said).toMatch(/30 metres: this week 4\.07 s/); expect(said).toMatch(/not had a proper look/); expect(said).not.toMatch(/undefined|NaN/);
    expect(() => desk().use('player', { name: 'Nobody' })).toThrow();
  });

  it('knows the week, and who did well in the last one', () => {
    const plan = desk().use('this_week', {}); expect(plan).toMatch(/Planned for this week:\nDay 1/); expect(plan).toContain(men[3]!.last); expect(plan).not.toMatch(/undefined|NaN/);
    const went = desk().use('how_training_went', {}); expect(went).toMatch(/Chance conversion\. Best: \S.* 9 of 10/); expect(went).toMatch(/picked something up/);
    w.ground = null; expect(desk().use('this_week', {})).toMatch(/Done this week/); expect(coachKnows(w)).toMatch(/done/);
    w.session = null; expect(desk().use('how_training_went', {})).toMatch(/no training yet/); expect(desk().use('this_week', {})).toMatch(/no training yet/);
  });

  it('changes nothing until the button is pressed, and then only what it said', () => {
    const p = men[2]!, k = keySkills(p.pos[0]!)[0]!, got: Training[] = [], was = JSON.stringify(w);
    desk((o) => got.push(o)).use('suggest_training', { name: 'Work on it', days: [{ day: 3, session: 'Finishing', how_hard: 'hard' }], every_week_how_hard: 'work them hard', extra_work: [{ player: full(p), on: SKILL_NAME[k] }] });
    expect(JSON.stringify(w)).toBe(was); expect(trainingTerms(w, got[0]!)).toHaveLength(3);
    setTraining(w, got[0]!); expect(w.ground!.mine![2]).toEqual({ drill: 'finishing', load: 'hard' }); expect(w.steer!.push).toBe('hard'); expect(p.focus).toBe(k);
    expect(() => readTraining(w, { extra_work: [{ player: full(p), on: SKILL_NAME[k] }] })).toThrow(/already/);
  });

  it('will not suggest what cannot be done', () => {
    for (const bad of [null, {}, { days: [{ day: 9, session: 'Finishing' }] }, { days: [{ day: 1, session: 'Wizardry' }] }, { extra_work: [{ player: full(men[0]!), on: 'Wizardry' }] }, { extra_work: [{ player: 'Nobody', on: 'Rest' }] }]) expect(() => readTraining(w, bad), JSON.stringify(bad)).toThrow();
    w.ground = null; expect(() => readTraining(w, { days: [{ day: 1, session: 'Finishing' }] })).toThrow(/over/);
  });

  it('goes to look at a man when he is asked, and not twice', () => {
    const seen: string[] = []; desk(undefined, (id) => seen.push(id)).use('look_at_him', { name: full(men[0]!) }); expect(seen).toEqual([men[0]!.id]);
    men[1]!.injury = 3; expect(() => desk().use('look_at_him', { name: full(men[1]!) })).toThrow(/injured/);
  });

  it('reads nothing that comes from a true rating', () => {
    // which jobs suit him is left out: the team page shows the same hints
    const p = men[4]!, all = (): string => [desk().use('player', { name: full(p) }), desk().use('how_training_went', {})].join('\n').split('\n').filter((l) => !/^At \w+[:,]/.test(l)).join('\n'), before = all();
    for (const k of SKILL_KEYS) if (k !== 'stamina') p.skills[k] = 0.97;
    p.ceiling = 0.99; expect(all()).toBe(before);
    expect([coachBrief(w), JSON.stringify(COACH_TOOLS)].join()).not.toMatch(/undefined|NaN|—/);
  });
});
