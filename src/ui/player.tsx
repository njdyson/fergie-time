import { ALL_POS } from '../engine/roles.ts';
import { comfort } from '../world/places.ts';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, JSX } from 'preact';
import { act, me, say, tab, theNorms, W } from './store.ts';
import { ClubLink, Dialog, Face, Meter, money, Num, PlayerLink, plural, PosTag, promise, Rate, SKILL_NAME, status, Tabs } from './kit.tsx';
import { Fingerprint, HeatMap } from './charts.tsx';
import { OfferButtons } from './inbox.tsx';
import { CoachView } from './coach.tsx';
import { HisWeek } from './ground.tsx';
import { HisMarks } from './hismarks.tsx';
import { Info } from './hint.tsx';
import { HisGoals } from './film.tsx';
import { Evidence, Scores } from './evidence.tsx';
import { standsOut } from '../world/repute.ts';
import { ScoutFilm } from './scoutfilm.tsx';
import { agree, asking, bid, clubOfPlayer, demand, playsFor, refuses, release, renew, sign, tidy, wageBill, willNotTalk, windowNote, windowOpen } from '../world/market.ts';
import { fingerprint, lessons, nature, natureSeen, readings, title } from '../world/style.ts';
import { ordinal, seasonTotal } from '../world/week.ts';
import { squadOf } from '../world/brains.ts';
import { placeOf } from '../world/marks.ts';
import { moodOf } from '../world/mood.ts';
import { learned, onHisMind, traitsOf } from '../world/character.ts';
import { putUpForSale } from '../world/minds.ts';
import { fact, feelsAbout } from '../world/voice.ts';
import { onLife } from '../talk/words.ts';
import { Words } from './words.tsx';
import { follow, nobodyToSend } from '../world/scouting.ts';
import { clubName } from '../world/elsewhere.ts';
import { seasonName } from '../world/season.ts';
import { nationName } from '../world/names.ts';
import type { Player } from '../world/player.ts';

export function PlayerSheet({ id }: { id: string }): JSX.Element {
  const w = W(), p = w.players[id];
  if (!p) return <p class="empty">He has left the game.</p>;
  const c = clubOfPlayer(w, id), mine = c?.id === w.me, nm = theNorms(), seen = natureSeen(p), nat = nature(p).filter((n) => !mine || (n.key !== 'temper' && n.key !== 'ego')), rd = p.known > 0.3 || mine ? readings(p, nm) : [], le = lessons(p).filter(() => p.known > 0.5), st = status(p);
  const bonds = Object.entries(p.bonds).filter(([q, v]) => v > 0.25 && w.players[q] && c?.squad.includes(q)).sort((a, b) => b[1] - a[1]).slice(0, 4), offer = w.offers.find((o) => o.player === id), word = standsOut(p);
  const mood = mine ? moodOf(w, p) : null, at = playsFor(w, p, c), t = mine || tab.value.player !== 'work' ? tab.value.player ?? 'look' : 'look';
  return (
    <div class="stack">
      <div class="row top" style="gap:18px;margin-top:10px">
        <Face p={p} size={168} big />
        <div class="grow"><h1 style="font-size:1.75rem">{p.first} {p.last}</h1><p class="mist" style="margin:3px 0 8px">{title(p, nm)}</p>
          <div class="row wrap">{c && <Num p={p} />}{p.pos.map((x, i) => <PosTag key={x} pos={x} off={i > 0} />)}{st && <span class={`tag ${st.tone}`}>{st.text}</span>}{p.listed && <span class="tag warn">For sale</span>}{c && p.contract <= 1 && <span class="tag warn">Contract ends this summer</span>}{p.homegrown && <span class="tag good">Came through here</span>}</div>
          <p class="small mist" style="margin-top:8px">{p.age} years old, {nationName(p.nation)}, {p.height.toFixed(2)}m, {p.foot > 0 ? 'right' : 'left'} footed{p.weakFoot > 0.6 ? ' but good with both' : ''}. {c ? mine ? 'Yours.' : <>Plays for <ClubLink c={c} />.</> : at ? `Plays for ${at}.` : 'Without a club.'}</p></div>
      </div>
      {offer && <section class="panel lit row between wrap"><span><b>{clubName(w, offer.from)}</b> <span class="mist">have bid {money(offer.fee)}.</span></span><div class="row"><OfferButtons id={offer.id} /></div></section>}
      <div class="row wrap" style="gap:12px 26px"><Fact l="Last season" v={lastLine(p)} /><Fact l="Value" v={money(p.value)} /><Fact l="Form" v={p.form.length ? <span class="row" style="gap:3px">{p.form.map((x, i) => <Rate key={i} v={x} />)}</span> : 'None yet'} /></div>
      <Panes at={t} of={[['look', 'Overview'], ['skills', 'Figures'], ...(mine ? [['work', 'Training'] as [string, string]] : []), ['deal', 'Contract'], ['record', 'Record']]}>
        {t === 'look' && <>
          <p class="note">{mine ? <b>{promise(p)}.</b> : word.good.length ? <><b>He stands out for {word.good.map((k) => SKILL_NAME[k].toLowerCase()).join(' and ')}.</b>{word.poor.length ? ` ${SKILL_NAME[word.poor[0]!]} lets him down.` : ''} That is from our scouts.</> : p.known >= 0.5 ? 'Our scouts say nothing stands out about him for his position.' : p.until !== undefined ? 'We hardly know him. Look at his seasons elsewhere under Record, or send a scout.' : 'We hardly know him. Look at his figures, or send a scout.'}{mood && (mood.tone === 'warn' || mood.tone === 'bad') ? ` ${mood.head}.` : ''}</p>
          {!mine && <Scout p={p} />}
          <Scores p={p} />
          {mine && <Himself p={p} />}
          {mine && <CoachView p={p} />}
          {mine && p.pos[0] !== 'GK' && <Places p={p} />}
          <section class="panel"><header><h2>What he is like</h2></header>
            {seen === 0 && !rd.length ? <p class="empty">We have barely seen him. Send a scout, or play against him.</p> : <ul class="list">
              {rd.slice(0, 4).map((r) => <li key={r.key}>{r.text}<span class="tiny haze"> {Math.abs(r.z) > 1.7 ? ', more than almost anyone in his position' : ''}</span></li>)}
              {nat.slice(0, seen).map((n) => <li key={n.key} class="mist">{n.text}</li>)}
              {le.slice(0, 3).map((x) => <li key={x.habit}><span class="amber">Learned from experience:</span> he {x.text}</li>)}
            </ul>}
          </section>
          {/* once he is ours we have better ways to judge him */}
          {!mine && <ScoutFilm id={id} />}
          {bonds.length > 0 && <section class="panel"><header><h2>Understanding with team-mates<Info about="understanding" text="How well he and a team-mate know each other's game. It grows as they find each other with passes, in matches and in training, and most when one sets up a goal for the other. They spot each other sooner and their passes to each other are a little better. It starts again if he changes club." /></h2></header>
            <ul class="list" style="--pad:6px">{bonds.map(([q, v]) => <li key={q} class="row between wrap"><PlayerLink p={w.players[q]!} full /><span class="row" style="flex:0 1 250px"><span class="small mist grow">{v > 0.65 ? 'They read each other perfectly' : v > 0.45 ? 'They know each other well' : 'Starting to click'}</span><span style="width:60px"><Meter v={v} colour="var(--us)" label="Understanding" /></span></span></li>)}</ul></section>}
        </>}
        {t === 'skills' && <>
          <Evidence p={p} />
          <section class="panel"><header><h2>What he does with it</h2><span class="tiny haze">{Math.round(p.trace.n)} recent actions</span></header>{p.trace.n < 40 ? <p class="empty">He has not played enough for a pattern to show.</p> : <Fingerprint of={fingerprint(p, nm).filter((x) => p.pos[0] !== 'GK' || ['short', 'long', 'through', 'switch', 'carry'].includes(x.key))} />}</section>
          {mine && p.heat && p.heat.some((x) => x > 0) && <section class="panel"><header><h2>Where he gets it</h2><span class="tiny haze">Attacking left to right</span></header><HeatMap heat={p.heat} /></section>}
        </>}
        {t === 'work' && <><HisMarks p={p} /><HisWeek p={p} /></>}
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

/** Where he is at home, and where he is on his way to being. */
function Places({ p }: { p: Player }): JSX.Element {
  const all = ALL_POS.filter((x) => x !== 'GK').map((pos) => ({ pos, c: comfort(p, pos) })).filter(({ pos, c }) => c.v >= 0.6 || pos === p.learning).sort((a, b) => b.c.v - a.c.v).slice(0, 5);
  return <section class="panel"><header><h2>Where he can play<Info about="where he can play" text={'He settles into a position by playing matches there. Training for it helps, but less.\nWhat he no longer plays slowly fades.'} /></h2></header><ul class="list">{all.map(({ pos, c }, i) => <li key={pos} class="row"><PosTag pos={pos} off={!p.pos.includes(pos)} /><span class="grow">{i === 0 ? 'His best position' : c.word}</span>{p.learning === pos && <span class="small mist">Training for it</span>}</li>)}</ul></section>;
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
const Fact = ({ l, v }: { l: string; v: JSX.Element | string }): JSX.Element => <div><div class="tiny haze">{l}</div><b class="num">{v}</b></div>;
const lastLine = (p: Player): string => { const l = [...p.lines].reverse().find((x) => x.season < W().season && x.apps > 0); return !l ? 'None yet' : p.pos[0] === 'GK' || p.pos[0] === 'CB' ? `${plural(l.cleanSheets, 'clean sheet')} in ${l.apps}` : `${plural(l.goals, 'goal')}, ${plural(l.assists, 'assist')} in ${l.apps}`; };
function Seasons({ p, tot }: { p: Player; tot: ReturnType<typeof seasonTotal> }): JSX.Element {
  const w = W(), gk = p.pos[0] === 'GK', sum = (k: 'apps' | 'goals' | 'assists' | 'cleanSheets' | 'saves'): number => p.lines.reduce((a, l) => a + l[k], 0);
  return (
    <section class="panel flush"><header><h2>Record</h2></header>
      {tot.apps > 0 && <p class="small mist" style="padding:0 20px 8px">This season: {plural(tot.apps, 'match', 'matches')}, {gk ? `${tot.saves} saves, ${plural(tot.cleanSheets, 'clean sheet')}` : `${plural(tot.goals, 'goal')} from ${tot.xg.toFixed(1)} expected, ${plural(tot.assists, 'assist')}, ${Math.round((100 * tot.passesOk) / Math.max(1, tot.passes))}% of passes found, ${tot.takeOnsOk} of ${tot.takeOns} men beaten`}, {plural(tot.yellows, 'booking')}{tot.reds ? `, ${plural(tot.reds, 'red card')}` : ''}.</p>}
      <div class="scroll"><table><thead><tr><th>Season</th><th>Club</th><th class="r">Apps</th><th class="r">{gk ? 'Clean sheets' : 'Goals'}</th><th class="r">{gk ? 'Saves' : 'Assists'}</th><th class="r">Rating</th></tr></thead><tbody>{[...p.lines].reverse().map((l, i) => <tr key={i}><td>{seasonName(l.season)}</td><td class="mist">{clubName(w, l.club)}</td><td class="r">{l.apps}</td><td class="r">{gk ? l.cleanSheets : l.goals}</td><td class="r">{gk ? l.saves : l.assists}</td><td class="r"><Rate v={l.rating} /></td></tr>)}{!p.lines.length && <tr><td colSpan={6} class="empty">No matches on record yet.</td></tr>}</tbody>{p.lines.length > 1 && <tfoot><tr><td><b>Career</b></td><td class="mist">{plural(new Set(p.lines.map((l) => l.club)).size, 'club')}</td><td class="r"><b>{sum('apps')}</b></td><td class="r"><b>{sum(gk ? 'cleanSheets' : 'goals')}</b></td><td class="r"><b>{sum(gk ? 'saves' : 'assists')}</b></td><td class="r"><Rate v={p.lines.reduce((a, l) => a + l.rating * l.apps, 0) / Math.max(1, sum('apps'))} /></td></tr></tfoot>}</table></div></section>
  );
}

/** What he is paid and until when. */
function Terms({ p, more }: { p: Player; more?: Array<[string, string, string?]> }): JSX.Element {
  const w = W(), c = playsFor(w, p), y = 2025 + w.season + p.contract;
  const of: Array<[string, string, string?]> = [['Wage', `${money(p.wage)} a week`], ['Contract', !c ? 'None' : p.contract <= 1 ? 'Ends this summer' : `Until summer ${y}`, c && p.contract > 1 ? `${p.contract} seasons left, with this one` : undefined], ...(more ?? [])];
  return <div class="tiles">{of.map(([l, v, sub]) => <div key={l} class="tile"><div class="tiny haze">{l}</div><b class="num">{v}</b>{sub && <div class="tiny mist">{sub}</div>}</div>)}</div>;
}

/** His state of mind: what he would say, what is behind it, and what we have learnt about him. */
function Himself({ p }: { p: Player }): JSX.Element {
  const w = W(), m = moodOf(w, p), like = learned(p), all = traitsOf(p).length, on = onHisMind(p, w).slice(0, 5), now = feelsAbout(p, w);
  return (
    <section class="panel"><header><h2>His state of mind<Info about="his state of mind" text={'What has happened to him here, and how he has taken it. The same thing can hurt one man and please another.\nWhat he is like | comes out in how he takes things, so you get to know him over time.\nOn the pitch | a man who feels trusted starts a match surer of himself, and an angry one goes in harder.'} /></h2></header>
      <blockquote class="quote"><Words s={p} x={onLife(w, p)} /></blockquote>
      <p class={`mood ${m.tone}`}>{m.head}</p>
      {now.length > 0 && <ul class="list small">{now.map((x) => <li key={x.text}><span class={x.tone === 'warn' ? 'amber' : x.tone}>{x.text}</span></li>)}</ul>}
      {on.length > 0 && <><h3 class="small haze" style="margin:14px 0 4px">On his mind</h3><ul class="list small">{on.map((x) => <li key={`${x.k}${x.s}.${x.md}`} class="row between"><span>{fact(x)}</span><span class={`nowrap ${x.v <= -0.45 ? 'bad' : x.v <= -0.15 ? 'amber' : x.v < 0.15 ? 'haze' : 'good'}`}>{x.v <= -0.45 ? 'Took it badly' : x.v <= -0.15 ? 'Did not like it' : x.v < 0.15 ? 'Let it go' : x.v < 0.45 ? 'Pleased' : 'Delighted'}</span></li>)}</ul></>}
      <h3 class="small haze" style="margin:14px 0 6px">What he is like</h3>
      {like.length ? <div class="row wrap">{like.map((x) => <span key={x.t} class="tag">{x.word[0]!.toUpperCase() + x.word.slice(1)}</span>)}{like.length < all && <span class="small mist">You are still getting to know him.</span>}</div> : <p class="small mist">You do not know him well enough to say yet.</p>}
    </section>
  );
}

function Mine({ p }: { p: Player }): JSX.Element {
  const w = W(), [ask, setAsk] = useState<'deal' | 'go' | null>(null), d = renew(w, p.id), m = moodOf(w, p), sq = squadOf(w, me()), pay = placeOf(p, sq, (q) => q.wage), no = willNotTalk(p);
  const Step = ({ t, say: about, children }: { t: string; say: string; children: ComponentChildren }): JSX.Element => <li class="row between wrap"><div style="flex:1 1 230px"><b>{t}</b><div class="small mist">{about}</div></div>{children}</li>;
  return (
    <>
      <section class="panel"><header><h2>How he feels</h2></header>
        <p class={`mood ${m.tone}`}>{m.head}</p>
        {m.say.map((x) => <p key={x} class="small mist" style="margin-top:5px">{x}</p>)}
      </section>
      <section class="panel"><header><h2>His contract</h2></header>
        <Terms p={p} more={[['Share of the wages', `${Math.round((100 * p.wage) / Math.max(1, wageBill(w, me())))}%`, pay ? `${pay.at === 1 ? 'Our highest paid' : `${ordinal(pay.at)} highest of ${pay.of}`}` : undefined]]} />
        <ul class="list" style="margin-top:12px">
          <Step t="New contract" say={no ? 'He will not talk about one while he feels like this.' : `He would want ${money(d.wage)} a week for ${plural(d.years, 'season')}.`}><button class="btn" disabled={no} onClick={() => setAsk('deal')}>Offer a new contract</button></Step>
          <Step t={p.listed ? 'For sale' : 'Not for sale'} say={p.listed ? windowOpen(w) ? 'Clubs here and abroad know you will listen to offers.' : `Clubs know, but nobody can bid while the window is closed. ${windowNote(w)}.` : 'Other clubs can still bid for him.'}><button class="btn" onClick={() => act((x) => putUpForSale(x, p, !p.listed))}>{p.listed ? 'Take him off the market' : 'Put him up for sale'}</button></Step>
          <Step t="Release him" say={`He leaves for nothing, and it costs you ${money(p.wage * 8)}.`}><button class="btn quiet" onClick={() => setAsk('go')}>Release</button></Step>
        </ul>
      </section>
      {ask === 'deal' && <Dialog title={`A new deal for ${p.last}`} onClose={() => setAsk(null)}><p class="note">He wants {money(d.wage)} a week for {plural(d.years, 'season')}. He earns {money(p.wage)} now.</p><div class="row end"><button class="btn quiet" onClick={() => setAsk(null)}>Not now</button><button class="btn main" onClick={() => { say(act((x) => agree(x, p.id))); setAsk(null); }}>Agree the deal</button></div></Dialog>}
      {ask === 'go' && <Dialog title={`Release ${p.last}?`} onClose={() => setAsk(null)}><p class="note">You pay {money(p.wage * 8)} to end his contract, and he leaves for nothing. This cannot be undone.</p><div class="row end"><button class="btn quiet" onClick={() => setAsk(null)}>Keep him</button><button class="btn warn" onClick={() => { say(act((x) => release(x, p.id))); setAsk(null); }}>Release him</button></div></Dialog>}
    </>
  );
}

function Theirs({ p }: { p: Player }): JSX.Element {
  const w = W(), c = clubOfPlayer(w, p.id), at = playsFor(w, p, c), my = me(), [deal, setDeal] = useState(false), no = refuses(w, p, my), open = windowOpen(w) || !at;
  return (
    <section class="panel col" style="gap:14px"><h2>{at ? 'His contract' : 'No contract'}</h2>
      <Terms p={p} more={no ? [] : [...(at ? [['They might ask', `About ${money(Math.round(asking(w, c, p) / 100) * 100)}`] as [string, string]] : []), ['He would want', `About ${money(demand(w, p, my))} a week`]]} />
      <div class="row wrap">
        <button class="btn main" disabled={!open || !!no} onClick={() => setDeal(true)}>{at ? 'Make an offer' : 'Sign him'}</button>
      </div>
      <p class="small mist">{no ? `${p.last} ${no}.` : !open ? `${windowNote(w)}.` : `You have ${money(my.cash)}.${p.until === undefined ? '' : at ? ` ${at} will keep him if nobody has bought him when the window shuts.` : ` He will find a club somewhere else after matchday ${p.until + 1}.`}`}</p>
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
      <button class="btn" disabled={p.known > 0.84} onClick={() => { const no = scouting ? null : nobodyToSend(w); if (no) { say(no, true); return; } act((x) => { if (scouting) x.scouts = x.scouts.filter((s) => s.player !== p.id); else follow(x, p.id); }); }}>{scouting ? 'Call the scout back' : p.known > 0.84 ? 'Fully scouted' : 'Send a scout'}</button>
    </div>
  );
}
function Deal({ p, close }: { p: Player; close: () => void }): JSX.Element {
  const w = W(), my = me(), c = clubOfPlayer(w, p.id), at = playsFor(w, p, c), [fee, setFee] = useState(at ? Math.min(my.cash, tidy(asking(w, c, p) * 0.9)) : 0), [note, setNote] = useState(''), [yes, setYes] = useState(!at), want = demand(w, p, my);
  return (
    <Dialog title={yes ? `Terms for ${p.last}` : `Bid for ${p.last}`} onClose={close}>
      {!yes ? <form class="col" noValidate onSubmit={(e) => { e.preventDefault(); const r = bid(w, p.id, fee); setNote(r.say); if (r.ok) setYes(true); else if (r.counter) setFee(Math.min(my.cash, r.counter)); }}>
        <label class="field"><span>Fee, in thousands of pounds ({money(fee)})</span><input type="number" min={0} step={10} max={my.cash} value={fee} onInput={(e) => setFee(Math.max(0, Number(e.currentTarget.value) || 0))} /></label>
        <p class="small mist">We value him at about {money(p.value)}. You have {money(my.cash)}.</p>{note && <p class="amber" role="status">{note}</p>}
        <div class="row end"><button type="button" class="btn quiet" onClick={close}>Leave it</button><button class="btn main">Bid {money(fee)}</button></div></form>
        : <><p class="note">{at ? `${at} accept ${money(fee)}. ` : ''}{p.last} wants {money(want)} a week.</p><div class="row end"><button class="btn quiet" onClick={close}>Walk away</button><button class="btn main" onClick={() => { const r = act((x) => sign(x, p.id, fee)); say(r.say, !r.ok); close(); }}>Sign him</button></div></>}
    </Dialog>
  );
}
