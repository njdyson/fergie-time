/** What the coach makes of one of ours. */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { coachAt, lookAt, noteSeen, W } from './store.ts';
import { Meter, plural, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { cannotLook, figuresFor, matchFigures, reportOn, ROUNDS, TEST, training, type Figure, type Score } from '../world/coaching.ts';
import type { Player } from '../world/player.ts';
import { reportRead } from '../world/news.ts';
import { matchesIn } from '../world/seen.ts';
import { coachOf } from '../world/staff.ts';
import { Words } from './words.tsx';
import { onPlayer } from '../talk/words.ts';
import { ordinal } from '../world/week.ts';

export function CoachView({ p }: { p: Player }): JSX.Element {
  const w = W(), s = coachOf(w), t = training(w), r = reportOn(w, p), no = cannotLook(w, p), busy = !!t?.due.includes(p.id), at = coachAt.value;
  useEffect(() => { if (r && !busy) noteSeen((x) => reportRead(x, 'coach', p.id)); });
  return (
    <section class="panel">
      <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>{s.first} {s.last}</h2><p class="small mist">Your coach</p></div></div>
      <div class="says" role="status">{busy ? <p class="mist">{s.first} is putting him through his paces<span class="dots" aria-hidden="true" /></p> : r ? <Words s={s} x={onPlayer(w, p, r)} plain={r.say.map((x, i) => <p key={i}>{i === 0 ? <b>{x}</b> : x}</p>)} /> : <p class="mist">Shall I have a proper look at him? I will put him through the drills with the rest of the squad and tell you what I see.</p>}</div>
      {busy && at && <div style="margin-top:12px"><Meter v={at.done / Math.max(1, at.of)} colour="var(--lamp)" label="Progress" /></div>}
      {!busy && <div class="row wrap" style="margin-top:12px"><button class="btn" disabled={!!no} onClick={() => lookAt(p.id)}>{r ? 'Look at him again' : 'Take a look at him'}</button>{no && <span class="small mist">{no}.</span>}</div>}
      {r && !busy && <details class="more"><summary>What he saw</summary><Figures p={p} rounds={r.rounds} /></details>}
    </section>
  );
}

const pct = (x: number): string => `${Math.round(100 * x)}%`;
/** One result: the number that matters, and what it came from. */
export function show(k: Figure['k'], s: Score): [string, string] {
  if (k === 'quick') return [`${(3 / s.v).toFixed(2)}s`, ''];
  if (k === 'lasts') return [`${s.ok} of ${s.n}`, `${pct(s.v)} of top pace`];
  return [pct(s.ok / s.n), `${s.ok} of ${s.n}`];
}
const average = (f: Figure): string => (f.k === 'quick' ? `${(3 / f.avg.v).toFixed(2)}s` : f.k === 'lasts' ? `${Math.round(f.avg.share * f.him.n)} of ${f.him.n}` : pct(f.avg.share));
/** Drills where how it was struck says more than whether it came off. */
const STRUCK: Array<Figure['k']> = ['pass', 'cross', 'shoot', 'save'], q = (v: number): string => (100 * v).toFixed(1);
export const WHAT: Record<Figure['k'], string> = { quick: 'Thirty metres', lasts: 'Sprints before he fades', pass: 'Passes on target', cross: 'Crosses on the spot', shoot: 'Shots scored', beat: 'Times he got past', tackle: 'Times he stopped him', save: 'Shots kept out' };

function Figures({ p, rounds }: { p: Player; rounds: number }): JSX.Element {
  const w = W(), fs = figuresFor(w, p), ms = matchFigures(w, p), who = p.pos[0] === 'GK' ? 'keepers' : 'outfield players';
  return (
    <div class="col figures" style="gap:14px;margin-top:8px">
      <div class="scroll"><table><thead><tr><th>In training<Info about="the drills" text={`Quality is out of 100 and rates the pass, cross, shot or save itself, whatever luck made of it. Places go by quality where there is one.\nDrills don't show vision, positioning or heading.${rounds < ROUNDS ? '\nHe can hold another session after each match.' : ''}`} /></th><th class="r">Him</th><th class="r">Our average</th><th class="r">Our best</th></tr></thead><tbody>{fs.map((f) => {
        const cell = (main: string, v: number, ...under: string[]): JSX.Element => <td class="r num">{main}{[...under, STRUCK.includes(f.k) ? `quality ${q(v)}` : ''].filter(Boolean).map((x) => <div key={x} class="tiny haze">{x}</div>)}</td>;
        const [him, him2] = show(f.k, f.him), [best, best2] = show(f.k, f.best.score);
        return <tr key={f.k}><td><b>{TEST[f.k].name}</b><div class="tiny haze">{WHAT[f.k]}</div><div class="tiny mist">{ordinal(f.place)} of {f.of}</div>{f.early && <div class="tiny amber">Too early to trust</div>}</td>{cell(him, f.him.v, him2)}{cell(average(f), f.avg.v)}{cell(best, f.best.score.v, f.best.name, best2)}</tr>;
      })}</tbody></table></div>
      <p class="tiny haze">From {plural(rounds, 'session')}, among our {who}.</p>
      {ms.length > 0 && <table><thead><tr><th>In matches</th><th class="r">Him</th>{ms.some((m) => m.usual) && <th class="r">Usual<Info about="what is usual" text="The average man in his position across both divisions." /></th>}</tr></thead><tbody>{ms.map((m) => <tr key={m.label}><td style="white-space:normal">{m.label}{m.early && <span class="tiny amber"> Too early to trust</span>}</td><td class="r num">{m.him}</td>{ms.some((x) => x.usual) && <td class="r num">{m.usual ?? '-'}</td>}</tr>)}</tbody></table>}
      {ms.length > 0 && <p class="tiny haze">From {plural(Math.round(matchesIn(p.seen)), 'full match', 'full matches')}.</p>}
    </div>
  );
}
