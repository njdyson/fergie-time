import { predict } from '../ball.ts';
import { afterEach, describe, expect, it } from 'vitest';
import { createMatch, setTactic, step } from '../match.ts';
import { queueSub } from '../manager.ts';
import { shootout } from '../shootout.ts';
import { BACK } from '../offball.ts';
import { xgFrom } from '../pitch.ts';
import { FORMATIONS, makeTactic } from '../roles.ts';
import type { MatchSetup, MatchState, MindKey, SkillKey } from '../types.ts';
import { labMatch, labTeam } from '../../../lab/setup.ts';

const fresh = (seed = 't1', over: Partial<MatchSetup> = {}): MatchState => createMatch({ ...labMatch(seed, labTeam(`${seed}h`, 0.63, '4-4-2'), labTeam(`${seed}a`, 0.63, '4-3-3')), ...over });
const run = (S: MatchState, to = 1e9): MatchState => { while (S.phase !== 'end' && S.tick < to) { step(S); S.events.length = 0; S.thoughts.length = 0; } return S; };
const gist = (S: MatchState): string => JSON.stringify([S.tick, S.score, S.ball, S.P.map((p) => [p.x, p.y, p.energy, p.conf, p.st.passes, p.hab])]);

// whole matches block the thread; let the test runner hear from us in between
afterEach(() => new Promise<void>((ok) => { setTimeout(ok, 20); }));

describe('the engine keeps its promises', () => {
  it('plays the same match twice from the same seed', () => {
    expect(gist(run(fresh()))).toBe(gist(run(fresh())));
  });
  it('plays a different match from a different seed', () => {
    expect(gist(run(fresh('t1'), 3000))).not.toBe(gist(run(fresh('t2'), 3000)));
  });
  it('can be frozen, stored as text, and picked up again without anyone noticing', () => {
    const a = run(fresh('t3'), 20000);
    const b = JSON.parse(JSON.stringify(a)) as MatchState;
    expect(gist(run(a))).toBe(gist(run(b)));
  });
  it('keeps everything finite and on or near the pitch', () => {
    const S = fresh('t4');
    while (S.phase !== 'end') {
      step(S);
      S.events.length = 0; S.thoughts.length = 0;
      if (S.tick % 50) continue;
      for (const p of S.P) {
        if (p.off) continue;
        expect(Number.isFinite(p.x + p.y + p.vx + p.vy + p.energy + p.conf)).toBe(true);
        expect(p.x).toBeGreaterThan(-3); expect(p.x).toBeLessThan(108);
      }
      expect(Number.isFinite(S.ball.x + S.ball.y + S.ball.z)).toBe(true);
    }
    expect(S.half).toBe(2);
  });
  it('obeys the touchline: tactics and substitutions take effect', () => {
    const S = run(fresh('t5'), 9000);
    setTactic(S, 0, makeTactic('5-3-2', { line: 0.1 }));
    const on = S.teams[0].bench[3]!;
    expect(queueSub(S, 0, 9, on.id)).toBe(true);
    expect(queueSub(S, 0, 9, on.id)).toBe(false);
    run(S, 15000);
    expect(S.P[9]!.id).toBe(on.id);
    // the other side may have lost a man to injury meanwhile
    expect(S.benched.filter((p) => p.side === 0)).toHaveLength(1);
    expect(S.teams[0].tactic.slots[1]!.role).toBe(makeTactic('5-3-2').slots[1]!.role);
  });
  it('sees no chance where there is no goal to aim at', () => {
    // two metres from the goal line, by the corner flag
    expect(xgFrom(103, 4, 0, 0, false, 0)).toBeLessThan(0.02);
    expect(xgFrom(94, 34, 0, 0, false, 0)).toBeGreaterThan(3 * xgFrom(75, 34, 0, 0, false, 0));
    expect(xgFrom(97, 34, 0, 0, true, 0)).toBeLessThan(xgFrom(97, 34, 0, 0, false, 0));
  });
  it('values every shot on target the same way for the shooter and the keeper', () => {
    for (const seed of ['v1', 'v2', 'v3']) {
      // a cross now and then goes straight in, and nobody shot it
      const S = fresh(seed); let fluke = 0;
      while (S.phase !== 'end') { const shot = S.shotFrom, was = S.score[0] + S.score[1]; step(S); if (S.score[0] + S.score[1] > was && !shot && S.events.some((e) => e.kind === 'goal')) fluke++; S.events.length = 0; S.thoughts.length = 0; }
      const all = [...S.P, ...S.benched], sum = (k: 'tested' | 'faced' | 'kept' | 'saves' | 'conceded' | 'ownGoals'): number => all.reduce((a, p) => a + p.st[k], 0);
      const beaten = sum('conceded') - sum('ownGoals');
      expect(sum('tested')).toBe(sum('saves') + beaten - fluke);
      expect(sum('kept')).toBeCloseTo(sum('faced') - beaten + fluke, 6);
      expect(sum('faced')).toBeLessThanOrEqual(sum('tested'));
    }
  });
  it('lets every defender keep his own line, and good readers keep it straighter', () => {
    const ragged = (skill: number): number => {
      let sum = 0, n = 0;
      // in any one match the good readers are straighter about seven times in ten (400 matches), so it takes fifty to be sure
      for (let i = 1; i <= 50; i++) {
        const seed = `l${i}`;
        const h = labTeam(`${seed}h`, 0.63, '4-4-2');
        for (const p of h.xi) { p.skills.positioning = skill; p.skills.concentration = skill; }
        const S = createMatch(labMatch(seed, h, labTeam(`${seed}a`, 0.63, '4-3-3')));
        while (S.tick < 9000) {
          step(S); S.events.length = 0; S.thoughts.length = 0;
          if (S.tick % 20) continue;
          const back = S.P.slice(0, 11).filter((p) => !p.off && p.pos !== 'GK' && S.teams[0].tactic.slots[p.slot]!.ox < BACK).map((p) => p.line);
          sum += Math.max(...back) - Math.min(...back); n++;
        }
      }
      return sum / n;
    };
    const poor = ragged(0.2), good = ragged(0.9);
    expect(good).toBeGreaterThan(0);
    expect(good).toBeLessThan(poor);
  });
  it('accepts every formation', () => {
    for (const f of Object.keys(FORMATIONS)) {
      expect(FORMATIONS[f]).toHaveLength(11);
      const S = createMatch(labMatch(f, labTeam('x', 0.6, f), labTeam('y', 0.6)));
      run(S, 1500);
      expect(S.tick).toBe(1500);
    }
  });
  it('asks the keeper before it gives the goal, however hard the shot', () => {
    for (const vx of [18, 26, 34]) {
      const S = run(fresh('t6'), 3000);
      while (S.phase !== 'play') step(S);
      const b = S.ball, side = 0, to = S.dir[side], goal = to > 0 ? 105 : 0, k = S.P.find((p) => p.side === 1 && p.pos === 'GK')!;
      const shot = (sp: number): number => {
        const T = structuredClone(S), was = T.score[side], q = T.P[k.idx]!;
        // he is a metre off his line and the ball will be past both in one tick
        q.x = q.tx = goal - to; q.y = q.ty = 34; q.vx = q.vy = 0;
        Object.assign(T.ball, { ...b, own: -1, kicker: 9, last: 9, lastSide: side, kind: 'shot', x: goal - to * 1.6, y: 34, z: 0.3, vx: vx * to, vy: 0, vz: 0, curl: 0, sp, offs: 0, hands: 0, kickedAt: T.tick - 9 });
        step(T); step(T);
        return T.score[side] - was;
      };
      expect(shot(1)).toBe(0);
      expect(shot(0)).toBe(1);
    }
  });
  it('has the keeper get back for a ball that is rolling in', () => {
    let goals = 0;
    for (let i = 0; i < 12; i++) {
      const S = run(fresh(`r${i}`), 2000);
      while (S.phase !== 'play') step(S);
      const b = S.ball, goal = S.dir[0] > 0 ? 0 : 105, out = S.dir[0], k = S.P.find((p) => p.side === 0 && p.pos === 'GK')!, was = S.score[1];
      // the keeper is stranded, and everybody else is a long way off
      for (const p of S.P) if (p !== k) { p.x = 105 - goal - out * 20; p.vx = p.vy = 0; }
      k.x = goal + out * 15; k.y = 43; k.vx = k.vy = 0; k.busy = 0;
      Object.assign(b, { own: -1, x: goal + out * 15, y: 34, z: 0, vx: -out * 7, vy: 0, vz: 0, curl: 0, kind: 'through', kicker: 15, last: 15, lastSide: 1, kickedAt: S.tick, target: -1, sp: -1, hands: 0, offs: 0 });
      S.shotFrom = null; predict(S);
      for (let t = 0; t < 60 && S.phase === 'play'; t++) step(S);
      goals += S.score[1] - was;
    }
    expect(goals).toBeLessThanOrEqual(2);
  });
  it('copes with a man at the very top of his game', () => {
    const m = labMatch('t7', labTeam('t7h', 0.63), labTeam('t7a', 0.63));
    for (const p of m.home.xi) { for (const k of Object.keys(p.skills) as SkillKey[]) p.skills[k] = 1; p.morale = 1; }
    const S = run(createMatch(m), 20000);
    expect(S.P.every((p) => p.hab.every(Number.isFinite) && Number.isFinite(p.x))).toBe(true);
    expect(Number.isFinite(S.ball.x)).toBe(true);
  });
  it('lets a man with a short fuse lose his head, and a calm one keep it', () => {
    const cross = (temper: number): number => {
      const m = labMatch('t8', labTeam('t8h', 0.6), labTeam('t8a', 0.6));
      for (const p of [...m.home.xi, ...m.away.xi]) p.mind.temper = temper;
      const S = createMatch(m); let sum = 0;
      while (S.phase !== 'end') { step(S); S.events.length = 0; S.thoughts.length = 0; if (S.tick % 600 === 0) for (const p of S.P) sum += p.frus; }
      return sum;
    };
    expect(cross(0.8)).toBeGreaterThan(4 * cross(0.2));
  });
  it('settles a shoot-out with a winner', () => {
    for (let i = 0; i < 40; i++) {
      const { score, kicks } = shootout(fresh(`so${i}`));
      expect(score[0]).not.toBe(score[1]);
      expect(kicks.length).toBeGreaterThanOrEqual(5);
    }
  });
});

/** Same squads and seeds, one thing changed about the home side. */
function compare(change: { skill?: SkillKey[]; mind?: MindKey[]; by: number }, n: number, read: (S: MatchState) => number): [number, number] {
  let base = 0, mod = 0;
  for (let i = 0; i < n; i++) {
    for (const on of [false, true]) {
      const h = labTeam(`c${i}`, 0.6, '4-3-3'), a = labTeam(`d${i}`, 0.6);
      if (on) for (const p of [...h.xi, ...h.bench]) { for (const k of change.skill ?? []) p.skills[k] = Math.min(0.97, p.skills[k] + change.by); for (const k of change.mind ?? []) p.mind[k] = Math.min(0.97, Math.max(0.03, p.mind[k] + change.by)); }
      const v = read(run(createMatch(labMatch(`e${i}`, h, a))));
      if (on) mod += v; else base += v;
    }
  }
  return [base / n, mod / n];
}
const home = (S: MatchState, f: (p: MatchState['P'][number]['st']) => number): number =>
  S.P.filter((p) => p.side === 0).reduce((s, p) => s + f(p.st), 0) + S.benched.filter((p) => p.side === 0).reduce((s, p) => s + f(p.st), 0);

describe('who they are shows in how they play', () => {
  it('gamblers give it away more and try more', () => {
    const [b, m] = compare({ mind: ['risk'], by: 0.4 }, 9, (S) => home(S, (s) => s.takeOns + s.through));
    expect(m).toBeGreaterThan(b);
  }, 60000);
  it('egos shoot more', () => {
    const [b, m] = compare({ mind: ['ego'], by: 0.4 }, 5, (S) => home(S, (s) => s.shots));
    expect(m).toBeGreaterThan(b);
  }, 60000);
  it('hot heads in the tackle give away fouls', () => {
    const [b, m] = compare({ mind: ['aggression'], by: 0.4 }, 5, (S) => home(S, (s) => s.fouls));
    expect(m).toBeGreaterThan(b);
  }, 60000);
  it('better footballers win more than they lose', () => {
    const all: SkillKey[] = ['pace', 'accel', 'passing', 'technique', 'dribbling', 'finishing', 'tackling', 'marking', 'anticipation', 'positioning', 'vision', 'reflexes', 'handling'];
    const [b, m] = compare({ skill: all, by: 0.15 }, 6, (S) => S.score[0] - S.score[1]);
    expect(m).toBeGreaterThan(b);
  }, 90000);
});
