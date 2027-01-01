/**
 * Sets made up seasons beside played ones, for men of 23 to 31 who played 20 matches or more, and learns what is still out.
 * Run it after lab/past.ts has written: node --import tsx lab/level.ts <folder> a,b,c,d [t,t-2] [write]
 * The second list is worlds it does not learn from, to see whether putting it right there helps too.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { COUNTS, groupIn, type Level } from '../src/world/past.ts';
import { LEVEL } from '../src/world/past.data.ts';
import { endYear } from '../src/world/prologue.ts';
import type { Group } from '../src/world/style.ts';
import type { World } from '../src/world/types.ts';

const [dir, learn, test, write] = process.argv.slice(2) as [string, string, string?, string?];
const G: Group[] = ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'], KEYS = [...COUNTS, 'rating'] as const;
interface Sum { n: number; of: Record<string, number> }
/** Totals in one world, told three times so that luck in the making up hardly counts. */
function sums(name: string): Record<string, Sum> {
  const out: Record<string, Sum> = {};
  for (const again of ['', '-again', '-more']) {
    const w = deserialize(readFileSync(`${dir}/${name}.year`)) as World; w.ground = null; w.seed += again; endYear(w);
    for (const p of Object.values(w.players)) for (const l of p.lines) {
      const age = p.age - 1 + l.season; if (l.season > 0 || l.apps < 20 || age < 23 || age > 31) continue;
      const o = out[`${groupIn(p)}${l.season ? ' made' : ' played'}`] ??= { n: 0, of: {} }; o.n++; for (const k of KEYS) o.of[k] = (o.of[k] ?? 0) + l[k];
    }
  }
  return out;
}
const out = (s: Record<string, Sum>, g: Group, k: string): number | null => { const p = s[`${g} played`], m = s[`${g} made`]; if (!p || !m) return null; const a = p.of[k]! / p.n, b = m.of[k]! / m.n; return k === 'rating' ? a - b : p.of[k]! < 60 || !b ? null : Math.log(a / b); };
const show = (title: string, worlds: Array<Record<string, Sum>>): void => {
  console.log(`${title}: made up over played, and the rating's difference`.padEnd(40)); console.log('  ', KEYS.map((k) => k.slice(0, 7).padStart(8)).join(''));
  for (const g of G) console.log(g, KEYS.map((k) => { const v = worlds.map((s) => out(s, g, k)).filter((x) => x !== null), m = v.reduce((a, b) => a + b, 0) / v.length; return (v.length ? (k === 'rating' ? -m : Math.exp(-m)).toFixed(2) : '-').padStart(8); }).join(''));
};
for (const g of G) delete LEVEL[g];
const learned = learn.split(',').map(sums), unseen = test ? test.split(',').map(sums) : []; show('Learned from, before', learned); if (test) show('Unseen, before', unseen);
const level = {} as Level;
// clean sheets and best on the pitch hang on how the whole side's year went, and correcting them overshot in worlds it had not seen
for (const g of G) for (const k of KEYS) {
  if (k === 'cleanSheets' || k === 'motm') continue;
  const v = learned.map((s) => out(s, g, k)).filter((x) => x !== null); if (v.length < 3) continue;
  const m = v.reduce((a, b) => a + b, 0) / v.length, se = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length);
  if (!v.every((x) => Math.sign(x) === Math.sign(m)) || Math.abs(m) < 2 * se || Math.abs(m) < (k === 'rating' ? 0.02 : 0.05)) continue;
  (level[g] ??= {})[k] = Number((k === 'rating' ? m : Math.exp(m)).toFixed(2));
}
console.log('\nput right:', JSON.stringify(level));
Object.assign(LEVEL, level); if (test) show('\nUnseen, after', test.split(',').map(sums));
if (write) { const f = new URL('../src/world/past.data.ts', import.meta.url), s = readFileSync(f, 'utf8'); writeFileSync(f, s.replace(/export const LEVEL = .*;/, `export const LEVEL = ${JSON.stringify(level)} as Level;`)); }
