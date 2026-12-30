/** Read a match instead of watching it: node lab/tale.ts <seed> [key|extended] */
import { labMatch, labTeam } from './setup.ts';
import { LiveMatch } from '../src/match/live.ts';
import { commentate } from '../src/match/words.ts';
import { pickClips } from '../src/match/highlights.ts';
import type { MatchEvent } from '../src/engine/types.ts';
const seed = process.argv[2] ?? 'tale';
const m = labMatch(seed, labTeam(seed + 'h', 0.62, '4-3-3'), labTeam(seed + 'a', 0.62, '4-4-2'));
const l = new LiveMatch(m), ev: MatchEvent[] = [];
let bytes = 0, th = 0;
const t0 = performance.now();
const o = l.play((c) => { ev.push(...c.events); bytes += c.pos.byteLength + c.meta.byteLength; th += c.thoughts.length; });
console.log(`${(performance.now() - t0).toFixed(0)} ms, ${(bytes / 1e6).toFixed(1)} MB of tape, ${ev.length} events, ${th} thoughts`);
for (const w of commentate(ev, m, o.half, o.report.flow, o.report)) console.log(w.label.padStart(5), w.kind.padEnd(7), w.text);
for (const k of ['key', 'extended'] as const) { const c = pickClips(ev, o.ticks, k); console.log(k, c.length, 'clips', (c.reduce((a, x) => a + x.b - x.a, 0) / 600).toFixed(1), 'min', c.map((x) => x.kind).join(' ')); }
console.log(o.report.score, o.report.xg, o.report.poss);
