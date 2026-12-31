import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import { act, me, say, tab, theNorms, W } from './store.ts';
import { ClubLink, Dialog, Face, guess, Level, money, PlayerLink, plural, PosTag, promise, Rate, SKILL_NAME, status, Tabs } from './kit.tsx';
import { Fingerprint, HeatMap } from './charts.tsx';
import { HABIT_ASK, habitAsk } from './team.tsx';
import { OfferButtons } from './home.tsx';
import { CoachView } from './coach.tsx';
import { HisWeek, Partner } from './ground.tsx';
import { HisGoals } from './film.tsx';
import { ScoutFilm } from './scoutfilm.tsx';
import { agree, asking, bid, clubOfPlayer, demand, refuses, release, renew, sign, windowNote, windowOpen } from '../world/market.ts';
import { fingerprint, lessons, nature, natureSeen, readings, title } from '../world/style.ts';
import { seasonTotal } from '../world/week.ts';
import { busyScouts, follow, SCOUTS } from '../world/scouting.ts';
import { seasonName } from '../world/season.ts';
import { nationName } from '../world/names.ts';
import { keySkills, type Player } from '../world/player.ts';
import type { SkillKey } from '../engine/types.ts';

const GROUP: Array<[string, SkillKey[]]> = [
  ['With the ball', ['passing', 'technique', 'dribbling', 'vision', 'crossing']], ['In front of goal', ['finishing', 'longShots', 'heading']], ['Without it', ['tackling', 'marking', 'positioning', 'anticipation', 'concentration']], ['Body', ['pace', 'accel', 'agility', 'strength', 'stamina', 'jumping']],
];
const KEEP: Array<[string, SkillKey[]]> = [['Goalkeeping', ['reflexes', 'handling', 'oneOnOne', 'command', 'kicking']], ['With the ball', ['passing', 'technique']], ['Mind and body', ['anticipation', 'concentration', 'positioning', 'agility', 'jumping', 'pace']]];

export function PlayerSheet({ id }: { id: string }): JSX.Element {
  const w = W(), p = w.players[id];
  if (!p) return <p class="empty">He has left the game.</p>;
  const c = clubOfPlayer(w, id), mine = c?.id === w.me, nm = theNorms(), seen = natureSeen(p), nat = nature(p), rd = p.known > 0.3 || mine ? readings(p, nm) : [], le = lessons(p).filter(() => p.known > 0.5), st = status(p), key = new Set(keySkills(p.pos[0]!).slice(0, 6));
  const bonds = Object.entries(p.bonds).filter(([q, v]) => v > 0.25 && w.players[q] && c?.squad.includes(q)).sort((a, b) => b[1] - a[1]).slice(0, 4), foes = Object.entries(p.foes ?? {}).filter(([q, v]) => Math.abs(v) > 0.3 && w.players[q]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3), offer = w.offers.find((o) => o.player === id);
  const t = mine || tab.value.player !== 'work' ? tab.value.player ?? 'look' : 'look';
  return (
    <div class="stack">
      <div class="row top" style="gap:18px;margin-top:10px">
        <Face p={p} size={168} big />
        <div class="grow"><h1 style="font-size:1.75rem">{p.first} {p.last}</h1><p class="mist" style="margin:3px 0 8px">{title(p, nm)}</p>
          <div class="row wrap">{p.pos.map((x, i) => <PosTag key={x} pos={x} off={i > 0} />)}{st && <span class={`tag ${st.tone}`}>{st.text}</span>}{p.listed && <span class="tag warn">For sale</span>}{c && p.contract <= 1 && <span class="tag warn">Contract ends this summer</span>}{p.homegrown && <span class="tag good">Came through here</span>}</div>
          <p class="small mist" style="margin-top:8px">{p.age} years old, {nationName(p.nation)}, {p.height.toFixed(2)}m, {p.foot > 0 ? 'right' : 'left'} footed{p.weakFoot > 0.6 ? ' but good with both' : ''}. {c ? mine ? 'Yours.' : <>Plays for <ClubLink c={c} />.</> : 'Without a club.'}</p></div>
      </div>
      {offer && <section class="panel lit row between wrap"><span><b>{w.clubs.find((x) => x.id === offer.from)?.name}</b> <span class="mist">have bid {money(offer.fee)}.</span></span><div class="row"><OfferButtons id={offer.id} /></div></section>}
      <div class="row wrap" style="gap:12px 26px"><Fact l="Level" v={<Level p={p} />} /><Fact l="Value" v={money(p.value)} /><Fact l="Form" v={p.form.length ? <span class="row" style="gap:3px">{p.form.map((x, i) => <Rate key={i} v={x} />)}</span> : 'None yet'} /></div>
      <Panes at={t} of={[['look', 'Overview'], ['skills', 'Skills'], ...(mine ? [['work', 'Training'] as [string, string]] : []), ['deal', 'Contract'], ['record', 'Record']]}>
        {t === 'look' && <>
          <p class="note"><b>{promise(p)}.</b> {p.known < 0.45 ? 'We are guessing. A scout would tell you more.' : ''}{mine && p.unhappy ? ' He wants to leave.' : mine && p.content < 0.3 ? ' He feels he should be playing more.' : ''}</p>
          {!mine && <Scout p={p} />}
          {mine && <CoachView p={p} />}
          <section class="panel"><header><h2>What he is like</h2></header>
            {seen === 0 && !rd.length ? <p class="empty">We have barely seen him. Send a scout, or play against him.</p> : <ul class="list">
              {rd.slice(0, 4).map((r) => <li key={r.key}>{r.text}<span class="tiny haze"> {Math.abs(r.z) > 1.7 ? ', more than almost anyone in his position' : ''}</span></li>)}
              {nat.slice(0, seen).map((n) => <li key={n.key} class="mist">{n.text}</li>)}
              {le.slice(0, 3).map((x) => <li key={x.habit}><span class="amber">Learned from experience:</span> he {x.text}</li>)}
            </ul>}
          </section>
          <ScoutFilm id={id} />
          {(bonds.length > 0 || foes.length > 0) && <section class="panel"><header><h2>People</h2></header><ul class="list">{bonds.map(([q, v]) => <li key={q}><span class="mist">{v > 0.65 ? 'Could find him blindfolded:' : v > 0.45 ? 'On the same wavelength:' : 'Getting to know his game:'}</span> <PlayerLink p={w.players[q]!} full /></li>)}{foes.map(([q, v]) => <li key={q}><span class="mist">{v > 0 ? 'Given a hard time by' : 'Has had the better of'}</span> <PlayerLink p={w.players[q]!} full /></li>)}</ul></section>}
        </>}
        {t === 'skills' && <>
          <section class="panel"><header><h2>Skills</h2></header><div class="cols even" style="gap:18px 28px">{(p.pos[0] === 'GK' ? KEEP : GROUP).map(([n, ks]) => <div key={n}><h3 class="mist" style="margin-bottom:7px">{n}</h3>{ks.map((k) => <Skill key={k} p={p} k={k} main={key.has(k)} />)}</div>)}</div><p class="tiny haze" style="margin-top:12px">He is somewhere inside each bar, and not always in the middle. {p.known < 0.9 ? 'The more you see of him, the narrower it gets, but nobody' : 'We know him as well as we ever will. Nobody'} can give you the exact number. The rest is in his figures.</p></section>
          <section class="panel"><header><h2>What he does with it</h2><span class="tiny haze">{Math.round(p.trace.n)} recent actions</span></header>{p.trace.n < 40 ? <p class="empty">He has not played enough for a pattern to show.</p> : <Fingerprint of={fingerprint(p, nm).filter((x) => p.pos[0] !== 'GK' || ['short', 'long', 'through', 'switch', 'carry'].includes(x.key))} />}</section>
          {mine && p.heat && p.heat.some((x) => x > 0) && <section class="panel"><header><h2>Where he gets it</h2><span class="tiny haze">Attacking left to right</span></header><HeatMap heat={p.heat} /></section>}
        </>}
        {t === 'work' && <><Work p={p} /><HisWeek p={p} /></>}
        {t === 'deal' && (mine ? <Mine p={p} /> : <Theirs p={p} />)}
        {t === 'record' && <>
          <Seasons p={p} tot={seasonTotal(p, w.season)} />
          <HisGoals id={id} />
          {p.story && p.story.length > 0 && <section class="panel"><header><h2>His story</h2></header><ul class="list">{[...p.story].reverse().slice(0, 14).map((s, i) => <li key={i} class="row top"><span class="tiny haze nowrap" style="width:66px;flex:none;padding-top:3px">{seasonName(s.s)}</span><span class="mist">{s.text}</span></li>)}</ul></section>}
        </>}
      </Panes>
    </div>
  );
}

/** The tabs, which stay in reach while you scroll, and whatever is under the one you picked. */
function Panes({ of, at, children }: { of: Array<[string, string]>; at: string; children: ComponentChildren }): JSX.Element {
  const top = useRef<HTMLDivElement>(null), was = useRef(at);
  // a new tab starts at its beginning, even when you were halfway down the last one
  useLayoutEffect(() => {
    if (was.current === at) return;
    was.current = at;
    const box = top.current?.closest('.sheet'), bar = box?.querySelector(':scope > .bar');
    if (!top.current || !box || !bar) return;
    const over = bar.getBoundingClientRect().bottom - top.current.getBoundingClientRect().top;
    if (over > 0) box.scrollTop -= over;
  }, [at]);
  return <div ref={top}><Tabs of={of} value={at} onPick={(k) => { tab.value = { ...tab.value, player: k }; }} /><div class="stack pane" role="tabpanel" aria-label={of.find(([k]) => k === at)?.[1]}>{children}</div></div>;
}
const Terms = ({ p }: { p: Player }): JSX.Element => <div class="row wrap" style="gap:12px 26px"><Fact l="Wage" v={`${money(p.wage)} a week`} /><Fact l="Contract" v={!clubOfPlayer(W(), p.id) ? 'None' : p.contract <= 1 ? 'Ends this summer' : `${p.contract} years left`} /></div>;
const Fact = ({ l, v }: { l: string; v: JSX.Element | string }): JSX.Element => <div><div class="tiny haze">{l}</div><b class="num">{v}</b></div>;
function Skill({ p, k, main }: { p: Player; k: SkillKey; main: boolean }): JSX.Element {
  W();
  const g = guess(p, k), up = p.known > 0.6 ? p.growth[k] ?? 0 : 0, lo = Math.round(g.lo * 100), hi = Math.round(g.hi * 100);
  return <div style="display:grid;grid-template-columns:118px 1fr 58px;gap:10px;align-items:center;padding:3px 0" title={`Somewhere from ${lo} to ${hi}`}><span class={`small ${main ? '' : 'mist'}`} style={main ? 'font-weight:650' : ''}>{SKILL_NAME[k]}</span><div style="position:relative;height:6px;border-radius:3px;background:var(--seat)"><i style={{ position: 'absolute', top: 0, bottom: 0, borderRadius: '3px', left: `${g.lo * 100}%`, width: `${(g.hi - g.lo) * 100}%`, background: `color-mix(in oklab, var(--us) ${Math.round(45 + 55 * p.known)}%, var(--seat))` }} /></div><span class="num small nowrap mist" style="text-align:right">{lo}-{hi}{Math.abs(up) > 0.008 && <span class={up > 0 ? 'good' : 'bad'} style="font-size:.7rem"> {up > 0 ? '▴' : '▾'}</span>}</span></div>;
}

function Seasons({ p, tot }: { p: Player; tot: ReturnType<typeof seasonTotal> }): JSX.Element {
  const w = W(), name = (id: string): string => w.clubs.find((c) => c.id === id)?.name ?? 'Abroad', gk = p.pos[0] === 'GK';
  return (
    <section class="panel flush"><header><h2>Record</h2></header>
      {tot.apps > 0 && <p class="small mist" style="padding:0 20px 8px">This season: {plural(tot.apps, 'match', 'matches')}, {gk ? `${tot.saves} saves, ${plural(tot.cleanSheets, 'clean sheet')}` : `${plural(tot.goals, 'goal')} from ${tot.xg.toFixed(1)} expected, ${plural(tot.assists, 'assist')}, ${Math.round((100 * tot.passesOk) / Math.max(1, tot.passes))}% of passes found, ${tot.takeOnsOk} of ${tot.takeOns} men beaten`}, {plural(tot.yellows, 'booking')}{tot.reds ? `, ${plural(tot.reds, 'red card')}` : ''}.</p>}
      <div class="scroll"><table><thead><tr><th>Season</th><th>Club</th><th class="r">Apps</th><th class="r">{gk ? 'Clean sheets' : 'Goals'}</th><th class="r">{gk ? 'Saves' : 'Assists'}</th><th class="r">Rating</th></tr></thead><tbody>{[...p.lines].reverse().map((l, i) => <tr key={i}><td>{seasonName(l.season)}</td><td class="mist">{name(l.club)}</td><td class="r">{l.apps}</td><td class="r">{gk ? l.cleanSheets : l.goals}</td><td class="r">{gk ? l.saves : l.assists}</td><td class="r"><Rate v={l.rating} /></td></tr>)}{!p.lines.length && <tr><td colSpan={6} class="empty">No matches on record yet.</td></tr>}</tbody></table></div></section>
  );
}

function Mine({ p }: { p: Player }): JSX.Element {
  const w = W(), [ask, setAsk] = useState<'deal' | 'go' | null>(null), d = renew(w, p.id);
  return (
    <section class="panel col">
      <Terms p={p} />
      <div class="row wrap"><button class="btn" onClick={() => setAsk('deal')}>Offer a new contract</button><button class="btn" onClick={() => act(() => { p.listed = !p.listed; })}>{p.listed ? 'Take him off the market' : 'Put him up for sale'}</button><button class="btn quiet" onClick={() => setAsk('go')}>Release</button></div>
      {ask === 'deal' && <Dialog title={`A new deal for ${p.last}`} onClose={() => setAsk(null)}><p class="note">He wants {money(d.wage)} a week for {plural(d.years, 'season')}. He earns {money(p.wage)} now.</p><div class="row end"><button class="btn quiet" onClick={() => setAsk(null)}>Not now</button><button class="btn main" onClick={() => { say(act((x) => agree(x, p.id))); setAsk(null); }}>Agree the deal</button></div></Dialog>}
      {ask === 'go' && <Dialog title={`Release ${p.last}?`} onClose={() => setAsk(null)}><p class="note">You pay {money(p.wage * 8)} to end his contract, and he leaves for nothing. This cannot be undone.</p><div class="row end"><button class="btn quiet" onClick={() => setAsk(null)}>Keep him</button><button class="btn warn" onClick={() => { say(act((x) => release(x, p.id))); setAsk(null); }}>Release him</button></div></Dialog>}
    </section>
  );
}

/** What he works on through the week. */
function Work({ p }: { p: Player }): JSX.Element {
  W();
  return (
    <section class="panel"><header><h2>What he works on</h2></header>
      <div class="cols even" style="gap:12px"><label class="field"><span>Extra work on</span><select value={p.focus ?? ''} onChange={(e) => { const v = e.currentTarget.value; act(() => { p.focus = (v || null) as Player['focus']; }); }}><option value="">Nothing extra</option><option value="rest">Lighter load</option>{keySkills(p.pos[0]!).map((k) => <option key={k} value={k}>{SKILL_NAME[k]}</option>)}</select></label>
        <label class="field"><span>Trains with</span><Partner p={p} /></label>
        {p.pos[0] !== 'GK' && <label class="field"><span>Habit to work on</span><select value={p.coach ? `${p.coach.habit}|${p.coach.dir}` : ''} onChange={(e) => { const v = e.currentTarget.value; act(() => { const [h, k] = v.split('|'); p.coach = v ? { habit: Number(h), dir: Number(k) as 1 | -1 } : null; }); if (v) say(`${p.last} will be told: ${habitAsk(Number(v.split('|')[0]), Number(v.split('|')[1])).toLowerCase()}.`); }}><option value="">Let him play</option>{HABIT_ASK.map(([h, k, s]) => <option key={`${h}${k}`} value={`${h}|${k}`}>{s}</option>)}</select></label>}</div>
    </section>
  );
}

function Theirs({ p }: { p: Player }): JSX.Element {
  const w = W(), c = clubOfPlayer(w, p.id), my = me(), [deal, setDeal] = useState(false), no = refuses(w, p, my), open = windowOpen(w);
  return (
    <section class="panel col">
      <Terms p={p} />
      <div class="row wrap">
        <button class="btn main" disabled={!open || !!no} onClick={() => setDeal(true)}>{c ? 'Make an offer' : 'Sign him'}</button>
      </div>
      <p class="small mist">{no ? `${p.last} ${no}.` : !open ? `${windowNote(w)}.` : c ? `They might ask around ${money(Math.round(asking(w, c, p) / 100) * 100)}. He would want about ${money(demand(w, p, my))} a week. You have ${money(my.cash)}.` : `He would want about ${money(demand(w, p, my))} a week.`}</p>
      {deal && <Deal p={p} close={() => setDeal(false)} />}
    </section>
  );
}
/** Getting to know a man who is not ours. */
function Scout({ p }: { p: Player }): JSX.Element {
  const w = W(), scouting = w.scouts.some((s) => s.player === p.id), listed = w.shortlist.includes(p.id);
  return (
    <div class="row wrap">
      <button class="btn" onClick={() => act((x) => { x.shortlist = listed ? x.shortlist.filter((i) => i !== p.id) : [...x.shortlist, p.id]; })}>{listed ? 'Take off shortlist' : 'Add to shortlist'}</button>
      <button class="btn" disabled={p.known > 0.84} onClick={() => { if (!scouting && busyScouts(w) >= SCOUTS) { say(`All ${SCOUTS} scouts are busy. Call one back first.`, true); return; } act((x) => { if (scouting) x.scouts = x.scouts.filter((s) => s.player !== p.id); else follow(x, p.id); }); }}>{scouting ? 'Call the scout back' : p.known > 0.84 ? 'Fully scouted' : 'Send a scout'}</button>
    </div>
  );
}
function Deal({ p, close }: { p: Player; close: () => void }): JSX.Element {
  const w = W(), my = me(), c = clubOfPlayer(w, p.id), [fee, setFee] = useState(c ? Math.min(my.cash, Math.round((asking(w, c, p) * 0.9) / 50) * 50) : 0), [note, setNote] = useState(''), [yes, setYes] = useState(!c), want = demand(w, p, my);
  return (
    <Dialog title={yes ? `Terms for ${p.last}` : `Bid for ${p.last}`} onClose={close}>
      {!yes ? <form class="col" onSubmit={(e) => { e.preventDefault(); const r = bid(w, p.id, fee); setNote(r.say); if (r.ok) setYes(true); else if (r.counter) setFee(Math.min(my.cash, r.counter)); }}>
        <label class="field"><span>Fee, in thousands of pounds ({money(fee)})</span><input type="number" min={0} step={50} max={my.cash} value={fee} onInput={(e) => setFee(Math.max(0, Number(e.currentTarget.value) || 0))} /></label>
        <p class="small mist">We value him at about {money(p.value)}. You have {money(my.cash)}.</p>{note && <p class="amber" role="status">{note}</p>}
        <div class="row end"><button type="button" class="btn quiet" onClick={close}>Leave it</button><button class="btn main">Bid {money(fee)}</button></div></form>
        : <><p class="note">{c ? `${c.name} accept ${money(fee)}. ` : ''}{p.last} wants {money(want)} a week.</p><div class="row end"><button class="btn quiet" onClick={close}>Walk away</button><button class="btn main" onClick={() => { const r = act((x) => sign(x, p.id, fee)); say(r.say, !r.ok); close(); }}>Sign him</button></div></>}
    </Dialog>
  );
}
