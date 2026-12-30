/** node lab/sheet.ts <seed> <nth goal|t=tick> <out.png> [step] : contact sheet of a passage of play */
import { createRequire } from 'node:module';
import { createMatch, step } from '../src/engine/match.ts';
import { labMatch, labTeam } from './setup.ts';
const require = createRequire('/opt/node22/lib/node_modules/');
const seed = process.argv[2] ?? 'q1', which = process.argv[3] ?? '1', out = process.argv[4]!, gap = Number(process.argv[5] ?? 10);
const S = createMatch(labMatch(seed, labTeam('a' + seed, 0.62), labTeam('b' + seed, 0.62)));
type F = { t: number; b: number[]; own: number; p: number[][]; poss: number; k: string };
const hist: F[] = []; let g = 0; const log: string[] = [];
const target = which.startsWith('t=') ? Number(which.slice(2)) : -1;
while (S.phase !== 'end') {
  step(S);
  hist.push({ t: S.tick, b: [S.ball.x, S.ball.y, S.ball.z], own: S.ball.own, poss: S.poss, k: S.ball.kind, p: S.P.map((p) => [p.x, p.y, p.act, p.off ? 1 : 0, p.pos === 'GK' ? 1 : 0, p.tx, p.ty]) });
  if (hist.length > 24 * gap) hist.shift();
  let done = false;
  for (const e of S.events) { log.push(`${e.t} ${e.kind} ${e.p}->${e.q} ${e.x},${e.y} ${e.v} ${e.note}`); if (e.kind === 'goal' && ++g === Number(which)) done = true; }
  S.events.length = 0; S.thoughts.length = 0;
  if (done || S.tick === target) break;
}
console.log(log.slice(-26).join('\n'), '\ndir', S.dir);
const frames = hist.filter((_, i) => (hist.length - 1 - i) % gap === 0);
const { chromium } = require('playwright');
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1640, height: 1100 } });
await pg.setContent('<body style="margin:0;background:#111"><canvas id=c width=1640 height=1100></canvas>');
await pg.evaluate((fr: F[]) => {
  const c = (document.getElementById('c') as HTMLCanvasElement).getContext('2d')!; const cols = 4, w = 400, h = 262;
  const A = ['-', 'C', 'H', 'T', 's', 'R', 'B', 'P', 'c', 'm', 'X', '', 'D', 'd', '', 'K', ''];
  fr.slice(-16).forEach((f, i) => {
    const ox = (i % cols) * (w + 8), oy = Math.floor(i / cols) * (h + 10), k = 3.8;
    c.save(); c.translate(ox, oy); c.fillStyle = '#1c4a2a'; c.fillRect(0, 0, 399, 258); c.strokeStyle = '#ffffff55';
    c.strokeRect(0, 34 * k - 20.2 * k, 16.5 * k, 40.3 * k); c.strokeRect(105 * k - 16.5 * k, 34 * k - 20.2 * k, 16.5 * k, 40.3 * k); c.beginPath(); c.moveTo(52.5 * k, 0); c.lineTo(52.5 * k, 258); c.stroke();
    f.p.forEach((p, j) => { if (p[3]) return; c.strokeStyle = '#ffffff33'; c.beginPath(); c.moveTo(p[0]! * k, p[1]! * k); c.lineTo(p[5]! * k, p[6]! * k); c.stroke(); c.fillStyle = j < 11 ? '#f55' : '#5af'; c.beginPath(); c.arc(p[0]! * k, p[1]! * k, 5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '9px sans-serif'; c.fillText(j + A[p[2]!]!, p[0]! * k + 5, p[1]! * k - 3); });
    c.fillStyle = '#ff0'; c.beginPath(); c.arc(f.b[0]! * k, f.b[1]! * k, 2.5 + f.b[2]!, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillText(`${f.t} own ${f.own} poss ${f.poss} ${f.k}`, 4, 250); c.restore();
  });
}, frames);
await pg.screenshot({ path: out }); await br.close();
