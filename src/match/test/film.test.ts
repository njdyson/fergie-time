import { beforeAll, describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { LiveMatch, META, POS, type Outcome } from '../live.ts';
import { Tape } from '../tape.ts';
import { commentate } from '../words.ts';
import { around, clockAt, manAt, marksIn, openReel, packReel, passages, reelsOf, scoreAt, wholeMatch, type Card, type Played } from '../film.ts';
import type { Kit } from '../pitchview.ts';

const kit: Kit = { body: '#e23b4a', trim: '#ffffff', ink: '#ffffff' }, kits: [Kit, Kit] = [kit, kit];
const club = (id: string) => ({ id, name: id, short: id, colours: ['#e23b4a', '#ffffff'] as [string, string] });
const about: Omit<Card, 'part' | 'scenes'> = { match: '1-7', season: 1, md: 3, comp: 'League, round 4', home: club('a'), away: club('b'), side: 0, score: [0, 0], pens: null };

const play = (seed: string): { p: Played; out: Outcome } => {
  const m = labMatch(seed, labTeam('fa', 0.7, '4-3-3'), labTeam('fb', 0.55, '4-4-2')), tape = new Tape(), out = new LiveMatch(m).play((c) => tape.add(c));
  return { p: { tape, words: commentate(tape.events, m, out.half, out.report.flow, out.report), half: out.half, ticks: out.ticks }, out };
};

describe('film', () => {
  let games: ReturnType<typeof play>[] = [];
  beforeAll(() => { games = ['f1', 'f2', 'f3'].map(play); expect(games.reduce((n, g) => n + g.out.report.goals.length, 0)).toBeGreaterThan(2); }, 60_000);

  it('has every goal, once, with the right scorer, score and minute', () => {
    for (const { p, out } of games) {
      const ps = passages(p, 'key').filter((x) => x.goals.length), gs = ps.flatMap((x) => x.goals);
      expect(gs.map((g) => [g.t, g.side, g.id, g.name, g.own])).toEqual(out.report.goals.map((g) => [g.t, g.side, g.id, g.name, g.own]));
      expect(ps.map((x) => x.label)).toEqual(ps.map((x) => out.report.goals.find((g) => g.t === x.goals[x.goals.length - 1]!.t)!.label));
      if (ps.length) expect(scoreAt(ps[ps.length - 1]!, Infinity)).toEqual(out.report.score);
      for (const x of ps) expect(x.text).not.toBe('');
      expect(scoreAt(wholeMatch(p), Infinity)).toEqual(out.report.score);
    }
  });

  it('comes out of the tin exactly as it went in', () => {
    for (const { p } of games) for (const { card, reel } of reelsOf(p, about, kits, 7).filter((x) => x.card.part !== 'match')) {
      const raw = packReel(reel), back = openReel(raw);
      expect(back.passages).toHaveLength(card.scenes.length);
      back.passages.forEach((x, k) => {
        const was = reel.passages[k]!, n = was.b - was.a + 1;
        expect(x.b).toBe(n);
        expect(x.tape.pos.subarray(POS)).toEqual(p.tape.pos.slice(was.a * POS, (was.b + 1) * POS));
        expect(x.tape.meta.subarray(META)).toEqual(p.tape.meta.slice(was.a * META, (was.b + 1) * META));
        for (const t of [0, n >> 1, n - 1]) {
          expect(clockAt(x, 1 + t, back.half)).toBe(clockAt(was, was.a + t, p.half));
          expect(scoreAt(x, 1 + t)).toEqual(scoreAt(was, was.a + t));
          for (const i of [0, 10, 21]) expect(manAt(x, 1 + t, i)).toEqual(manAt(was, was.a + t, i));
          expect(JSON.stringify(x.tape.thoughtAt(1 + t)?.options)).toBe(JSON.stringify(p.tape.thoughts.filter((h) => h.t >= was.a && h.t <= was.a + t && was.a + t - h.t <= 14).pop()?.options));
        }
      });
      // small enough to keep for a whole career
      const kb = gzipSync(raw).length / 1024 / card.scenes.length;
      if (process.env.FILM_SIZE) console.log(card.part, card.scenes.length, kb.toFixed(1), 'KB each, words', (gzipSync(raw.subarray(0, 5 + new DataView(raw.buffer).getUint32(1))).length / 1024 / card.scenes.length).toFixed(1));
      expect(kb).toBeLessThan(12);
    }
  });

  it('keeps the latest match whole, with every attack marked on it', () => {
    const { p, out } = games[0]!, full = reelsOf(p, about, kits, 7).find((x) => x.card.part === 'match')!, t0 = performance.now(), raw = packReel(full.reel), t1 = performance.now(), back = openReel(raw);
    if (process.env.FILM_SIZE) console.log('whole match', (gzipSync(raw).length / 1024).toFixed(0), 'KB, thoughts and words', (gzipSync(raw.subarray(0, 5 + new DataView(raw.buffer).getUint32(1))).length / 1024).toFixed(0), 'pack', (t1 - t0).toFixed(0), 'open', (performance.now() - t1).toFixed(0), 'ms');
    expect(back.whole!.b).toBe(out.ticks);
    expect(back.whole!.tape.pos.subarray(POS)).toEqual(p.tape.pos.slice(POS, (out.ticks + 1) * POS));
    expect(back.passages.map(({ tape: _, ...s }) => s)).toEqual(passages(p, 'extended').map(({ tape: _, ...s }) => s));
    // any shot can be found, and both sides have some
    for (const s of out.report.shots) { const x = around(back.whole!, back.passages, s.t, s.side, back.half); expect(x.a).toBeLessThan(s.t); expect(x.b).toBeGreaterThan(s.t); expect(scoreAt(x, x.a - 1)).toEqual(scoreAt(back.whole!, x.a - 1)); }
    expect(new Set(back.passages.map((x) => x.side)).size).toBe(2);
    expect(gzipSync(raw).length).toBeLessThan(3 * 1024 * 1024);
  });

  it('keeps what goes on the timeline, in the right place', () => {
    for (const { p, out } of games) {
      const count = (k: string): number => p.tape.events.filter((e) => e.kind === k).length, back = reelsOf(p, about, kits, 7).map((x) => openReel(packReel(x.reel))), all = marksIn(back[back.length - 1]!.whole!);
      expect(all).toEqual(marksIn(wholeMatch(p)));
      expect(all.filter((m) => m.kind === 'goal' || m.kind === 'own').map((m) => m.t)).toEqual(out.report.goals.map((g) => g.t));
      expect(all.filter((m) => m.kind === 'yellow')).toHaveLength(count('yellow')); expect(all.filter((m) => m.kind === 'red')).toHaveLength(count('red'));
      for (const m of all) expect(m.name).not.toBe('');
      for (const r of back) for (const x of r.passages) for (const g of x.goals) expect(marksIn(x).some((m) => m.t === g.t && m.id === g.id)).toBe(true);
      // film from before they were kept still has its goals
      const { marks: _, ...old } = wholeMatch(p); expect(marksIn(old)).toHaveLength(out.report.goals.length);
    }
  });

  it('refuses film it cannot read', () => {
    const raw = packReel(reelsOf(games.find((g) => g.out.report.goals.length)!.p, about, kits, 7)[0]!.reel);
    expect(() => openReel(raw.slice(0, raw.length - 50))).toThrow(/damaged/);
    raw[0] = 9; expect(() => openReel(raw)).toThrow(/another version/);
  });
});
