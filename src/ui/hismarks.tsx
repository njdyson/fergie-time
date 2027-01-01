/** What training says about one of ours: times, weights, and how his goes in the drills came off. */
import type { JSX } from 'preact';
import { go, me, W } from './store.ts';
import { Info } from './hint.tsx';
import { clock } from './ground.tsx';
import { squadOf } from '../world/brains.ts';
import { ENOUGH, FAIR_SEASON, FAIR_WEEK, formAt, GAUGES, measure, placeOf, type Gauge, type Job, type Measure } from '../world/marks.ts';
import type { Player } from '../world/player.ts';
import { dateOf, seasonName } from '../world/season.ts';
import { ordinal } from '../world/week.ts';

const sec = (v: number): string => `${v.toFixed(2)} s`, pct = (ok: number, n: number): string => `${Math.round((100 * ok) / n)}%`;
const TIMED: Array<{ name: string; g: Gauge; show: (v: number) => string }> = [
  { name: 'Top sprint speed', g: GAUGES.top, show: (v) => `${v.toFixed(1)} km/h` }, { name: '10 metres', g: GAUGES.ten, show: sec }, { name: '30 metres', g: GAUGES.thirty, show: sec },
  { name: 'Long run, kept going', g: GAUGES.lasts, show: clock }, { name: 'Long run, distance', g: GAUGES.far, show: (v) => `${Math.round(v).toLocaleString('en-GB')} m` }, { name: 'Squat', g: GAUGES.squat, show: (v) => `${Math.round(v)} kg` },
];
const JOBS: Array<[Job, string, string]> = [
  ['finish1', 'Shots saved, close in', 'On target, one on one'], ['range1', 'Long shots saved', 'On target, 18 to 30 metres'], ['pen1', 'Penalties saved', 'On target'],
  ['finish0', 'Chance conversion', 'One on one with the keeper'], ['range0', 'Long shots on target', 'From 18 to 30 metres'], ['pen0', 'Penalties scored', ''], ['duel0', 'Getting past his man', 'One against one'], ['duel1', 'Stopping his man', 'One against one'],
  ['pass', 'Passes to feet', '12 to 30 metres'], ['cross0', 'Crosses on the spot', ''], ['cross1', 'Crosses met', 'Scored or kept the ball'],
];
/** The date of the match before that week's training. */
const week = (when: number): string => { const day = W().calendar[when % 100]?.day; return day === undefined ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dateOf(Math.floor(when / 100), day)); };

/** Every reading of his season, better always higher. */
function Trend({ m, g, show }: { m: Measure; g: Gauge; show: (v: number) => string }): JSX.Element {
  // a hundredth of a second either way should look like nothing, because it is
  const vs = m.all.map((x) => x.v), mid = (Math.min(...vs) + Math.max(...vs)) / 2, half = Math.max(Math.max(...vs) - mid, 0.02 * mid), n = vs.length, X = (i: number): number => 5 + (110 * i) / (n - 1), Y = (v: number): number => { const t = 0.5 + (v - mid) / (2 * half); return 5 + 22 * (g.up ? 1 - t : t); };
  return (
    <svg viewBox="0 0 120 32" width="100%" height="32" preserveAspectRatio="xMinYMid" role="img" aria-label={`Each time this season: ${vs.map(show).join(', ')}`} style="margin-top:6px;max-width:150px">
      <path d={vs.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')} fill="none" stroke="var(--us)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx={X(n - 1)} cy={Y(vs[n - 1]!)} r="4" fill="var(--us)" stroke="var(--stand)" stroke-width="2" />
      {m.all.map((x, i) => <rect key={i} x={X(i) - 55 / (n - 1)} y="0" width={110 / (n - 1)} height="32" fill="transparent" data-tip={`${show(x.v)}, week after ${week(x.when)}`} />)}
    </svg>
  );
}

export function HisMarks({ p }: { p: Player }): JSX.Element {
  const w = W(), sq = squadOf(w, me()), timed = TIMED.map((t) => ({ ...t, m: measure(p, t.g) })), has = timed.filter((t) => t.m), none = ([['race', 'timed in the sprints'], ['run', 'on a long run'], ['gym', 'in the gym']] as const).filter(([k]) => !p.marks?.[k]?.length).map((x) => x[1]);
  const jobs = JOBS.flatMap(([k, name, about]) => { const f = formAt(p, k); return f ? [{ k, name, about, f }] : []; }), best = (s: number): string => (s === w.season ? 'Season\'s best' : `Best of ${seasonName(s)}`);
  const rated = (q: Player, k: Job): number | null => { const f = formAt(q, k); return f && f.season === w.season && f.n >= FAIR_SEASON ? f.ok / f.n : null; };
  return (
    <>
      <section class="panel"><header><h2>Speed, endurance and strength{has.length > 0 && <Info about="these figures" text="Nobody is at his best every day, so the average of his last six tells you most. Places in the squad go by it." />}</h2></header>
        {has.length > 0 && <div class="tiles">{has.map(({ name, g, show, m }) => {
          const at = placeOf(p, sq, (q) => measure(q, g)?.usual ?? null, g.up);
          return <div key={name} class="tile"><div class="small mist">{name}</div><b class="num">{show(m!.best)}</b><div class="tiny haze">{best(m!.season)}</div>
            {m!.all.length > 1 && <Trend m={m!} g={g} show={show} />}
            <div class="small" style="margin-top:6px">Last effort <span class="num nowrap">{show(m!.last)}</span></div>
            <div class={`small ${m!.n < ENOUGH ? 'haze' : 'mist'}`}>Average <span class="num nowrap">{show(m!.usual)}</span>{at && <div>{ordinal(at.at)} of {at.of} in the squad</div>}</div></div>;
        })}</div>}
        {none.length > 0 && <p class="small mist" style={{ marginTop: has.length ? '12px' : '0' }}>He has not been {none.length < 2 ? none[0] : `${none.slice(0, -1).join(', ')} or ${none[none.length - 1]}`} yet.</p>}
      </section>
      <section class="panel"><header><h2>In the drills{jobs.length > 0 && <Info about="the drills" text={`A few goes are mostly luck, so a rate from fewer than ${FAIR_SEASON} is faded, and a best week needs at least ${FAIR_WEEK}. It also depends on who he was up against.`} />}</h2>{jobs[0] && <span class="tiny haze">{seasonName(Math.max(...jobs.map((j) => j.f.season)))}</span>}</header>
        {jobs.length ? <table class="figs"><thead><tr><th>Drill</th><th class="r">Season</th><th class="r">Best week</th><th class="r">Last effort</th><th class="r">Squad</th></tr></thead><tbody>{jobs.map(({ k, name, about, f }) => {
          const at = f.season === w.season ? placeOf(p, sq, (q) => rated(q, k)) : null, few = f.n < FAIR_SEASON;
          return <tr key={k}><td>{name}{about && <div class="tiny haze">{about}</div>}</td><td class="r num"><b class={few ? 'haze' : undefined}>{pct(f.ok, f.n)}</b><div class="tiny haze nowrap">{f.ok} of {f.n}</div></td><td class="r num nowrap">{f.best ? `${f.best[2]} of ${f.best[1]}` : <span class="haze">-</span>}</td><td class="r num nowrap">{f.last[2]} of {f.last[1]}</td><td class="r num nowrap">{at ? `${ordinal(at.at)} of ${at.of}` : <span class="haze">-</span>}</td></tr>;
        })}</tbody></table>
          : <p class="empty">Nothing yet. What he does in the drills is kept here after every week of training.</p>}
        <div style="margin-top:12px"><button class="link small" onClick={() => go('training', 'men')}>Change what he works on</button></div>
      </section>
    </>
  );
}
