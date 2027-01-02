/** The staff market: who works for us, who else could, and what there is to judge them by. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, say, W } from './store.ts';
import { ClubLink, Dialog, money, Seg, StaffFace, useSort, type Sorter } from './kit.tsx';
import { Info } from './hint.tsx';
import { talkTo } from './talk.tsx';
import { DutyPick } from './scoutreports.tsx';
import { Words } from './words.tsx';
import { onWork } from '../talk/words.ts';
import { factOf, knownOf, natureOf, onMind, showsIt } from '../world/aides.ts';
import { cannotHire, declines, giveAcademy, hire, letGo, midJob, onBooks, payOff, priceOf, putInCharge, wants } from '../world/backroom.ts';
import { clubName } from '../world/elsewhere.ts';
import { nationName } from '../world/names.ts';
import { total } from '../world/records.ts';
import { seasonName } from '../world/season.ts';
import { ageOf, coachesOf, coachOf, FIELD_NAME, LIMIT, titleOf, type Job, type Staff } from '../world/staff.ts';
import { character, manner } from '../world/manners.ts';

const JOBS: Array<[Job, string, string]> = [['assistant', 'Assistant', 'Assistants'], ['coach', 'Coaches', 'Coaches'], ['scout', 'Scouts', 'Scouts']];
/** What each of them does for us. Everything here is something the game really does: see docs/STAFF.md. */
const DOES: Record<Job, string> = {
  assistant: 'He picks the side when you ask him to, fills the gaps when somebody drops out, and makes the substitutions if you let him. A good one goes by what he sees in training and not by a player\'s name.',
  coach: 'First-team coach | plans the week, leads the training and decides how quickly the players learn. He teaches what he knows best better than the rest.\nYouth coach | runs the academy. The lads there learn from him, and his eye decides how good his hunches about them are. Players of 20 and under learn from whichever of the two is better for them.',
  scout: 'The next opponent | he watches the side you play next and writes the report on them.\nTalent | he looks for good young players, and takes an assignment when you have somebody for him to find or follow.\nA good scout gets to more matches and learns more from each.',
};
/** What his record counts: the heading, the same in a sentence, and the small print. */
const PROVED: Record<Job, [head: string, of: string, about: string]> = {
  assistant: ['Won in charge', 'matches won', 'Matches his clubs won when he stood in for the manager. There are only a few each season, so look at all of them together.'],
  coach: ['Improved', 'players improved', 'How many of the players he worked with got better over the season.'],
  scout: ['Worked out', 'signings worked out', 'How many of the players signed on his word did well. There are only a few each season, so look at all of them together.'],
};
const share = (n: number, ok: number): string => (n ? `${Math.round((100 * ok) / n)}%` : '-');
const seasons = (n: number): string => `${n} ${n === 1 ? 'season' : 'seasons'}`;

export function Hiring(): JSX.Element {
  const [job, setJob] = useState<Job>('coach'), [out, setOut] = useState<Staff | null>(null);
  return (
    <>
      <section class="panel"><header><h2>Your staff</h2></header><div class="cols three posts">{JOBS.map(([j, one, many]) => <Post key={j} job={j} name={j === 'assistant' ? one : many} go={setOut} />)}</div></section>
      <Others job={job} pick={setJob} />
      {out && <Leaving s={out} close={() => setOut(null)} />}
    </>
  );
}

function Post({ job, name, go }: { job: Job; name: string; go: (s: Staff) => void }): JSX.Element {
  const w = W(), all = (w.staff ?? []).filter((s) => s.job === job), have = onBooks(w, job).length, room = LIMIT[job] - have, boss = coachOf(w), [on, setOn] = useState(''), charge = (s: Staff): void => { act((x) => putInCharge(x, s.id)); say(`${s.first} ${s.last} runs the training now.`); };
  return (
    <div><div class="row between"><h3>{name}<Info about={`what ${name.toLowerCase()} do`} text={DOES[job]} /></h3><span class="small mist num">{have > LIMIT[job] ? have : `${have} of ${LIMIT[job]}`}</span></div>
      <ul class="list">{all.map((s) => <li key={s.id} class="row top" style="gap:13px"><StaffFace s={s} size={54} plain /><div class="grow"><b>{s.first} {s.last}</b>{s.standIn && <> <span class="tag">Helping out</span></>}
        <div class="small mist">{titleOf(w, s)}, {ageOf(w, s)}{s.standIn ? '' : `, ${money(s.wage ?? 0)} a week`}</div>{s.field && <div class="small mist">Best at: {FIELD_NAME[s.field].toLowerCase()}</div>}
        <p class="small" style="margin-top:3px">{character(s)}</p>{s.inner?.warned && <p class="small amber">He is thinking of leaving.</p>}
        {on === s.id && <Himself s={s} />}
        {job === 'scout' && <div style="margin-top:8px"><DutyPick s={s} /></div>}
        <div class="row wrap" style="gap:4px;margin:6px 0 0 -10px"><button class="btn quiet small" onClick={() => talkTo(s.id)}>Talk to him</button>{!s.standIn && <button class="btn quiet small" aria-expanded={on === s.id} onClick={() => setOn(on === s.id ? '' : s.id)}>How he is getting on</button>}{s.duty === 'youth' && <button class="btn quiet small" data-tip={boss.standIn ? 'He runs the training from now on, and the academy as well until you find a youth coach.' : `He runs the training from now on, and ${boss.last} takes the academy.`} onClick={() => charge(s)}>{boss.standIn ? 'Put in charge' : 'Swap their jobs'}</button>}{job === 'coach' && s.duty !== 'youth' && boss !== s && <><button class="btn quiet small" data-tip="He plans the training from now on." onClick={() => charge(s)}>Put in charge</button><button class="btn quiet small" data-tip="He runs the academy from now on." onClick={() => { act((x) => giveAcademy(x, s.id)); say(`${s.first} ${s.last} looks after the academy now.`); }}>Give him the academy</button></>}{!s.standIn && <button class="btn quiet small" onClick={() => go(s)}>Let him go</button>}</div>
      </div></li>)}</ul>
      {room > 0 && <p class="empty">{job === 'assistant' ? 'The job is open.' : job === 'coach' ? boss.standIn ? 'You have no coach of your own.' : `You have no youth coach, so ${boss.last} looks after the academy as well.` : have ? 'Room for one more.' : 'Room for two.'}</p>}
    </div>
  );
}

/** How things are for him, what is behind it, and what we have learnt about him. */
function Himself({ s }: { s: Staff }): JSX.Element {
  const w = W(), now = showsIt(s, w), on = onMind(s, w).slice(0, 5), like = knownOf(s), all = natureOf(s).length;
  return (
    <div class="col" style="gap:8px;margin-top:8px">
      <blockquote class="quote" style="margin:0"><Words s={s} x={onWork(w, s)} /></blockquote>
      {now.length > 0 && <ul class="list small">{now.map((x) => <li key={x.text}><span class={x.tone === 'warn' ? 'amber' : x.tone}>{x.text}</span></li>)}</ul>}
      {on.length > 0 && <div><h4 class="small haze">On his mind</h4><ul class="list small">{on.map((m) => <li key={`${m.k}${m.s}.${m.md}${m.x ?? ''}`} class={m.v <= -0.4 ? 'bad' : m.v < 0 ? 'amber' : 'good'}>{factOf(m)}</li>)}</ul></div>}
      <div><h4 class="small haze">What he is like<Info about="what he is like" text={'You get to know him by how he takes things.\nHis mood | a man who feels valued does his job a little better, and one who has had enough may leave in the summer. He will tell you first.'} /></h4>
        {like.length ? <div class="row wrap" style="margin-top:4px">{like.map((x) => <span key={x.t} class="tag">{x.word[0]!.toUpperCase() + x.word.slice(1)}</span>)}{like.length < all && <span class="small mist">You are still getting to know him.</span>}</div> : <p class="small mist">You do not know him well enough to say yet.</p>}</div>
    </div>
  );
}

function Others({ job, pick }: { job: Job; pick: (j: Job) => void }): JSX.Element {
  const w = W(), [free, setFree] = useState(false), [come, setCome] = useState(true), [open, setOpen] = useState(''), [who, setWho] = useState<Staff | null>(null);
  const all = (w.hands ?? []).filter((s) => s.job === job && (!free || !s.club) && (!come || !declines(w, s))), rate = (s: Staff): number => { const t = total(s); return t.n ? t.ok / t.n : 0; };
  const last = (s: Staff) => s.record?.[s.record.length - 1], coach = job === 'coach', [head, , about] = PROVED[job];
  const cols: Sorter<Staff>[] = [{ key: 'name', label: 'Name', get: (s) => s.last }, { key: 'club', label: 'Club', hide: true, get: (s) => (s.club ? clubName(w, s.club) : '') }, ...(coach ? [{ key: 'field', label: 'Best at', hide: true, get: (s: Staff) => s.field ?? '' }] : []),
    { key: 'yrs', label: 'Seasons', r: true, hide: true, get: (s) => total(s).seasons }, { key: 'rec', label: head, r: true, get: rate }, { key: 'last', label: 'Last season', r: true, hide: true, get: (s) => { const x = last(s); return x?.n ? x.ok / x.n : 0; } }, { key: 'wage', label: 'Wage', r: true, get: wants }, { key: 'fee', label: 'Price', r: true, get: priceOf }];
  const { rows, head: th, by } = useSort(all, cols, 'wage');
  return (
    <section class="panel flush"><header><h2>Looking for a job, or open to an offer<Info about="the market" text={`${head} | ${about}\nPrice | what his club want for him. A man out of work costs only his wages.\nWhat somebody asks for goes by his last two seasons and the size of his club.`} /></h2></header>
      <div class="row wrap asks hiring"><Seg of={JOBS.map(([k, , l]) => [k, l])} value={job} onPick={(k) => { pick(k); setOpen(''); }} label="Job" /><label class="check"><input type="checkbox" checked={come} onChange={(e) => setCome(e.currentTarget.checked)} />Would join us</label><label class="check"><input type="checkbox" checked={free} onChange={(e) => setFree(e.currentTarget.checked)} />Out of work</label>{by}</div>
      <div class="scroll"><table><thead><tr>{cols.map(th)}</tr></thead><tbody>{rows.map((s) => <Man key={s.id} s={s} n={cols.length} open={open === s.id} flip={() => setOpen(open === s.id ? '' : s.id)} hire={() => setWho(s)} />)}{!rows.length && <tr><td colSpan={cols.length} class="empty">Nobody at the moment. New names turn up during the season.</td></tr>}</tbody></table></div>
      {who && <Joining s={who} close={() => setWho(null)} />}
    </section>
  );
}

function Man({ s, n, open, flip, hire: take }: { s: Staff; n: number; open: boolean; flip: () => void; hire: () => void }): JSX.Element {
  const w = W(), t = total(s), c = w.clubs.find((x) => x.id === s.club), last = s.record?.[s.record.length - 1], no = declines(w, s), of = PROVED[s.job][1];
  return (
    <>
      <tr class="press" onClick={flip}><td><button aria-expanded={open} style="text-align:left"><span class="row"><StaffFace s={s} size={46} club={c} plain /><span><b>{s.first} {s.last}</b><div class="small mist">{ageOf(w, s)}, {nationName(s.nation)}</div><div class="tiny haze hide-l">{s.field ? `${FIELD_NAME[s.field]}, ` : ''}{c?.name ?? 'out of work'}</div></span></span></button></td>
        <td class="hide-s">{c ? <ClubLink c={c} /> : <span class="mist">Out of work</span>}</td>{s.job === 'coach' && <td class="hide-s">{s.field ? FIELD_NAME[s.field] : '-'}</td>}
        <td class="r num hide-s">{t.seasons}</td><td class="r num"><b>{share(t.n, t.ok)}</b><div class="tiny haze">{t.ok} of {t.n}</div></td><td class="r num hide-s">{last ? <>{share(last.n, last.ok)}<div class="tiny haze">{last.ok} of {last.n}</div></> : '-'}</td>
        <td class="r num">{money(wants(s))}</td><td class="r num">{s.club ? money(priceOf(s)) : 'Free'}</td></tr>
      {open && <tr><td colSpan={n} style="white-space:normal"><div class="col" style="padding:4px 0 10px;max-width:620px">
        <p class="note">{manner(s)}</p>
        <div class="figures"><table><thead><tr><th>Season</th><th>Club</th><th class="r">{of[0]!.toUpperCase() + of.slice(1)}</th><th class="r">Share</th></tr></thead><tbody>{[...(s.record ?? [])].reverse().map((x) => <tr key={x.season}><td>{seasonName(x.season)}</td><td>{clubName(w, x.club)}</td><td class="r num">{x.ok} of {x.n}</td><td class="r num">{share(x.n, x.ok)}</td></tr>)}<tr><td><b>All</b></td><td>{seasons(t.seasons)}</td><td class="r num"><b>{t.ok} of {t.n}</b></td><td class="r num"><b>{share(t.n, t.ok)}</b></td></tr></tbody></table></div>
        <div class="row wrap"><button class="btn main" disabled={!!no} onClick={take}>Hire him</button>{no && <span class="small mist">{s.last} {no}.</span>}</div>
      </div></td></tr>}
    </>
  );
}

const Busy = ({ s }: { s: Staff }): JSX.Element | null => (midJob(W(), s) ? <p class="small amber">He is in the middle of something. A scout who is free takes it over, and if nobody is, it ends.</p> : null);

/** Taking somebody on. With no room left, one of ours has to make way. */
function Joining({ s, close }: { s: Staff; close: () => void }): JSX.Element {
  const w = W(), ours = onBooks(w, s.job), full = ours.length >= LIMIT[s.job], [pick, setPick] = useState(ours.length === 1 ? ours[0]!.id : ''), out = full ? ours.find((x) => x.id === pick) : undefined, no = full && !out ? null : cannotHire(w, s, out), c = w.clubs.find((x) => x.id === s.club);
  const go = (): void => { const r = act((x) => hire(x, s.id, out?.id)); say(r.say, !r.ok); close(); };
  return (
    <Dialog title={`Hire ${s.first} ${s.last}?`} onClose={close}>
      <p class="note">He wants {money(wants(s))} a week{c ? `, and ${c.name} want ${money(priceOf(s))} for him` : ' and can start now'}.</p>
      {full && <fieldset class="col" style="border:0;padding:0;gap:8px"><legend class="small mist" style="margin-bottom:6px">{s.job === 'assistant' ? 'You can only have one assistant, so yours has to go.' : `You can only have ${LIMIT[s.job] === 2 ? 'two' : LIMIT[s.job]}. Who makes way?`}</legend>
        {ours.map((x) => <label key={x.id} class="row check" style="gap:10px"><input type="radio" name="out" checked={pick === x.id} onChange={() => setPick(x.id)} /><StaffFace s={x} size={38} plain /><span><b>{x.first} {x.last}</b><span class="small mist" style="display:block">{titleOf(w, x)}, {money(payOff(x))} to let him go</span></span></label>)}</fieldset>}
      {out && <Busy s={out} />}
      {no && <p class="small amber" role="alert">{no}</p>}
      <div class="row end"><button class="btn quiet" onClick={close}>Not now</button><button class="btn main" disabled={(full && !out) || !!no} onClick={go}>{out ? `Replace ${out.last}` : 'Hire him'}</button></div>
    </Dialog>
  );
}

function Leaving({ s, close }: { s: Staff; close: () => void }): JSX.Element {
  const w = W(), only = s.job === 'assistant' || (s.job === 'coach' && s.duty !== 'youth' && coachesOf(w).length === 1);
  return (
    <Dialog title={`Let ${s.first} ${s.last} go?`} onClose={close}>
      <p class="note">It costs {money(payOff(s))}, and he will not come back. {only ? `Somebody from the youth side helps out until you find ${s.job === 'coach' ? 'a new coach' : 'a new assistant'}.` : ''}</p>
      <Busy s={s} />
      <div class="row end"><button class="btn quiet" onClick={close}>Keep him</button><button class="btn warn" onClick={() => { const r = act((x) => letGo(x, s.id)); say(r.say, !r.ok); close(); }}>Let him go</button></div>
    </Dialog>
  );
}
