import { beforeEach, expect, it, vi } from 'vitest';
import type { MatchEvent, MatchSetup } from '../../engine/types.ts';
import type { Outcome } from '../live.ts';
import type { Watch } from '../highlights.ts';

const hook = vi.hoisted(() => ({ done: (_: unknown): void => undefined }));
vi.mock('../pool.ts', () => ({ pool: () => null, LiveLink: class { constructor(_s: unknown, _c: unknown, done: (o: unknown) => void) { hook.done = done; } change(): void { /* nobody listening */ } } }));
vi.mock('../words.ts', () => ({ commentate: () => [] }));
const { Session } = await import('../session.ts');

const HALF = 27000, GOALS = [9000, 21000];
const ev = (t: number, kind: MatchEvent['kind'], v = 0): MatchEvent => ({ t, kind, side: 0, id: 'a', to: '', x: 90, y: 34, tx: 0, ty: 0, v, note: '' }) as unknown as MatchEvent;
const open = (watch: Watch): InstanceType<typeof Session> => {
  const s = new Session({ home: { tactic: {} }, away: { tactic: {} } } as unknown as MatchSetup, 0, watch, []);
  s.tape.events.push(...GOALS.flatMap((t) => [ev(t - 4, 'shot', 0.3), ev(t, 'goal', 0.3)]), ev(HALF, 'halfTime'));
  s.tape.playing = () => true;
  hook.done({ epoch: 0, ticks: 54000, half: HALF, report: { flow: [] } } as unknown as Outcome);
  return s;
};
/** Press the button, then let it run until it settles back to normal speed. */
const press = (s: InstanceType<typeof Session>): void => { s.skip('clip'); for (let i = 0, was = -1; i < 2000 && s.stage === 'play' && (was < 0 || s.t - was > 1); i++) { was = s.t; s.advance(1 / 60); } };
beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }); });

for (const watch of ['key', 'extended', 'full'] as const) {
  it(`stops at each goal before half-time when watching ${watch}`, () => {
    const s = open(watch); s.t = s.seen = 2400;
    for (const g of GOALS) {
      press(s);
      expect(s.stage).toBe('play'); expect(s.t).toBeLessThan(g - 40); expect(s.t).toBeGreaterThan(g - 200);
      // pressing again in the build-up must not lose the goal
      press(s); press(s);
      expect(s.t).toBeLessThan(g); expect(s.t).toBeGreaterThan(g - 60);
      while (s.t < g + 2) s.advance(1 / 60);
      expect(s.flash.value?.n).toBe(g);
    }
    press(s);
    expect(s.stage).toBe('half');
  });
}
it('shows a goal again once, after the big letters, and only what has been seen', async () => {
  const { due, goalFilm } = await import('../goalfilm.ts'), s = open('full'), g = GOALS[0]!, had = new Set<number>(); s.tape.n = 54000; s.t = s.seen = g - 20;
  while (!due(s, had)) { expect(s.t).toBeLessThan(g + 40); s.advance(1 / 60); }
  expect(s.t).toBeGreaterThan(g + 30);
  const f = goalFilm(s, g)!; expect(f.p.goals.map((x) => x.t)).toEqual([g]); expect(f.p.from).toEqual([0, 0]);
  for (const x of f.shots) { expect(x.from).toBeLessThan(g); expect(x.to).toBeGreaterThan(g); expect(x.to).toBeLessThanOrEqual(s.t); }
  had.add(g); expect(due(s, had)).toBe(0);
});
it('does not stop to show a goal to somebody skipping to half-time', async () => {
  const { due } = await import('../goalfilm.ts'), s = open('full'), had = new Set<number>(); s.t = s.seen = GOALS[0]! - 20; s.skip('break');
  let shown = 0; for (let i = 0; i < 5000 && s.stage === 'play'; i++) { s.advance(1 / 60); if (s.stage === 'play' && due(s, had)) shown++; }
  expect(s.stage).toBe('half'); expect(shown).toBe(0);
});
it('can show the last goal again when watching every minute', () => {
  const s = open('full'); s.t = s.seen = 12000; s.replay();
  expect(s.t).toBeLessThan(9000); expect(s.t).toBeGreaterThan(8800);
});
it('holds up a card however fast the clock is running, and only once', () => {
  const s = open('key'); Object.assign(s.setup, { home: { xi: [{ id: 'a', name: 'A. Man' }], bench: [] }, away: { xi: [], bench: [] } });
  s.tape.events.push(ev(3000, 'yellow'), ev(5000, 'red', 1)); s.tape.events.sort((x, y) => x.t - y.t); s.t = s.seen = 2400;
  for (let i = 0; i < 2000 && s.t < 8000; i++) s.advance(1 / 60);
  expect(s.cards.value.map((x) => [x.m.t, x.m.kind, x.m.name, x.m.second])).toEqual([[3000, 'yellow', 'A. Man', undefined], [5000, 'red', 'A. Man', true]]);
  expect(s.marks(4000).map((m) => m.kind)).toEqual(['yellow']);
});
