import { describe, expect, it } from 'vitest';
import { backroomSummer, hire, letGo } from '../backroom.ts';
import { clubOf } from '../brains.ts';
import { character, manner, setApart } from '../manners.ts';
import { scoutsOf, type Staff } from '../staff.ts';
import type { World } from '../types.ts';
import { createWorld, takeCharge } from '../world.ts';

const start = (seed: string, c = 4): World => { const w = createWorld(seed, 'Tester'); takeCharge(w, w.clubs[c]!.id); return w; };
/** The separate things said about him. */
const bits = (s: Staff): string[] => character(s).toLowerCase().split(/\. |\.$|, and /).filter(Boolean);

describe('how the staff are described', () => {
  it('never says the same thing about two who work together, whoever comes and goes', () => {
    const apart = (w: World): void => { const all = w.staff!.flatMap((s) => { const b = bits({ ...s, fresh: undefined, standIn: undefined }); expect(new Set(b).size).toBe(b.length); return b; }); expect(new Set(all).size).toBe(all.length); };
    for (let i = 0; i < 4; i++) {
      const w = start(`apart${i}`, i * 7); clubOf(w, w.me).cash = 99_999; apart(w);
      for (const job of ['scout', 'coach', 'assistant'] as const) { letGo(w, w.staff!.find((s) => s.job === job)!.id); apart(w); const s = w.hands!.find((x) => x.job === job && hire(w, x.id).ok); expect(s).toBeDefined(); apart(w); }
      backroomSummer(w); apart(w);
    }
  });
  it('stays the same for a man, and says nothing about his ability before we know him', () => {
    const w = start('steady'), s = scoutsOf(w)[0]!, was = character(s); setApart(s, w.staff!.filter((x) => x !== s)); expect(character(s)).toBe(was); expect(was.startsWith(manner(s))).toBe(true);
    const k = w.hands![0]!; expect(manner({ ...k, eye: 0.95 })).toBe(manner({ ...k, eye: 0.1 })); expect(character({ ...k, fresh: 3, eye: 0.95 })).toBe(character({ ...k, fresh: 3, eye: 0.1 }));
  });
  it('has plenty of ways to say it', () => {
    const w = start('many'), xs = w.hands!.map((s) => character(s)); expect(new Set(xs).size).toBe(xs.length);
  });
});
