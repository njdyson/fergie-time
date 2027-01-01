import { beforeAll, describe, expect, it } from 'vitest';
import { labMatch, labTeam } from '../../../lab/setup.ts';
import { LiveMatch, type Outcome } from '../live.ts';
import { Tape } from '../tape.ts';
import { openReel, packReel, wholeMatch, type Passage } from '../film.ts';
import { passesOf, passing, trackOf, type Pass } from '../hisday.ts';

describe('one man\'s match', () => {
  let out: Outcome, tape: Tape, whole: Passage, passes: Pass[];
  beforeAll(() => {
    tape = new Tape(); out = new LiveMatch(labMatch('day', labTeam('da', 0.7, '4-3-3'), labTeam('db', 0.55, '4-4-2'))).play((c) => tape.add(c));
    whole = wholeMatch({ tape, words: [], half: out.half, ticks: out.ticks }); passes = passesOf(tape);
  });

  it('agrees with what the engine counted, for everybody who played', () => {
    expect(out.report.lines.some((l) => l.sub)).toBe(true);
    let off = 0, loose = 0;
    for (const l of out.report.lines.filter((x) => x.mins > 0)) {
      const t = trackOf(whole, out.half, l.id)!, sum = (f: 'dist' | 'sprint' | 'mins'): number => t.spells.reduce((a, s) => a + s[f], 0);
      expect(Math.abs(sum('dist') - l.st.dist), `${l.name} ran ${l.st.dist}`).toBeLessThan(5 + 0.02 * l.st.dist);
      // film is kept to the centimetre, so a man running at almost exactly sprinting speed can be counted either way
      expect(Math.abs(sum('sprint') - l.st.sprint), `${l.name} sprinted ${l.st.sprint}`).toBeLessThan(25 + 0.06 * l.st.sprint);
      expect(Math.abs(sum('mins') - l.mins)).toBeLessThan(1.5);
      const secs = t.where.map((w) => w.reduce((a, b) => a + b, 0)), n = secs[0]! + secs[1]!, x = t.mean.reduce((a, m, i) => a + (m ? m.x * secs[i]! : 0), 0) / n;
      expect(Math.abs(n - l.st.nPos)).toBeLessThan(20);
      expect(Math.abs(x - l.st.sumX / l.st.nPos)).toBeLessThan(0.5);
      const ps = passing(passes.filter((p) => p.id === l.id));
      const nods = tape.events.filter((e) => e.kind === 'got' && e.note === 'headerPass' && e.qid === l.id).length;
      const kept = l.st.passesOk - nods;
      expect(ps.kept).toBeLessThanOrEqual(kept); loose += kept - ps.kept;
      expect(ps.tried).toBeLessThanOrEqual(l.st.passes); off += l.st.passes - ps.tried;
      expect(ps.forward + ps.back).toBeLessThanOrEqual(ps.tried);
    }
    // what is missing is headers, and there are not many
    // the engine credits a pass that bounced off its man, and does not say so in an event
    expect(loose / passes.length).toBeLessThan(0.15);
    expect(passes.filter((p) => p.ok).length).toBe(tape.events.filter((e) => e.kind === 'got' && e.note !== 'headerPass').length);
    expect(off / passes.length).toBeLessThan(0.15);
    expect(trackOf(whole, out.half, 'nobody')).toBeNull();
  });

  it('reads the same from the tin, and film without passes still opens', () => {
    const kit = { body: '#000', trim: '#fff', ink: '#fff' }, reel = { half: out.half, kits: [kit, kit] as [typeof kit, typeof kit], seed: 1, passages: [], whole }, id = out.report.lines[3]!.id;
    const back = openReel(packReel({ ...reel, passes }));
    expect(back.passes).toEqual(passes);
    expect(trackOf(back.whole!, back.half, id)).toEqual(trackOf(whole, out.half, id));
    expect(openReel(packReel(reel)).passes).toBeUndefined();
  });
});
