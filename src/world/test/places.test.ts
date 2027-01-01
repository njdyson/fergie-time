import { describe, expect, it } from 'vitest';
import { createMatch, setTactic, step } from '../../engine/match.ts';
import { makeRng } from '../../engine/rng.ts';
import { atHome, makeTactic } from '../../engine/roles.ts';
import type { Pos } from '../../engine/types.ts';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { comfort, playThere } from '../places.ts';
import { makePlayer, type Player } from '../player.ts';
import { makeReport } from '../report.ts';

const man = (pos: Pos, age = 27): Player => { const p = makePlayer(makeRng(`man${pos}`), { level: 0.6, pos, age }); p.pos = [pos]; return p; };
/** the match in which each thing happened */
const career = (p: Player, at: Pos, n: number): { second: number; main: number } => {
  const out = { second: 0, main: 0 };
  for (let k = 1; k <= n; k++) { const c = playThere(p, { [at]: 90 }); if (c?.gained.includes(at)) out.second = k; if (c?.main === at) out.main = k; }
  return out;
};

describe('where a man is at home', () => {
  it('comes from the matches he plays: a second position first, his main one much later', () => {
    const p = man('ST'), was = { ...p.skills }, c = career(p, 'CM', 160);
    expect(c.second).toBeGreaterThan(40); expect(c.main).toBeGreaterThan(c.second + 15); expect(p.pos[0]).toBe('CM');
    expect(atHome(p, 'ST')).toBeLessThan(0.86); expect(atHome(p, 'ST')).toBeGreaterThan(0.4);
    expect(p.skills).toEqual(was);
  });
  it('comes sooner for a job that is nearly his own, and sooner for the young', () => {
    expect(career(man('LW'), 'RW', 160).second).toBeLessThan(career(man('ST'), 'CM', 160).second);
    expect(career(man('LW', 19), 'RW', 160).second).toBeLessThan(career(man('LW', 33), 'RW', 160).second);
  });
  it('does not move for a man who stays where he is, or for the odd afternoon elsewhere', () => {
    const p = man('CB'); career(p, 'CB', 200); playThere(p, { DM: 30, CB: 60 });
    expect(p.pos).toEqual(['CB']); expect(atHome(p, 'CB')).toBeGreaterThan(0.99); expect(comfort(p, 'ST').word).toBe('Out of position');
  });
  it('reads an old save, where nobody kept count, from what he is known as', () => {
    const p = man('LW'); expect(p.feel).toBeUndefined(); expect(atHome(p, 'LW')).toBe(1); expect(atHome(p, 'RW')).toBe(0.85);
  });
  it('tells in a match at once when he is moved: he reads it less well, and runs and kicks as before', () => {
    const S = createMatch(labMatch('mv', labTeam('mvh', 0.6, '4-3-3', {}, false), labTeam('mva', 0.6, '4-3-3', {}, false)));
    while (S.tick < 6000) { step(S); S.events.length = 0; S.thoughts.length = 0; }
    const t = makeTactic('4-3-3'), i = t.slots.findIndex((s) => s.pos === 'ST'), p = S.P[i]!, was = { ...p.sk };
    t.slots[i] = { ...t.slots.find((s) => s.pos === 'CB')! }; setTactic(S, 0, t);
    expect(p.pos).toBe('CB'); expect(p.fit).toBeLessThan(0.7); expect(p.sk.positioning).toBeLessThan(was.positioning); expect(p.sk.pace).toBe(was.pace); expect(p.sk.passing).toBe(was.passing);
    while (S.tick < 12000) { step(S); S.events.length = 0; S.thoughts.length = 0; }
    const l = makeReport(S, [], [], null).lines.find((x) => x.id === p.id)!; expect(l.places).toEqual({ ST: 10, CB: 10 });
    setTactic(S, 0, makeTactic('4-3-3')); expect(p.fit).toBe(1); expect(p.sk).toEqual(was);
  });
});
