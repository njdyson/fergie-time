/** The scouts and what each is on, and their reports on single players. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, go, theNorms, W } from './store.ts';
import { Face, money, PlayerLink, PosTag, StaffFace, Meter } from './kit.tsx';
import { Words } from './words.tsx';
import { onFollowed } from '../talk/words.ts';
import { Info } from './hint.tsx';
import { FilmButton } from './scoutfilm.tsx';
import { talkTo } from './talk.tsx';
import { character, scoutNo, scoutsOf } from '../world/staff.ts';
import { asking } from '../world/market.ts';
import type { Player } from '../world/player.ts';
import { inBrief, judged, onRecord, SCOUTS, wanted } from '../world/scouting.ts';
import { grade, LOOKS, matchesIn, rank, type Mark, type Trait } from '../world/seen.ts';
import { title } from '../world/style.ts';

export const GRADES = 'The scout\'s own judgement beside others in the position, across both divisions.\nA | among the best\nB | better than most\nC | about average\nD | below most\nE | among the weakest\nA plus or a minus is the upper or lower end.\nA faded grade with a question mark means he has not seen enough to be sure.';
/** One grade. Faded until he has seen enough. */
export function Grade({ m, k }: { m: Mark; k?: Trait }): JSX.Element {
  const g = grade(m.z), shaky = m.sure < 0.5, say = k ? rank(m.z, k) : '';
  return <span class={`grade ${g[0]}${shaky ? ' shaky' : ''}`} aria-label={`${g.replace('+', ' plus').replace('-', ' minus')}${say ? `, ${say}` : ''}${shaky ? ', not certain' : ''}`}>{g}{shaky ? '?' : ''}</span>;
}

export function YourScouts(): JSX.Element {
  const w = W(), have = scoutsOf(w);
  return (
    <section class="panel"><header><h2>Your scouts</h2>{have.length < SCOUTS && <button class="btn small" onClick={() => go('market', 'staff')}>Hire a scout</button>}</header>
      {!have.length && <p class="empty">You have no scouts, so nobody can go and look at a player for you.</p>}
      <ul class="cols three scouting">{have.map((s, n) => {
        const b = w.briefs?.find((x) => x.scout === n), j = w.scouts.find((x, i) => (x.scout ?? i) === n), p = j && w.players[j.player];
        return <li key={s.id} class="row top" style="gap:13px;align-items:flex-start"><StaffFace s={s} size={54} /><div class="grow"><b>{s.first} {s.last}</b><div class="small mist">{character(s)}</div>
          <div class="small" style="margin-top:4px">{b ? `Looking for a${/^[aeiou]/.test(wanted(b)) ? 'n' : ''} ${wanted(b)}` : p ? <>Following <PlayerLink p={p} full /></> : <span class="haze">Free</span>}</div>
          {p && <div class="row" style="margin-top:6px"><div class="grow"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></div><button class="btn quiet small" onClick={() => act((x) => { x.scouts = x.scouts.filter((y) => y.player !== p.id); })}>Call him back</button></div>}
          <button class="btn small" style="margin-top:8px" onClick={() => talkTo(s.id)}>Talk to him</button></div></li>;
      })}</ul>
    </section>
  );
}

/** Men a scout has followed, or is following now. */
export function PlayerReports(): JSX.Element {
  const w = W(), [open, setOpen] = useState(''), on = w.scouts.map((j, i) => ({ id: j.player, scout: scoutNo(w, j.scout ?? i).last, done: false }));
  const all = [...on, ...[...(w.dossiers ?? [])].reverse().filter((d) => !on.some((x) => x.id === d.player)).map((d) => ({ id: d.player, scout: d.by, done: true }))].filter((x) => w.players[x.id]);
  return (
    <section class="panel"><header><h2>Reports on single players{all.length > 0 && <Info about="the grades" text={GRADES} />}</h2></header>
      {all.length ? <ul class="list">{all.map((x) => <One key={x.id} p={w.players[x.id]!} by={x.scout} done={x.done} open={open === x.id} flip={() => setOpen(open === x.id ? '' : x.id)} />)}</ul>
        : <p class="empty">None yet. Send a scout from a player's profile to get to know him. He learns most in the weeks the player gets a game.</p>}
    </section>
  );
}

function One({ p, by, done, open, flip }: { p: Player; by: string; done: boolean; open: boolean; flip: () => void }): JSX.Element {
  const w = W(), c = w.clubs.find((x) => x.squad.includes(p.id)), ms = judged(w, p), listed = w.shortlist.includes(p.id);
  return (
    <li><button style="width:100%" aria-expanded={open} onClick={flip}><span class="row"><Face p={p} size={52} /><span class="grow"><b>{p.first} {p.last}</b> <PosTag pos={p.pos[0]!} /> {c?.id === w.me ? <span class="tag good">Ours now</span> : done ? <span class="tag good">Report in</span> : <span class="tag">Still watching</span>}
      <div class="small mist">{title(p, theNorms())}, {p.age}{c ? `, ${c.name}` : ', no club'}</div><div class="small" style="margin-top:3px">{inBrief(ms)}</div></span><span class="small mist num nowrap">{c ? money(asking(w, c, p)) : 'Free'}</span></span></button>
      {open && <div class="col" style="padding:12px 0 4px">
        <div class="note"><Words s={w.staff?.find((s) => s.job === 'scout' && s.last === by)} x={onFollowed(w, p, done)} plain={null} /></div>
        <div class="marks">{ms.map((m) => <div key={m.k} class="row between small"><span>{LOOKS[m.k].name}</span><Grade m={m} k={m.k} /></div>)}</div>
        <Saw p={p} />
        <div class="row wrap"><PlayerLink p={p} full /><FilmButton id={p.id} /><button class="btn small" onClick={() => act((x) => { x.shortlist = listed ? x.shortlist.filter((i) => i !== p.id) : [...x.shortlist, p.id]; })}>{listed ? 'Take off shortlist' : 'Add to shortlist'}</button>
          {done && <button class="btn quiet small" onClick={() => act((x) => { x.dossiers = (x.dossiers ?? []).filter((d) => d.player !== p.id); })}>Put the report away</button>}<span class="small haze">From {by}</span></div>
      </div>}
    </li>
  );
}

/** The figures behind the grades, for judging him yourself. */
function Saw({ p }: { p: Player }): JSX.Element {
  const [open, setOpen] = useState(false), n = Math.round(matchesIn(p.seen) * 10) / 10;
  return <details class="more" style="margin-top:0" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary>What he saw</summary>{open && <div class="figures" style="margin-top:6px">
    <table><thead><tr><th>In matches<Info about="these columns" text={'Him | how he has done for his own club\nUsual | the average man in his position across both divisions'} /></th><th class="r">Him</th><th class="r">Usual</th></tr></thead>
      <tbody>{onRecord(W(), p).map((l) => <tr key={l.label}><td style="white-space:normal">{l.label}</td><td class="r">{l.club ?? '-'}</td><td class="r">{l.usual ?? '-'}</td></tr>)}</tbody></table>
    <p class="tiny haze" style="margin-top:8px">{n} {n === 1 ? 'match' : 'matches'}.</p></div>}</details>;
}
