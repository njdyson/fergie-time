/** The scouting office: who is on what, and what they found. Telling them what we need is in talk.tsx. */
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, noteSeen, scoutsAt, theNorms, W } from './store.ts';
import { Face, list, Meter, money, PlayerLink, PosTag, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { limitWords } from './brief.tsx';
import { scoutNo } from '../world/staff.ts';
import { character } from '../world/manners.ts';
import { asking, playsFor } from '../world/market.ts';
import { endBrief, figures, GOES, marksOf, ourMan, overall, partsOf, wanted, type Brief, type Find, type Line } from '../world/scouting.ts';
import { Words } from './words.tsx';
import { onFind } from '../talk/words.ts';
import { reportRead } from '../world/news.ts';
import { LOOKS, rank } from '../world/seen.ts';
import { FilmButton } from './scoutfilm.tsx';
import { Grade, GRADES, PlayerReports, Prospects, YourScouts } from './scoutreports.tsx';
import { title } from '../world/style.ts';

/** Which scout this is. */
function ScoutTag({ n }: { n: number }): JSX.Element { const s = scoutNo(W(), n); return <span class="row small" style="gap:8px" data-tip={character(s)}><StaffFace s={s} size={34} /><span class="mist">{s.first} {s.last}</span></span>; }

export function Scouts(): JSX.Element {
  const w = W(), bs = w.briefs ?? [];
  useEffect(() => noteSeen((x) => reportRead(x, 'scouts')));
  return (
    <div class="stack">
      <YourScouts />
      <div class="cols two"><div class="stack">{[...bs].reverse().map((b) => <Report key={b.id} b={b} />)}{!bs.length && <section class="panel"><header><h2>Assignments</h2></header><p class="empty">Nobody is out on one. Talk to a scout on talent and tell him who you need.</p></section>}<PlayerReports /></div><Prospects /></div>
    </div>
  );
}

/** Where a mark sits between the weakest and the best in the position. */
const place01 = (z: number): number => Math.max(0.03, Math.min(0.97, 0.5 + z / 5));
const DOING = (b: Brief, at: { done: number; of: number; drill: boolean } | undefined): string => (at ? at.drill ? 'Testing everyone who fits' : 'Picturing his men in our side' : b.goes >= GOES ? 'He has seen enough, and keeps the list up to date' : b.goes ? 'Will look again after the next round' : 'Going through what he has seen');

const big = (x: string): string => x[0]!.toUpperCase() + x.slice(1);
function Report({ b }: { b: Brief }): JSX.Element {
  const w = W(), at = scoutsAt.value[b.id], [open, setOpen] = useState<string | null>(null), ls = limitWords(b.limits), must = ls.filter((x) => x[0] !== 'value'), parts = partsOf(w, b), many = parts.length > 1, shown = open ?? b.finds[0]?.player;
  return (
    <section class="panel"><header style="align-items:center"><h2>{big(wanted(b))}</h2><ScoutTag n={b.scout} /></header>
      <p class="small mist">{parts.map((p) => `${many ? `${big(wanted(p))}` : 'Looking for'}: ${list(p.want.map((k) => LOOKS[k].name.toLowerCase()))}`).join('. ')}{must.length ? `. Must be: ${list(must.map((x) => x[1]))}` : ''}{b.limits.value ? '. Good value counts in his favour' : ''}.</p>
      <div class="row wrap between" style="margin-top:8px"><span class="small haze" role="status">{DOING(b, at)}{at ? '' : '.'}</span>{at && <div style="width:120px"><Meter v={at.done / at.of} colour="var(--lamp)" label="Progress" /></div>}<button class="btn quiet small" onClick={() => act((x) => endBrief(x, b.id))}>Call him off</button></div>
      {!b.finds.length ? <p class="empty">{at || b.due ? 'No names yet.' : 'Nobody he has seen fits. He will look again after the next round, or you can call him off and loosen the brief.'}</p>
        : parts.map((p) => <Table key={wanted(p)} b={p} name={many ? big(wanted(p)) : 'Name'} top={b.finds[0]?.player} shown={shown} flip={(id) => setOpen(shown === id ? '' : id)} />)}
    </section>
  );
}

/** The men he found for one position, and ours. */
function Table({ b, name, top, shown, flip }: { b: Brief; name: string; top: string | undefined; shown: string | undefined; flip: (id: string) => void }): JSX.Element {
  const w = W(), ours = b.ours.map((id) => marksOf(w, b, id)).filter((x): x is Find => !!x);
  return (
    <div style="margin-top:10px"><table class="graded"><thead><tr><th>{name}<Info about="the grades" text={GRADES} /></th><th class="r" data-tip="How well he does everything you asked for. The order of the list also weighs his age, his price if you asked for value, and how sure the scout is.">Overall</th>{b.want.map((k) => <th key={k} class="r hide-s">{LOOKS[k].name}</th>)}<th class="r">Price</th></tr></thead>
          <tbody>{!b.finds.length && <tr><td colSpan={b.want.length + 3} class="haze">Nobody yet.</td></tr>}{b.finds.map((f) => <Man key={f.player} b={b} f={f} first={f.player === top && !!b.trials[f.player]} ours={ours} open={shown === f.player} flip={() => flip(f.player)} />)}
            {ours.map((o) => { const p = w.players[o.player]!; return <tr key={p.id} class="mine"><td><span class="row"><Face p={p} size={40} /><span><b>{p.last}</b> <PosTag pos={p.pos[0]!} /><div class="small mist">Ours, {p.age}</div></span></span></td><td class="r"><Overall f={o} /></td>{o.marks.map((m) => <td key={m.k} class="r hide-s"><Grade m={m} k={m.k} /></td>)}<td class="r haze">-</td></tr>; })}</tbody></table></div>
  );
}

/** How well he does all of what was asked for. */
const Overall = ({ f }: { f: Find }): JSX.Element => <Grade m={overall(f)} />;

function Man({ b, f, first, ours, open, flip }: { b: Brief; f: Find; first: boolean; ours: Find[]; open: boolean; flip: () => void }): JSX.Element | null {
  const w = W(), p = w.players[f.player], nm = theNorms();
  if (!p) return null;
  const c = w.clubs.find((x) => x.squad.includes(p.id)), tried = !!b.trials[p.id], mine = c?.id === w.me, listed = w.shortlist.includes(p.id);
  const own = ourMan(w, b, p), him = own && ours.find((o) => o.player === own.id);
  return (
    <>
      <tr class="press" onClick={flip}><td><button aria-expanded={open} style="text-align:left"><span class="row"><Face p={p} size={46} /><span><b>{p.first} {p.last}</b> <PosTag pos={p.pos[0]!} /> {first && <span class="tag good">First choice</span>}{!tried && <span class="tag">Watched only</span>}{mine && <span class="tag good">Ours now</span>}<div class="small mist">{title(p, nm)}, {p.age}{`, ${playsFor(w, p, c) ?? 'no club'}`}</div></span></span></button></td>
        <td class="r"><Overall f={f} /></td>{f.marks.map((m) => <td key={m.k} class="r hide-s"><Grade m={m} k={m.k} /></td>)}<td class="r num nowrap">{playsFor(w, p, c) ? money(asking(w, c, p)) : 'Free'}</td></tr>
      {open && <tr><td colSpan={f.marks.length + 3} style="white-space:normal"><div class="col" style="padding:6px 0 8px">
        <div class="note">{tried ? <Words s={scoutNo(w, b.scout)} x={onFind(w, b, f)} /> : 'I have only watched him for his own club. I will picture him in our side after the next round.'}</div>
        <div class="col" style="gap:9px">{f.marks.map((m) => { const o = him?.marks.find((x) => x.k === m.k); return <div key={m.k}><div class="row between small"><b>{LOOKS[m.k].name}</b><span class="mist" style="text-align:right">{rank(m.z, m.k)}{m.sure < 0.5 ? ', but I have not seen enough of him yet' : ''}</span></div>
          <div style="position:relative;height:7px;border-radius:4px;background:var(--seat);margin:4px 0" role="img" aria-label={`${LOOKS[m.k].name}: ${rank(m.z, m.k)}${o ? `. ${w.players[him!.player]!.last} is ${rank(o.z, o.k)}` : ''}`}><i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: '4px', width: `${place01(m.z) * 100}%`, background: 'var(--us)', opacity: 0.45 + 0.55 * m.sure }} />{o && <i style={{ position: 'absolute', top: '-3px', bottom: '-3px', width: '2px', left: `${place01(o.z) * 100}%`, background: 'var(--ink)' }} />}</div></div>; })}</div>
        <Exact b={b} id={p.id} own={own?.last} club={c ? c.name : 'his last club'} />
        <div class="row wrap"><PlayerLink p={p} full /><FilmButton id={p.id} /><button class="btn small" onClick={() => act((x) => { x.shortlist = listed ? x.shortlist.filter((i) => i !== p.id) : [...x.shortlist, p.id]; })}>{listed ? 'Take off shortlist' : 'Add to shortlist'}</button></div>
      </div></td></tr>}
    </>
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
