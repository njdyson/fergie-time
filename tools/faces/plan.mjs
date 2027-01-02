/** Decides who is in the library.   node plan.mjs <folder>   writes <folder>/plan.json, adding to the men already there.
 * To make the library bigger, raise the numbers in NEED and run it on an empty folder: it starts from the men already in the game. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { invent } from './people.mjs';
import { PER_SHEET } from './sheet.mjs';
/** Most men of each kind wanted: [seen from 18, from 25, only at 33]. Ten seasons of a career with 32 clubs, as eight test careers needed,
 * and on top of that about 700 for the men who come on to the market from outside the leagues: two seasons of arrivals, whose faces come round again, and ten seasons of those who get signed. */
const NEED = { north: [588, 460, 153], black: [215, 159, 52], mixed: [110, 99, 42], south: [152, 181, 71], maghreb: [35, 43, 15], desi: [19, 10, 4], asia: [24, 48, 23] };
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
