import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { jobOffers, me, newSeason, quit, seasonSummary, takeJob, trained, W, act } from './store.ts';
import { Crest, Face, money, PlayerLink, Rate } from './kit.tsx';
import { clubOf, schoolOf, squadOf } from '../world/brains.ts';
import { ordinal, seasonTotal } from '../world/week.ts';
import { seasonName } from '../world/season.ts';
import { target } from '../world/world.ts';
import { CUP_NAME, LEAGUE_NAMES } from '../world/types.ts';

export function Summer(): JSX.Element {
  const w = W(), c = me(), s = useMemo(seasonSummary, [w.season]), jobs = useMemo(jobOffers, [w.season]), [busy, setBusy] = useState(false);
  const mine = squadOf(w, c).map((p) => ({ p, t: seasonTotal(p, w.season) })).filter((x) => x.t.apps > 9).sort((a, b) => b.t.rating - a.t.rating).slice(0, 5), ends = squadOf(w, c).filter((p) => p.contract <= 1);
  const up = s.up.includes(c.id), down = s.down.includes(c.id), made = s.mine.pos <= w.board.target;
  const line = s.champion === c.id || s.second === c.id ? 'Champions.' : up ? 'Promoted.' : down ? 'Relegated.' : made ? 'Job done.' : 'Short of what they wanted.';
  const go = (job?: string): void => { setBusy(true); void trained().then(() => setTimeout(() => newSeason(job), 30)); };
  return (
    <div class="shell" style={{ '--club': c.colours[0] }}><main class="page" style="max-width:1100px">
      <div class="row" style="gap:20px"><Crest club={c} size={84} /><div><p class="mist">{seasonName(w.season)}, the season is over</p><h1 style="font-size:clamp(2.2rem,5vw,3.6rem)">{line}</h1><p class="mist">{ordinal(s.mine.pos)} in the {LEAGUE_NAMES[s.mine.div]} with {s.mine.pts} points. The board asked you to {w.board.text.toLowerCase()}.</p></div></div>
      <div class="cols two">
        <section class="panel lit"><header><h2>Honours</h2></header><ul class="list">{([[LEAGUE_NAMES[0], s.champion], [LEAGUE_NAMES[1], s.second], [CUP_NAME, s.cup]] as const).map(([n, id]) => id ? <li key={n} class="row"><Crest club={clubOf(w, id)} size={30} /><span class="grow"><b>{clubOf(w, id).name}</b><div class="small mist">{n}</div></span></li> : null)}</ul>
          <p class="small mist" style="margin-top:10px">Going up: {s.up.map((x) => clubOf(w, x).name).join(', ')}.<br />Going down: {s.down.map((x) => clubOf(w, x).name).join(', ')}.<br />Top scorer: {s.scorer[0]}, {s.scorer[2]} goals. Player of the season: {s.player[0]}.</p></section>
        <section class="panel"><header><h2>Your best this season</h2></header><ul class="list">{mine.map(({ p, t }) => <li key={p.id} class="row"><Face p={p} size={44} /><span class="grow"><PlayerLink p={p} full /><div class="small mist">{t.apps} matches, {t.goals} goals, {t.assists} assists</div></span><Rate v={t.rating} /></li>)}</ul></section>
      </div>
      {ends.length > 0 && <section class="panel"><header><h2>Contracts that end now</h2></header><p class="note small" style="margin-bottom:8px">Open a player and go to Contract to offer him a new deal. Anyone left on this list when the new season starts will leave for nothing.</p><div class="row wrap">{ends.map((p) => <span key={p.id} class="tag" style="padding:5px 9px"><PlayerLink p={p} />&nbsp;<span class="mist">{p.pos[0]}, {p.age}, {money(p.value)}</span></span>)}</div></section>}
      {jobs.length > 0 && <section class="panel"><header><h2>Your phone has been ringing</h2></header><ul class="list">{jobs.map((id) => { const x = clubOf(w, id); return <li key={id} class="row wrap"><Crest club={x} size={40} /><span class="grow"><b>{x.name}</b><div class="small mist">{LEAGUE_NAMES[x.div]}. They would want you to {target(w, x).text.toLowerCase()}, with {money(x.cash)} to spend.</div></span><button class="btn" disabled={busy} onClick={() => go(id)}>Take the job</button></li>; })}</ul></section>}
      <div class="row wrap"><button class="btn main big" disabled={busy} onClick={() => go()}>{busy ? 'Players are coming back' : `Start ${seasonName(w.season + 1)} with ${c.name}`}</button><button class="btn quiet" onClick={quit}>Save and leave</button></div>
    </main></div>
  );
}

export function Sacked(): JSX.Element {
  const w = W(), c = me();
  return (
    <div class="shell"><main class="page" style="max-width:760px">
      <p class="mist">{c.name} have let you go</p><h1 style="font-size:clamp(2.2rem,5vw,3.4rem)">Sacked.</h1>
      <p class="note">It happens to everyone in the end. {w.jobs.length ? 'These clubs would give you another chance. They know what they are getting.' : 'Nobody is calling yet.'}</p>
      <section class="panel lit"><ul class="list">{w.jobs.map((id) => { const x = clubOf(w, id); return <li key={id} class="row wrap"><Crest club={x} size={44} /><span class="grow"><b>{x.name}</b><div class="small mist">{LEAGUE_NAMES[x.div]}. {target(w, x).text}. The last man's side {schoolOf(x).say}.</div></span><button class="btn main" onClick={() => { act((y) => { y.state = 'playing'; y.jobs = []; }); void takeJob(id); }}>Take the job</button></li>; })}</ul></section>
      <button class="btn quiet" onClick={quit}>Save and leave</button>
    </main></div>
  );
}
