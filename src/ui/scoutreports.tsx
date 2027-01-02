/** The scouts and what each is on, and their reports on single players. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, go, nextFixture, say, theNorms, W } from './store.ts';
import { Dialog, Face, money, PlayerLink, PosTag, Seg, StaffFace, Meter } from './kit.tsx';
import { Words } from './words.tsx';
import { onFollowed, onYoung } from '../talk/words.ts';
import { midJob, putOn } from '../world/backroom.ts';
import { clubOf } from '../world/brains.ts';
import { onProspect, onTalent, PROSPECT, prospects, type Prospect } from '../world/talent.ts';
import { Info } from './hint.tsx';
import { FilmButton } from './scoutfilm.tsx';
import { talkTo } from './talk.tsx';
import { scoutNo, scoutsOf, type Staff } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { asking, playsFor } from '../world/market.ts';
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

/** What a scout does when he has no assignment. Wherever his name comes up with a job to choose. */
export function DutyPick({ s }: { s: Staff }): JSX.Element {
  const w = W(), [ask, setAsk] = useState(false), put = (k: 'rivals' | 'talent'): void => { act((x) => putOn(x, s.id, k)); setAsk(false); say(k === 'rivals' ? `${s.first} ${s.last} watches the sides you play next.` : `${s.first} ${s.last} looks for good young players.`); };
  return (
    <>
      <Seg label={`What ${s.first} ${s.last} does`} of={[['talent', 'Talent'], ['rivals', 'The next opponent']] as Array<['talent' | 'rivals', string]>} value={s.duty === 'rivals' ? 'rivals' : 'talent'} onPick={(k) => { if (k === s.duty) return; if (k === 'rivals' && midJob(w, s)) setAsk(true); else put(k); }} />
      {ask && <Dialog title={`Put ${s.first} ${s.last} on the next opponent?`} onClose={() => setAsk(false)}><p class="note">He is on an assignment. A scout who is free takes it over, and if nobody is, it ends.</p><div class="row end"><button class="btn quiet" onClick={() => setAsk(false)}>Leave him on it</button><button class="btn main" onClick={() => put('rivals')}>Move him</button></div></Dialog>}
    </>
  );
}

export function YourScouts(): JSX.Element {
  const w = W(), have = scoutsOf(w), f = nextFixture(w);
  return (
    <section class="panel"><header><h2>Your scouts<Info about="what scouts do" text={'The next opponent | he writes the report on the side you play next, and takes no assignments.\nTalent | he looks for good young players. When you give him an assignment he does that first, and then goes back to it.'} /></h2>{have.length < SCOUTS && <button class="btn small" onClick={() => go('market', 'staff')}>Hire a scout</button>}</header>
      {!have.length && <p class="empty">You have no scouts, so nobody can go and look at a player for you.</p>}
      <ul class={`cols scouting ${have.length > 2 ? 'three' : 'even'}`}>{have.map((s, n) => {
        const b = w.briefs?.find((x) => x.scout === n), j = w.scouts.find((x, i) => (x.scout ?? i) === n), p = j && w.players[j.player];
        return <li key={s.id} class="row top" style="gap:13px;align-items:flex-start"><StaffFace s={s} size={54} /><div class="grow"><b>{s.first} {s.last}</b><div class="small mist">{character(s)}</div>
          <div style="margin-top:8px"><DutyPick s={s} /></div>
          <div class="small" style="margin-top:8px">{b || p ? <><b>On an assignment.</b> {b ? `Looking for a${/^[aeiou]/.test(wanted(b)) ? 'n' : ''} ${wanted(b)}` : <>Following <PlayerLink p={p!} full /></>}</> : s.duty === 'rivals' ? f ? `Watching ${clubOf(w, f.home === w.me ? f.away : f.home).name}` : 'Waiting for the next match' : 'Looking for good young players'}</div>
          {p && <div class="row" style="margin-top:6px"><div class="grow"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></div><button class="btn quiet small" onClick={() => act((x) => { x.scouts = x.scouts.filter((y) => y.player !== p.id); })}>Call him back</button></div>}
          <div class="row wrap" style="margin-top:8px">{s.duty === 'rivals' && !b && !p ? <><button class="btn small" onClick={() => go('room', 'study')}>Read his report</button><button class="btn quiet small" onClick={() => talkTo(s.id)}>Talk to him</button></> : <button class="btn small" onClick={() => talkTo(s.id)}>{b || p ? 'Talk to him' : 'Give him an assignment'}</button>}</div></div></li>;
      })}</ul>
    </section>
  );
}

const HUNCH = `Players of ${PROSPECT} and under that he has seen get a game for somebody else. They are here because he thinks they could play for you one day, they would come, and you could pay for them.\nIt is a hunch. A good scout is right more often, and surer of one he has seen a few times.`;
/** The young players our scouts like the look of. */
export function Prospects(): JSX.Element {
  const w = W(), [open, setOpen] = useState(''), xs = prospects(w), on = onTalent(w).length > 0;
  return (
    <section class="panel"><header><h2>Good young players<Info about="good young players" text={HUNCH} /></h2></header>
      {xs.length ? <ul class="list">{xs.map((x) => <Young key={x.p.id} x={x} open={open === x.p.id} flip={() => setOpen(open === x.p.id ? '' : x.p.id)} />)}</ul>
        : <p class="empty">{!on ? 'Nobody is looking at the moment. A scout on talent does when he has no assignment.' : Object.keys(w.spotted ?? {}).length ? 'Nobody he likes yet who would come and whom you could pay for. He sees more of them every round.' : 'No names yet. He is at matches every round.'}</p>}
    </section>
  );
}
function Young({ x, open, flip }: { x: Prospect; open: boolean; flip: () => void }): JSX.Element {
  const w = W(), p = x.p, c = w.clubs.find((y) => y.squad.includes(p.id)), listed = w.shortlist.includes(p.id), ms = judged(w, p);
  return (
    <li><button style="width:100%" aria-expanded={open} onClick={flip}><span class="row"><Face p={p} size={52} /><span class="grow"><b>{p.first} {p.last}</b> <PosTag pos={p.pos[0]!} /> {x.special && <span class="tag good">Something special</span>}
      <div class="small mist">{title(p, theNorms())}, {p.age}{`, ${playsFor(w, p, c) ?? 'no club'}`}</div><div class="small" style="margin-top:3px">{onProspect(w, x).slice(1).join(' ')}</div></span><span class="small mist num nowrap">{playsFor(w, p, c) ? money(asking(w, c, p)) : 'Free'}</span></span></button>
      {open && <div class="col" style="padding:12px 0 4px">
        <div class="note"><Words s={x.by} x={onYoung(w, x)} plain={null} /></div>
        <div class="marks">{ms.map((m) => <div key={m.k} class="row between small"><span>{LOOKS[m.k].name}</span><Grade m={m} k={m.k} /></div>)}</div>
        <Saw p={p} />
        <div class="row wrap"><PlayerLink p={p} full /><button class="btn small" onClick={() => act((y) => { y.shortlist = listed ? y.shortlist.filter((i) => i !== p.id) : [...y.shortlist, p.id]; })}>{listed ? 'Take off shortlist' : 'Add to shortlist'}</button><span class="small haze">From {x.by.last}</span></div>
      </div>}
    </li>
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
      <div class="small mist">{title(p, theNorms())}, {p.age}{`, ${playsFor(w, p, c) ?? 'no club'}`}</div><div class="small" style="margin-top:3px">{inBrief(ms)}</div></span><span class="small mist num nowrap">{playsFor(w, p, c) ? money(asking(w, c, p)) : 'Free'}</span></span></button>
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
