/** Decides who is in the library.   node plan.mjs <folder>   writes <folder>/plan.json, adding to the men already there.
 * To make the library bigger, raise the numbers in NEED and run it on an empty folder: it starts from the men already in the game. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { invent } from './people.mjs';
import { PER_SHEET } from './sheet.mjs';
/** Most men of each kind that any of eight ten-season careers needed: [seen from 18, from 25, only at 33]. */
const NEED = { north: [547, 277, 80], black: [201, 120, 32], mixed: [100, 54, 19], south: [83, 66, 22], maghreb: [26, 22, 8], desi: [19, 9, 4], asia: [14, 17, 6] };
const folder = process.argv[2], file = `${folder}/plan.json`, library = new URL('library/', import.meta.url).pathname;
const read = (name) => { const f = [`${folder}/${name}`, `${library}${name}`].find(existsSync); return f && JSON.parse(readFileSync(f, 'utf8')); };
const plan = read('plan.json') ?? [], have = plan.flatMap((s) => s.men);
// a man whose boyhood picture had to be dropped counts from twenty-five, so top up the boys
const bones = read('bones.json') ?? plan.flatMap((s) => s.men.map((m) => ({ group: m.group, first: s.first })));
const made = (g, f) => bones.filter((m) => m.group === g && m.first === f).length;
const fresh = [];
for (const first of [0, 1, 2]) {
  const list = Object.entries(NEED).flatMap(([g, n]) => Array(Math.max(0, n[first] - made(g, first))).fill(g)), size = PER_SHEET[first];
  // whole sheets only: round to the nearest one, topping up with the commonest kind
  const want = Math.round(list.length / size) * size;
  while (list.length < want) list.unshift('north');
  while (list.length > want) list.shift();
  const men = invent(list, `library-${plan.length}-${first}`, [...have, ...fresh.flatMap((s) => s.men)]);
  for (let i = 0; i < men.length; i += size) fresh.push({ first, men: men.slice(i, i + size) });
}
// spread every kind evenly through the run, so a library cut short is still a balanced one
const kin = (s) => fresh.filter((x) => x.first === s.first && x.men[0].group === s.men[0].group);
const order = fresh.map((s) => ({ at: (kin(s).indexOf(s) + 0.5) / kin(s).length, s })).sort((a, b) => a.at - b.at).map((x) => x.s);
for (const s of order) plan.push({ file: `sheet_${String(plan.length).padStart(3, '0')}.png`, ...s });
writeFileSync(file, JSON.stringify(plan));
const tally = {};
for (const s of plan) for (const m of s.men) tally[`${m.group} from ${[18, 25, 33][s.first]}`] = (tally[`${m.group} from ${[18, 25, 33][s.first]}`] ?? 0) + 1;
console.log(plan.length, 'sheets,', plan.reduce((n, s) => n + s.men.length, 0), 'men;', order.length, 'to draw;', JSON.stringify(tally));
