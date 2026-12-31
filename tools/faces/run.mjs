/** Draws every planned sheet that is missing.   node run.mjs <folder> <most dollars to spend> [how many sheets]   Safe to stop and start again.
 * Sheets whose men are already in the game (library/plan.json) are never drawn again. */
import { existsSync, readFileSync } from 'node:fs';
import { Broke, draw } from './sheet.mjs';
const [, , folder, most, count = '9999'] = process.argv;
const plan = JSON.parse(readFileSync(`${folder}/plan.json`, 'utf8')), log = `${folder}/usage.log`;
const spent = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).cost, 0) : 0);
const library = new URL('library/plan.json', import.meta.url), shipped = new Set(existsSync(library) ? JSON.parse(readFileSync(library, 'utf8')).map((s) => s.file) : []);
const missing = (s) => !shipped.has(s.file) && !existsSync(`${folder}/${s.file}`);
const chosen = process.env.ONLY ? process.env.ONLY.split(',').map((i) => plan[Number(i)]) : plan;
const todo = chosen.filter(missing).slice(0, Number(count));
let stop = '', done = 0, busy = 0;
async function hand() {
  while (todo.length && !stop) {
    // leave room for the sheets still being drawn
    if (spent() + (busy + 1) * 0.055 > Number(most)) { stop = `reached the limit of $${most}`; break; }
    const s = todo.shift(); busy++;
    try { await draw(s.men, 'painted', `${folder}/${s.file}`, log, 'high', s.first); done++; } catch (e) {
      if (e instanceof Broke) stop = `the account is out of credit: ${e.message}`;
      else console.log('failed', s.file, String(e.message).slice(0, 160));
    }
    busy--;
  }
}
await Promise.all(Array.from({ length: 12 }, hand));
console.log(`drew ${done}, spent $${spent().toFixed(2)} in all, ${plan.filter(missing).length} still missing${stop ? `. Stopped: ${stop}` : ''}`);
