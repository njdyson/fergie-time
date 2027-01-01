/** npm run lab:aides: seasons of made-up results under three kinds of manager, to see what the staff make of each. No matches are played. */
import { makeRng, chance, rand } from '../src/engine/rng.ts';
import { allOfThem, factOf, goesWith, knownOf, signedOn, spirits, staffAfterMatch, suggests, walksOut, weekWas } from '../src/world/aides.ts';
import { openBackroom, putInCharge } from '../src/world/backroom.ts';
import { clubOf, squadOf } from '../src/world/brains.ts';
import type { Report } from '../src/world/report.ts';
import { assistantOf, coachesOf, coachOf, scoutNo } from '../src/world/staff.ts';
import { createWorld, landFriendlies, takeCharge } from '../src/world/world.ts';

const base = createWorld('aides', 'Lab'); landFriendlies(base, []); takeCharge(base, base.clubs[4]!.id); openBackroom(base);
// how often he takes an idea, changes the week, signs the scouts' men; and his chance of winning and losing
const KINDS = { listens: [0.7, 0.1, 0.8, 0.45, 0.28], ordinary: [0.4, 0.35, 0.5, 0.38, 0.36], 'no key, leaves them to it': [0, 0.1, 0.5, 0.38, 0.36], deaf: [0.03, 0.9, 0, 0.2, 0.6] } as const;
for (const [name, [take, change, sign, win, lose]] of Object.entries(KINDS)) {
  const moods: number[] = [], known: number[] = []; let warned = 0, out = 0, n = 0; const notes: string[] = [];
  for (let k = 0; k < 40; k++) {
    const w = structuredClone(base), r = makeRng(`${name}${k}`), c = clubOf(w, w.me), f = w.fixtures.find((x) => x.home === w.me)!;
    w.staff!.forEach((s, i) => { s.look = Math.floor(rand(r) * 1e9) + i; });
    for (w.md = 0; w.md < 36; w.md++) {
      weekWas(w, chance(r, change));
      if (!name.startsWith('no key')) for (const s of [assistantOf(w), coachOf(w)]) if (chance(r, 0.5)) { if (chance(r, take)) goesWith(w, s, 'Idea'); else suggests(w, s, 'Idea'); }
      if (w.md % 12 === 2 && chance(r, sign)) { const p = squadOf(w, c)[k % 20]!; w.dossiers = [{ player: p.id, by: scoutNo(w, w.md % 3).last }]; signedOn(w, p); }
      const x = rand(r), us = x < win ? 2 : x < 1 - lose ? 1 : 0; c.form = [...c.form, us === 2 ? 'W' : us ? 'D' : 'L'].slice(-6) as typeof c.form;
      staffAfterMatch(w, f, { score: [us, 1], lines: [] } as unknown as Report); moods.push(...w.staff!.map((s) => spirits(s, w)));
      if (w.md === 17 && name === 'deaf' && coachesOf(w).length > 1) putInCharge(w, coachesOf(w)[1]!.id);
    }
    warned += w.inbox.filter((m) => m.title.endsWith('thinking of leaving')).length; if (name === 'deaf' && k % 2) allOfThem(w, 'down');
    out += walksOut(w).length; n += w.staff!.length; known.push(...w.staff!.map((s) => knownOf(s).length));
    if (!k) for (const s of w.staff!.slice(0, 3)) notes.push(`  ${s.job}: ${s.inner!.mem.map((m) => `${factOf(m)} ${m.v}`).join('; ')}`);
  }
  moods.sort((a, b) => a - b); const q = (v: number): string => moods[Math.floor(v * moods.length)]!.toFixed(2);
  console.log(`${name}: mood ${q(0.05)} ${q(0.5)} ${q(0.95)}, warnings ${(warned / 40).toFixed(2)} a season, leave ${(out / 40).toFixed(2)}, traits known ${(known.reduce((a, b) => a + b, 0) / n).toFixed(2)}`); notes.forEach((x) => console.log(x));
}
