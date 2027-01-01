/** Telling the scouts what we need, and reading what they found. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, go, say, scoutsAt, theNorms, W, workScouts } from './store.ts';
import { Bars, Face, list, Meter, money, PlayerLink, plural, PosTag, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { character, scoutNo } from '../world/staff.ts';
import { asking, GROUPS } from '../world/market.ts';
import { readBrief, type Limits, type Reading } from '../world/brief.ts';
import { busyScouts, cheapFor, endBrief, field, figures, freeScout, giveBrief, GOES, marksOf, modestFor, ourMan, SCOUTS, verdict, wanted, type Brief, type Find, type Line } from '../world/scouting.ts';
import { LOOKS, rank, traitsFor, type Trait } from '../world/seen.ts';
import { FilmButton } from './scoutfilm.tsx';
import { key } from './key.ts';
import { Tell, Tries, TRY } from './tell.tsx';
import { nationName } from '../world/names.ts';
import { title, type Group } from '../world/style.ts';
import { LEAGUE_NAMES } from '../world/types.ts';
import type { Pos } from '../engine/types.ts';

const JOB: Record<Group, string> = { GK: 'Keeper', CB: 'Centre back', FB: 'Full back', DM: 'Holding midfielder', CM: 'Central midfielder', AM: 'Attacking midfielder', W: 'Wide player', ST: 'Striker' };

/** Which scout this is. */
function ScoutTag({ n }: { n: number }): JSX.Element { const s = scoutNo(W(), n); return <span class="row small" style="gap:8px" data-tip={character(s)}><StaffFace s={s} size={34} /><span class="mist">{s.first} {s.last}</span></span>; }

const limitWords = (l: Limits): Array<[keyof Limits, string]> => ([
  ['maxAge', l.maxAge && `${l.maxAge} or younger`], ['minAge', l.minAge && `${l.minAge} or older`], ['fee', l.fee !== undefined && `up to ${money(l.fee)}`], ['wage', l.wage !== undefined && `wants up to ${money(l.wage)} a week`],
  ['tall', l.tall && `${l.tall.toFixed(2)}m or taller`], ['small', l.small && `${l.small.toFixed(2)}m or shorter`], ['nations', l.nations?.length && `from ${l.nations.map(nationName).join(' or ')}`], ['foot', l.foot && (l.foot > 0 ? 'right footed' : 'left footed')], ['free', l.free && 'without a club'], ['sale', l.sale && 'could be available'],
  ['ends', l.ends && 'contract nearly up'], ['cheap', l.cheap && `cheap for us, up to ${money(cheapFor(W()))}`], ['modest', l.modest && `wants up to ${money(modestFor(W()))} a week, like most of our men`], ['both', l.both && 'good with both feet'],
  ['better', l.better && 'better than our man'], ['league', l.league && (l.league === 'ours' ? 'plays in our division' : `plays in the ${LEAGUE_NAMES[l.league === 'top' ? 0 : 1]}`)], ['value', l.value && 'good value'],
] as Array<[keyof Limits, string | false | undefined]>).filter((x): x is [keyof Limits, string] => !!x[1]);

/** Each job on its own, and by side where there is one. */
const SIDES: Partial<Record<Group, Pos[][]>> = { FB: [['LB'], ['RB']], W: [['LW', 'LM'], ['RW', 'RM']] };
const up = (t: string): string => t[0]!.toUpperCase() + t.slice(1);

export function Scouts(): JSX.Element {
  const w = W(), bs = w.briefs ?? [];
  return (
    <div class="cols two">
      <div class="stack"><Ask />{[...bs].reverse().map((b) => <Report key={b.id} b={b} />)}</div>
      <section class="panel"><header><h2>Following one player</h2><span class="small mist num">{busyScouts(w)} of {SCOUTS} scouts busy</span></header>
        <ul class="list">{w.scouts.map((s, i) => { const p = w.players[s.player]; return p && <li key={s.player} class="row"><Face p={p} size={44} /><span class="grow"><PlayerLink p={p} full /><div class="small mist">{p.pos[0]}, {p.age}</div></span><FilmButton id={p.id} /><ScoutTag n={s.scout ?? i} /><div style="width:64px"><Meter v={p.known} colour="var(--us)" label="How well we know him" /></div></li>; })}</ul>
        {!w.scouts.length && <p class="empty">Nobody. Send a scout from a player's profile to get to know him. He learns most in the weeks the player gets a game.</p>}
      </section>
    </div>
  );
}

/** He listens if there is a key for him to talk with. If not, or if nobody answers, he picks out the words he knows. */
function Ask(): JSX.Element {
  const w = W(), [text, setText] = useState(''), [r, setR] = useState<Reading | null>(null), [talk, setTalk] = useState(0), [busy, setBusy] = useState(false), free = freeScout(w), full = busyScouts(w) >= SCOUTS || free < 0;
  const hear = (t: string): void => { setText(t); setR(t.trim().length > 2 ? readBrief(t) : null); };
  return (
    <section class="panel lit col"><header style="margin-bottom:0;align-items:center"><h2>What do we need?</h2>{!full && <ScoutTag n={free} />}</header>
      {key.value && !full ? <Tell key={`${free}.${talk}`} n={free} r={r} setR={setR} setBusy={setBusy} /> : <>
        <label class="field"><span>Say it in your own words</span><textarea rows={2} value={text} placeholder={TRY[0]} onInput={(e) => hear(e.currentTarget.value)} /></label>
        {!r && <Tries pick={hear} />}
        {!key.value && <p class="small mist">He only picks out the words he knows. With a key of your own you can talk it through with him. <button class="link" onClick={() => go('club')}>Add a key</button></p>}
      </>}
      {r && <Noted r={r} setR={setR} full={full} busy={busy} sent={() => { setText(''); setR(null); setTalk(talk + 1); }} />}
    </section>
  );
}

/** What he will look for, to check and change before he goes. */
function Noted({ r, setR, full, busy, sent }: { r: Reading; setR: (r: Reading) => void; full: boolean; busy: boolean; sent: () => void }): JSX.Element {
  const w = W();
  const flip = (k: Trait): void => { setR({ ...r, assumed: false, want: r.want.includes(k) ? r.want.filter((x) => x !== k) : [...r.want, k] }); };
  const place = (v: string): void => { const [g, at] = v.split(':') as [Group, string?], can = traitsFor(g); setR({ ...r, group: g, pos: at ? SIDES[g]![Number(at)]! : null, want: r.want.filter((k) => can.includes(k)) }); };
  const drop = (k: keyof Limits): void => { const limits = { ...r.limits }; delete limits[k]; setR({ ...r, limits }); };
  const n = r.group ? field(w, r).length : 0, ls = limitWords(r.limits);
  return (
    <>
      <div class="row wrap" style="align-items:flex-end;gap:14px"><label class="field" style="flex:0 1 220px"><span>Position</span><select value={`${r.group ?? ''}${r.pos ? `:${r.pos[0]![0] === 'L' ? 0 : 1}` : ''}`} onChange={(e) => place(e.currentTarget.value)}>{!r.group && <option value="">Which position?</option>}{GROUPS.flatMap((g) => [<option key={g} value={g}>{JOB[g]}{SIDES[g] ? ', either side' : ''}</option>, ...(SIDES[g] ?? []).map((pos, i) => <option key={`${g}${i}`} value={`${g}:${i}`}>{up(wanted({ ...r, group: g, pos }))}</option>)])}</select></label>
        {ls.map(([k, t]) => <button key={k} class="btn small" aria-label={`Remove limit: ${t}`} onClick={() => drop(k)}>{t} <span class="haze">×</span></button>)}</div>
      {r.group && <div class="col" style="gap:6px"><span class="small mist">{r.assumed ? 'You did not say what he should be good at, so I would look for these. Tap to change.' : 'He should be a man who does this. Tap to change.'}</span><div class="row wrap" style="gap:7px">{traitsFor(r.group).map((k) => <button key={k} class="btn small" aria-pressed={r.want.includes(k)} onClick={() => flip(k)}>{LOOKS[k].name}</button>)}</div></div>}
      {r.cannot.length > 0 && <p class="small amber">I can't judge {r.cannot.join('; or ')}.</p>}
      {r.lost.length > 0 && <p class="small amber">I did not follow: {r.lost.map((x) => `"${x}"`).join(', ')}.</p>}
      {!r.group && <p class="small amber">Tell me which position you mean.</p>}
      <div class="row wrap between"><span class="small mist" role="status">{r.group ? (n ? `${plural(n, 'player')} would come, can be afforded and could do a job at our level.` : 'Nobody we could get fits that. Loosen a limit.') : ''}</span>
        <button class="btn main" disabled={full || busy || !r.group || !r.want.length || !n} onClick={() => { const b = act((x) => giveBrief(x, r)); if (b) { workScouts(); sent(); say(`${scoutNo(w, b.scout).first} ${scoutNo(w, b.scout).last} is on it.`); } }}>{full ? 'All three scouts are busy' : 'Send him looking'}</button></div>
    </>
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
