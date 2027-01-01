/** The academy: name a position, see the lads we have there beside the man who plays there now, and sign the one you like. */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { act, askFor, me, openPlayer, say, trialsAt, W } from './store.ts';
import { Face, Meter, money, PosTag, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { show, WHAT } from './coach.tsx';
import { coachOnLad, early, firstSight, firstWage, LOOKS, potAt, signLad, testsAt, type Lad, type Pot } from '../world/academy.ts';
import { TEST } from '../world/coaching.ts';
import { nationName } from '../world/names.ts';
import { jobName } from '../world/places.ts';
import { titleOf, youthCoachOf } from '../world/staff.ts';
import type { Pos } from '../engine/types.ts';

const LINES: Array<[string, Pos[]]> = [['In goal', ['GK']], ['Defence', ['LB', 'CB', 'RB']], ['Midfield', ['DM', 'CM', 'AM', 'LM', 'RM']], ['Attack', ['LW', 'ST', 'RW']]];
/** Kept while you look at another page. */
const at = signal<Pos | null>(null);
const ABOUT = `Lads of 16 to 18 from the club's own youth side. Ask again later in the season and you see the same ones, a little further on. Each season brings one or two more in every position, and a lad nobody has signed leaves before he turns nineteen.\nThe trial | every lad gets the same goes at each drill as your own man. The more often you look, the more goes they have had, up to ${LOOKS} trials.`;

export function Youth(): JSX.Element {
  const w = W(), s = youthCoachOf(w), pos = at.value, pot = pos && potAt(w, pos), busy = pos ? trialsAt.value[pos] : undefined, seen = (x: Pos): number => potAt(w, x)?.lads.length ?? 0;
  return (
    <div class="stack">
      <section class="panel"><header><h2>Who do you need?<Info about="the academy" text={ABOUT} /></h2></header>
        <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><b>{s.first} {s.last}</b><p class="small mist">{titleOf(w, s)}</p>
          <div class="says" style="margin-top:8px" role="status">{!pos || !pot ? <p>Where are you short? Name a position and I will show you the lads we have there.</p> : pot.due ? <p>I am having a look at them now<span class="dots" aria-hidden="true" /></p> : <p>{told(pos, pot)}</p>}</div></div></div>
        <div class="askfor">{LINES.map(([line, of]) => <div key={line} role="group" aria-label={line}><span class="small haze">{line}</span><div class="row wrap">{of.map((x) => <button key={x} class="btn" aria-label={jobName(x)} aria-pressed={x === pos} onClick={() => { at.value = x; askFor(x); }}><span class="hide-s">{jobName(x)}</span><span class="hide-l">{x}</span>{seen(x) > 0 && <span class="haze num" data-tip="Lads he has shown you this season">{seen(x)}</span>}</button>)}</div></div>)}</div>
      </section>
      {pos && pot && (pot.due ? <section class="panel"><Meter v={busy ? busy.done / Math.max(1, busy.of) : 0} colour="var(--lamp)" label="Progress" /></section> : <>
        {pot.md < w.md && pot.lads.length > 0 && <div class="row wrap"><button class="btn" onClick={() => askFor(pos)}>Look at them again</button><span class="small mist">They have trained since you last saw them.</span></div>}
        <div class="cols three">{pot.lads.map((l) => <Card key={l.p.id} l={l} pos={pos} pot={pot} />)}</div>
      </>)}
    </div>
  );
}
function told(pos: Pos, pot: Pot): string {
  const n = pot.lads.length, many = `${jobName(pos).toLowerCase()}s`;
  return !n ? `I have no more ${many} for you this season. There will be somebody new next year.` : n === 1 ? `This is the only ${jobName(pos).toLowerCase()} we have.` : `These are the ${many} we have. See what you think.`;
}

function Card({ l, pos, pot }: { l: Lad; pos: Pos; pot: Pot }): JSX.Element {
  const w = W(), p = l.p, c = me(), man = pot.ours ? w.players[pot.ours.id] : undefined, like = firstSight(p), [what, why] = coachOnLad(w, pos, l), ks = testsAt(pos).filter((k) => l.trial[k]);
  const take = (): void => { const r = act((x) => signLad(x, pos, p.id)); say(r.say, !r.ok); };
  return (
    <section class="panel lad">
      <div class="row top" style="gap:14px"><Face p={p} size={92} club={c} /><div class="grow"><h2>{p.first} {p.last}</h2>
        <p class="small mist">{p.age}, {nationName(p.nation)}, {p.height.toFixed(2)}m, {p.foot > 0 ? 'right' : 'left'} footed</p>
        <div class="row wrap" style="gap:5px;margin-top:7px">{p.pos.map((x, i) => <PosTag key={x} pos={x} off={i > 0} />)}</div>
        {like && <p class="small" style="margin-top:7px">{like}</p>}</div></div>
      <div class="says"><p><b>{what}</b> {why}</p></div>
      <div class="figures"><table><thead><tr><th>{l.looks > 1 ? `${l.looks} trials` : 'His trial'}</th><th class="r">Him</th>{man && <th class="r"><button class="link" data-tip={`Your ${jobName(pos).toLowerCase()} now`} onClick={() => openPlayer(man.id)}>{man.last}</button></th>}</tr></thead>
        <tbody>{ks.map((k) => { const s = l.trial[k]!, o = pot.ours?.trial[k], [v, of] = show(k, s); return <tr key={k}><td><b>{TEST[k].name}</b><div class="tiny haze">{WHAT[k]}</div>{early(k, s) && <div class="tiny amber">Too early to trust</div>}</td><td class="r num"><b>{v}</b>{of && <div class="tiny haze">{of}</div>}</td>{man && <td class="r num mist">{o ? <>{show(k, o)[0]}{show(k, o)[1] && <div class="tiny haze">{show(k, o)[1]}</div>}</> : '-'}</td>}</tr>; })}</tbody></table></div>
      <div class="row between wrap foot"><span class="small mist">{money(firstWage(p))} a week for three seasons</span><button class="btn main" onClick={take}>Sign him</button></div>
    </section>
  );
}
