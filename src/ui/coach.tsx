/** What the coach makes of one of ours. */
import type { JSX } from 'preact';
import { coachAt, lookAt, W } from './store.ts';
import { Meter, plural, StaffFace } from './kit.tsx';
import { cannotLook, reportOn, ROUNDS, standing, SURE, TEST, training, type CoachMark } from '../world/coaching.ts';
import type { Player } from '../world/player.ts';
import { coachOf } from '../world/staff.ts';

const place01 = (z: number): number => Math.max(0.03, Math.min(0.97, 0.5 + z / 5));

export function CoachView({ p }: { p: Player }): JSX.Element {
  const w = W(), s = coachOf(w), t = training(w), r = reportOn(w, p), no = cannotLook(w, p), busy = !!t?.due.includes(p.id), at = coachAt.value, gk = p.pos[0] === 'GK';
  return (
    <section class="panel">
      <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>{s.first} {s.last}</h2><p class="small mist">Your coach</p></div></div>
      <div class="says" role="status">{busy ? <p class="mist">{s.first} is putting him through his paces<span class="dots" aria-hidden="true" /></p> : r ? r.say.map((x, i) => <p key={i}>{i === 0 ? <b>{x}</b> : x}</p>) : <p class="mist">Shall I have a proper look at him? I will put him through the drills with the rest of the squad and tell you what I see.</p>}</div>
      {busy && at && <div style="margin-top:12px"><Meter v={at.done / Math.max(1, at.of)} colour="var(--lamp)" label="Progress" /></div>}
      {!busy && <div class="row wrap" style="margin-top:12px"><button class="btn" disabled={!!no} onClick={() => lookAt(p.id)}>{r ? 'Look at him again' : 'Take a look at him'}</button>{no && <span class="small mist">{no}.</span>}</div>}
      {r && !busy && <details class="more"><summary>What he saw</summary>
        <div class="col" style="gap:11px;margin-top:8px">{r.marks.map((m) => <Bar key={m.k} m={m} gk={gk} />)}</div>
        <p class="tiny haze" style="margin-top:10px">{gk ? 'Compared with our other keepers' : 'Compared with our other outfield players. The middle of a bar is average for us'}. From {plural(r.rounds, 'session')}{r.rounds < ROUNDS ? ', and he can hold another after each match' : ''}. Drills don't show vision, positioning or heading, so he won't guess at those.</p>
      </details>}
    </section>
  );
}
function Bar({ m, gk }: { m: CoachMark; gk: boolean }): JSX.Element {
  const at = standing(m, gk);
  return (
    <div><div class="row between small"><b>{TEST[m.k].name}</b><span class="mist" style="text-align:right">{at}</span></div>
      {!gk && <div style="height:7px;border-radius:4px;background:var(--seat);margin:4px 0;overflow:hidden" role="img" aria-label={`${TEST[m.k].name}: ${at}`}><i style={{ display: 'block', height: '100%', borderRadius: '4px', width: `${place01(m.z) * 100}%`, background: 'var(--us)', opacity: m.sure < SURE ? 0.35 : 0.45 + 0.55 * m.sure }} /></div>}
      <div class="tiny haze">He {TEST[m.k].tell(m.score)}.</div></div>
  );
}
