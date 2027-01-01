/** The scouting office: who is on what, and what they found. Telling them what we need is in talk.tsx. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, scoutsAt, theNorms, W } from './store.ts';
import { limitWords } from './brief.tsx';
import { Bars, Face, list, Meter, money, PlayerLink, PosTag, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { FilmButton } from './scoutfilm.tsx';
import { talkTo } from './talk.tsx';
import { character, scoutNo } from '../world/staff.ts';
import { asking } from '../world/market.ts';
import { busyScouts, endBrief, figures, GOES, marksOf, ourMan, SCOUTS, verdict, wanted, type Brief, type Find, type Line } from '../world/scouting.ts';
import { LOOKS, rank } from '../world/seen.ts';
import { title } from '../world/style.ts';
import { jobOf } from '../talk/scout.ts';

/** Which scout this is. */
function ScoutTag({ n }: { n: number }): JSX.Element { const s = scoutNo(W(), n); return <span class="row small" style="gap:8px" data-tip={character(s)}><StaffFace s={s} size={34} /><span class="mist">{s.first} {s.last}</span></span>; }

export function Scouts(): JSX.Element {
  const w = W(), bs = w.briefs ?? [];
  return (
    <div class="cols two">
      <div class="stack"><Team />{[...bs].reverse().map((b) => <Report key={b.id} b={b} />)}</div>
      <section class="panel"><header><h2>Following one player</h2><span class="small mist num">{busyScouts(w)} of {SCOUTS} scouts busy</span></header>
        <ul class="list">{w.scouts.map((s, i) => { const p = w.players[s.player]; return p && <li key={s.player} class="row"><Face p={p} size={44} /><span class="grow"><PlayerLink p={p} full /><div class="small mist">{p.pos[0]}, {p.age}</div></span><FilmButton id={p.id} /><ScoutTag n={s.scout ?? i} /><div style="width:64px"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></div></li>; })}</ul>
        {!w.scouts.length && <p class="empty">Nobody. Send a scout from a player's profile to get to know him. He learns most in the weeks the player gets a game.</p>}
      </section>
    </div>
  );
}

/** The way to each of them. */
function Team(): JSX.Element {
  const w = W();
  return (
    <section class="panel lit"><header><h2>Your scouts</h2></header>
      <ul class="list">{Array.from({ length: SCOUTS }, (_, n) => { const s = scoutNo(w, n), job = jobOf(w, n); return <li key={s.id} class="row"><StaffFace s={s} size={52} /><span class="grow"><b>{s.first} {s.last}</b><div class="small mist">{job ? job[0]!.toUpperCase() + job.slice(1) : 'Free'}</div></span><button class="btn small" onClick={() => talkTo(s.id)}>Talk to him</button></li>; })}</ul>
    </section>
  );
}

/** Where a mark sits between the weakest and the best in the position. */
const place01 = (z: number): number => Math.max(0.03, Math.min(0.97, 0.5 + z / 5));
const DOING = (b: Brief, at: { done: number; of: number; drill: boolean } | undefined): string => (at ? at.drill ? 'Testing everyone who fits' : 'Picturing his men in our side' : b.goes >= GOES ? 'He has seen enough, and keeps the list up to date' : b.goes ? 'Will look again after the next round' : 'Going through what he has seen');

function Report({ b }: { b: Brief }): JSX.Element {
  const w = W(), at = scoutsAt.value[b.id], [open, setOpen] = useState<string | null>(null), ls = limitWords(b.limits), must = ls.filter((x) => x[0] !== 'value'), ours = b.ours.map((id) => marksOf(w, b, id)).filter((x): x is Find => !!x);
  return (
    <section class="panel"><header style="align-items:center"><h2>{wanted(b)[0]!.toUpperCase() + wanted(b).slice(1)}</h2><ScoutTag n={b.scout} /></header>
      <p class="note">{b.text ? `"${b.text}"` : ''}</p>
      <p class="small mist" style="margin-top:6px">Looking for: {list(b.want.map((k) => LOOKS[k].name.toLowerCase()))}{must.length ? `. Must be: ${list(must.map((x) => x[1]))}` : ''}{b.limits.value ? '. Good value counts in his favour' : ''}.</p>
      <div class="row wrap between" style="margin-top:8px"><span class="small haze" role="status">{DOING(b, at)}{at ? '' : '.'}</span>{at && <div style="width:120px"><Meter v={at.done / at.of} colour="var(--lamp)" label="Progress" /></div>}<button class="btn quiet small" onClick={() => act((x) => endBrief(x, b.id))}>Call him off</button></div>
      {!b.finds.length ? <p class="empty">{at || b.due ? 'No names yet.' : 'Nobody he has seen fits. He will look again after the next round, or you can call him off and loosen the brief.'}</p>
        : <ul class="list" style="margin-top:6px">{b.finds.map((f, i) => <Man key={f.player} b={b} f={f} first={i === 0 && !!b.trials[f.player]} ours={ours} open={(open ?? b.finds[0]!.player) === f.player} flip={() => setOpen((open ?? b.finds[0]!.player) === f.player ? '' : f.player)} />)}</ul>}
      {ours.length > 0 && b.finds.length > 0 && <p class="tiny haze" style="margin-top:10px">The white line is {list(ours.map((o) => w.players[o.player]!.last))}.<Info about="the bars" text={`The white line on each bar is our own man${ours.length > 1 ? ', whichever plays on that side' : ''}. The middle of the bar is a usual man in that position.`} /></p>}
    </section>
  );
}

function Man({ b, f, first, ours, open, flip }: { b: Brief; f: Find; first: boolean; ours: Find[]; open: boolean; flip: () => void }): JSX.Element | null {
  const w = W(), p = w.players[f.player], nm = theNorms();
  if (!p) return null;
  const c = w.clubs.find((x) => x.squad.includes(p.id)), tried = !!b.trials[p.id], mine = c?.id === w.me, listed = w.shortlist.includes(p.id);
  const own = ourMan(w, b, p), him = own && ours.find((o) => o.player === own.id);
  return (
    <li><button style="width:100%" aria-expanded={open} onClick={flip}><span class="row"><Face p={p} size={52} /><span class="grow"><b>{p.first} {p.last}</b> <PosTag pos={p.pos[0]!} /> {first && <span class="tag good">First choice</span>}{!tried && <span class="tag">Watched only</span>}{mine && <span class="tag good">Ours now</span>}<div class="small mist">{title(p, nm)}, {p.age}{c ? `, ${c.name}` : ', no club'}</div></span><span class="col" style="gap:1px;text-align:right"><Bars p={p} /><span class="small mist num nowrap">{c ? money(asking(w, c, p)) : 'Free'}</span></span></span></button>
      {open && <div class="col" style="padding:10px 0 4px">
        <p class="note">{tried ? verdict(w, b, f) : 'I have only watched him for his own club. I will picture him in our side after the next round.'}</p>
        <div class="col" style="gap:9px">{f.marks.map((m) => { const o = him?.marks.find((x) => x.k === m.k); return <div key={m.k}><div class="row between small"><b>{LOOKS[m.k].name}</b><span class="mist" style="text-align:right">{rank(m.z, m.k)}{m.sure < 0.5 ? ', but I have not seen enough of him yet' : ''}</span></div>
          <div style="position:relative;height:7px;border-radius:4px;background:var(--seat);margin:4px 0" role="img" aria-label={`${LOOKS[m.k].name}: ${rank(m.z, m.k)}${o ? `. ${w.players[him!.player]!.last} is ${rank(o.z, o.k)}` : ''}`}><i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: '4px', width: `${place01(m.z) * 100}%`, background: 'var(--us)', opacity: 0.45 + 0.55 * m.sure }} />{o && <i style={{ position: 'absolute', top: '-3px', bottom: '-3px', width: '2px', left: `${place01(o.z) * 100}%`, background: 'var(--ink)' }} />}</div></div>; })}</div>
        <Exact b={b} id={p.id} own={own?.last} club={c ? c.name : 'his last club'} />
        <div class="row wrap"><PlayerLink p={p} full /><FilmButton id={p.id} /><button class="btn small" onClick={() => act((x) => { x.shortlist = listed ? x.shortlist.filter((i) => i !== p.id) : [...x.shortlist, p.id]; })}>{listed ? 'Take off shortlist' : 'Add to shortlist'}</button></div>
      </div>}
    </li>
  );
}

/** The scout gives his opinion; this is for judging it yourself. */
function Exact({ b, id, own, club }: { b: Brief; id: string; own: string | undefined; club: string }): JSX.Element {
  const [open, setOpen] = useState(false);
  return <details class="more" style="margin-top:0" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary>What he saw</summary>{open && <Sheet b={b} id={id} own={own} club={club} />}</details>;
}
function Sheet({ b, id, own, club }: { b: Brief; id: string; own: string | undefined; club: string }): JSX.Element {
  const f = figures(W(), b, id), side = f.matches.side > 0, ours = !!own && f.matches.ours > 0, usual = f.lines.some((l) => l.usual), games = (n: number): string => { const v = Math.round(n * 10) / 10; return `${v} ${v === 1 ? 'match' : 'matches'}`; };
  const cell = (v: string | null): JSX.Element => <td class="r">{v ?? '-'}</td>, asked = (l: Line): JSX.Element => <td style="white-space:normal">{b.want.includes(l.k) ? <b>{l.label}</b> : l.label}</td>;
  return (
    <div class="col figures" style="gap:12px;margin-top:6px">
      {f.drills.length > 0 && <table><thead><tr><th>{f.attempts} attempts each<Info about="the attempts" text="Everyone who fits the brief faced the same ones, and the average is theirs. What you asked for is in bold." /></th><th class="r">Him</th>{own && <th class="r">{own}</th>}<th class="r">Average</th></tr></thead>
        <tbody>{f.drills.map((l) => <tr key={l.label}>{asked(l)}{cell(l.side)}{own && cell(l.ours)}{cell(l.usual)}</tr>)}</tbody></table>}
      <table><thead><tr><th>In matches<Info about="these columns" text={`His club | how he has done for ${club}${side ? `\nOur side | how he did when pictured in our team${ours ? `. ${own} is from the same fixtures` : ''}` : ''}${usual ? '\nUsual | the average man in his position across both divisions' : ''}\nWhat you asked for is in bold.`} /></th><th class="r">His club</th>{side && <th class="r">Our side</th>}{ours && <th class="r">{own}</th>}{usual && <th class="r">Usual</th>}</tr></thead>
        <tbody>{f.lines.map((l) => <tr key={l.label}>{asked(l)}{cell(l.club)}{side && cell(l.side)}{ours && cell(l.ours)}{usual && cell(l.usual)}</tr>)}</tbody></table>
      {f.worth && <table><thead><tr><th>What he would cost a year<Info about="the cost" text={'The fee, shared over the years he has left up to four, plus a year of wages.\nAs good as him | what men rated the same in his position usually cost us.'} /></th><th class="r">Him</th><th class="r">As good as him</th></tr></thead>
        <tbody><tr><td><b>Fee and wages</b></td><td class="r">{money(f.worth.cost)}</td><td class="r">{money(f.worth.usual)}</td></tr></tbody></table>}
      <p class="tiny haze">{games(f.matches.club)} for {club}{side ? `, ${games(f.matches.side)} pictured in our team` : ''}{ours ? `, ${games(f.matches.ours)} for ${own}` : ''}.</p>
    </div>
  );
}
