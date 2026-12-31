/** Draws the people who work for the manager: older men, 35 to 70, one picture each, 24 to a sheet.
 * node staff.mjs <folder> <most dollars to spend> [words]   Writes staff.json and staff_0.png onwards. Sheets already there are not drawn again.
 * With "words" it only writes staff.json and prints the first request, and costs nothing. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { eyeColour, invent, rng } from './people.mjs';
import { ask, page } from './sheet.mjs';
const [, , folder, most, only] = process.argv, PER = 24, SHEETS = 4;
const MIX = { north: 52, black: 13, south: 10, mixed: 9, maghreb: 5, asia: 4, desi: 3 };
const w = (s) => s.split('|');
/** Up to what age, how it is cut, and how grey it is. */
const HAIR = [
  [45, w('short back and sides|receding short hair|neat side parting|shaved head|short textured crop|swept back off a high forehead'), w('a first touch of grey at the temples|no grey yet')],
  [55, w('receding short hair|bald on top with short sides|neat side parting|completely bald|thick swept-back hair|short crew cut|thinning hair combed over'), w('greying all through|dark on top and grey at the sides|salt and pepper')],
  [99, w('bald on top with short sides|completely bald|thin wispy hair combed back|neat short side parting|thick swept-back hair|close-cropped and receding|untidy collar-length hair'), w('silver grey|white|iron grey')],
];
const COILED = ['black', 'mixed'], TIGHT = w('low cut|receding very short hair|completely bald|shaved head|short neat afro|bald on top with short sides');
const BEARD = w('clean shaven|clean shaven|clean shaven|clean shaven|light stubble|short neat beard|full beard|heavy moustache|goatee');
const AGED = [[45, 'fine lines round the eyes, still fit but no longer a player'], [55, 'lined forehead, creases beside the mouth, softer jaw'], [63, 'deep lines, bags under the eyes, loosening jowls'], [99, 'an old man: deeply wrinkled weathered skin, sagging jowls, thin neck, bushy eyebrows']];
const EXTRA = w('|||||wire-rimmed glasses|thick black-framed glasses|a broken veined nose|sun-weathered skin');
const below = (table, age) => table.find((t) => age < t[0]);
const file = `${folder}/staff.json`;
mkdirSync(folder, { recursive: true });
if (!existsSync(file)) {
  const r = rng('staff'), pick = (a) => a[Math.floor(r() * a.length)], groups = Object.entries(MIX).flatMap(([g, n]) => Array(n).fill(g));
  const players = JSON.parse(readFileSync(new URL('library/plan.json', import.meta.url), 'utf8')).flatMap((s) => s.men);
  const men = invent(groups, 'staff', players).slice(-groups.length).map((m, i) => {
    // every age from 35 to 70 turns up, spread through every kind of man
    const age = 35 + ((i * 13) % 36), [, cuts, greys] = below(HAIR, age), cut = pick(COILED.includes(m.group) ? TIGHT : cuts), bare = cut === 'completely bald' || cut === 'shaved head';
    return { ...m, age, cut: bare ? cut : `${cut}, ${age < 55 ? `${m.colour}, ` : ''}${pick(greys)}`, beard: pick(BEARD), aged: below(AGED, age)[1], extra: pick(EXTRA) };
  });
  for (let i = men.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [men[i], men[k]] = [men[k], men[i]]; }
  writeFileSync(file, JSON.stringify(men));
}
const men = JSON.parse(readFileSync(file, 'utf8'));
const line = (m, i) => `${i + 1}. AGED ${m.age}. ${m.from}, ${m.build}, ${m.skin}. HEAD: ${m.shape}. NOSE: ${m.nose}. EYES: ${eyeColour(m, i)} ${m.eyes}, ${m.brow}. ${m.ears}, ${m.mouth}${m.mark ? `, ${m.mark}` : ''}. AGE SHOWS: ${m.aged}. EXPRESSION: ${m.look}. HAIR: ${m.cut}. FACIAL HAIR: ${m.beard}${m.beard === 'clean shaven' || m.age < 45 ? '' : ', greying like his hair'}.${m.extra ? ` ALSO: ${m.extra}.` : ''}`;
const WHO = 'Every cell is a DIFFERENT man. These are football coaches, scouts and assistant managers, not players, aged from 35 to 70. The age given for each man matters most: a man of 65 must look 65, with the lines, jowls, thinning hair and grey described, and nobody is flattered or made younger. The twenty-four men are strangers who share a club';
const ORDER = 'row 1: men 1 to 6, row 2: men 7 to 12, row 3: men 13 to 18, row 4: men 19 to 24';
const request = (k) => page(WHO, ORDER, men.slice(k * PER, (k + 1) * PER).map(line), 'painted');
if (only === 'words') console.log(request(0));
else {
  const log = `${folder}/staff.log`, spent = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).cost, 0) : 0);
  if (!(Number(most) > 0)) throw new Error('Say how many dollars it may spend.');
  for (let k = 0; k < SHEETS; k++) {
    const out = `${folder}/staff_${k}.png`;
    if (existsSync(out)) continue;
    if (spent() + 0.08 > Number(most)) { console.log(`stopped at the limit of $${most}`); break; }
    await ask(request(k), out, log, 'high'); console.log(out);
  }
  console.log(`spent $${spent().toFixed(2)}`);
}
