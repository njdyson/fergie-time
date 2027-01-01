/** Training: the week the coach has planned, every way to change it, and what came of it. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, go, me, nextFixture, say, tab, trained, W } from './store.ts';
import { DAY, Face, list, Num, PlayerLink, plural, promise, Seg, SKILL_NAME, StaffFace, status, Tabs, useSort, type Sorter } from './kit.tsx';
import { Info } from './hint.tsx';
import { clock, Ground, Learns, Partner } from './ground.tsx';
import { HABIT_ASK } from './team.tsx';
import { clubOf, squadOf } from '../world/brains.ts';
import { drillFor, handBack, keepWeek, myWeek, setDay, SESSION, STEER, THEMES, toll, UNITS, unitOf, walk, type Day, type Load, type Steer, type Thinking, type Unit, type Walk } from '../world/plan.ts';
import { keySkills, type Player } from '../world/player.ts';
import { dateOf } from '../world/season.ts';
import { ENOUGH, readings, type Reading, type Test } from '../world/marks.ts';
import { FAIR, likely, onPens, spotKicks, type Spot } from '../world/pens.ts';
import { coachOf } from '../world/staff.ts';
import { DRILL_NAMES } from '../world/week.ts';
import type { Drill, World } from '../world/types.ts';
import type { SkillKey } from '../engine/types.ts';
import { fresh, TIRED } from '../match/heart.ts';

const LOADS: Array<[Load, string]> = [['light', 'Light'], ['normal', 'Normal'], ['hard', 'Hard']];
const UNIT: Record<Unit, string> = { gk: 'Keepers', def: 'Defenders', mid: 'Midfielders', att: 'Attackers' };
const DRILLS = Object.keys(SESSION) as Drill[];
const pct = (v: number): string => `${Math.round(100 * v)}%`;
const tone = (e: number): string => `var(--${fresh(e)})`;

export function Training(): JSX.Element {
  const t = tab.value.training ?? 'week', w = W(), plan = myWeek(w);
  return (
    <>
      <h1>Training</h1>
      <Tabs of={[['week', 'This week'], ['men', 'Players'], ['results', 'Results'], ['ground', 'Watch training']]} value={t} onPick={(k) => { tab.value = { ...tab.value, training: k }; }} />
      {t === 'week' ? plan ? <Week w={w} plan={plan} /> : <Done w={w} /> : t === 'men' ? <Men plan={plan} /> : t === 'results' ? <Results w={w} plan={plan} /> : <Ground />}
    </>
  );
}

/** What he calls them. */
const SAID: Record<Drill, string> = { balanced: 'a bit of everything', possession: 'passing', finishing: 'finishing', defending: 'one against one', fitness: 'sprints', running: 'a long run', gym: 'gym work', smallSided: 'small-sided games', crossing: 'crosses and headers', setPieces: 'set pieces', penalties: 'penalties', matchPrep: 'a practice match', rest: 'rest' };
/** What the coach has to say about his plan. */
export function coachSays(w: World, t: Thinking): string[] {
  const g = w.ground!, sq = squadOf(w, me()).filter((p) => p.injury <= 0), eleven = me().xi.map((id) => w.players[id]!).filter((p) => p && p.injury <= 0), weary = eleven.filter((p) => (p.now ?? p.energy) < 0.55), free = g.days - 1, own = (g.mine ?? w.standing?.[free] ?? []).filter(Boolean).length, out: string[] = [];
  const work = t.week.filter((d) => d.drill !== 'rest'), theme = t.first ? SAID[t.first] : '';
  if (own >= free) out.push('This is your week, boss. I will run it as you want it.');
  else if (free <= 3) out.push(work.length ? 'It is a quick turnaround, so the ones who are tired rest and the others train.' : 'It is a quick turnaround. I would give them all the time off.');
  else if (weary.length > 5) out.push('There are a lot of tired legs in there. I would start slowly.');
  else out.push('Their legs are fine, so we can get some work done.');
  if (own < free && theme && free > 3) out.push(w.steer?.aim === t.first ? `You asked for ${theme}, so that comes first.` : `I would start with ${theme}${t.first !== 'balanced' ? ', because I think that is where we are short' : ''}.`);
  const low = eleven.filter((p) => p.energy < TIRED);
  if (low.length) out.push(`${list(low.slice(0, 3).map((p) => p.last))}${low.length > 3 ? ' and a few others' : ''} will still be tired for the match${low.length > 3 ? '. I would think about changing the side' : ''}.`);
  else if (sq.length) out.push('They should be ready for the match.');
  return out;
}

function Week({ w, plan }: { w: World; plan: Thinking }): JSX.Element {
  const g = w.ground!, s = coachOf(w), [open, setOpen] = useState<number | null>(null), f = nextFixture(w), opp = f && clubOf(w, f.home === w.me ? f.away : f.home), from = w.calendar[g.md]!.day, own = g.mine ?? w.standing?.[g.days - 1] ?? [];
  const date = (i: number): string => DAY.format(dateOf(w.season, from + 1 + i)), changed = own.some(Boolean), steer = w.steer ?? STEER;
  const men = squadOf(w, me()).map((p) => ({ p, x: walk(p, plan.week, plan.sit) }));
  const set = (x: Partial<Steer>): void => act((v) => { v.steer = { ...(v.steer ?? STEER), ...x }; });
  return (
    <>
      <section class="panel lit">
        <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>{plural(g.days, 'day')} until {opp ? `${opp.name} ${f!.home === w.me ? 'at home' : 'away'}` : 'the next round'}</h2><p class="small mist">{s.first} {s.last}, your coach</p></div></div>
        <div class="says">{coachSays(w, plan).map((x, i) => <p key={i}>{i ? x : <b>{x}</b>}</p>)}</div>
        <div class="row wrap" style="margin-top:14px"><button class="btn main" onClick={() => void trained().then(() => say('Training is done for this week.'))}>Hold this training</button>{changed && <button class="btn" onClick={() => { act(handBack); setOpen(null); }}>Leave it to {s.first}</button>}<Info about="this week" text={`${s.first} has planned the week, and you can leave it to him. If you go straight to the match, this is what they will do.`} /></div>
      </section>
      <section class="panel"><header><h2>Day by day<Info about="changing a day" text={`Choose a day to change it. ${s.first} plans the other days around yours.`} /></h2></header>
        <ol class="days">{plan.week.map((d, i) => { const here = men.filter((m) => m.x.in[i]).length, split = Object.keys(d.split ?? {}).length; return <li key={i}><button class="day" aria-expanded={open === i} data-off={d.drill === 'rest' && !split ? '' : undefined} onClick={() => setOpen(open === i ? null : i)}><span class="small mist">{date(i)}</span><b>{DRILL_NAMES[d.drill][0]}</b><span class="small">{d.drill === 'rest' && !split ? '' : `${LOADS.find((l) => l[0] === d.load)![1]}, ${here} training`}</span>{split > 0 && <span class="small mist">Split into groups</span>}{own[i] && <span class="tag" style="justify-self:start">Your choice</span>}</button></li>; })}
          <li><div class="day match"><span class="small mist">{date(g.days - 1)}</span><b>{opp ? `${opp.name} ${f!.home === w.me ? '(H)' : '(A)'}` : 'No match'}</b><span class="small">{opp ? 'Match day' : ''}</span></div></li></ol>
        {open !== null && plan.week[open] && <Edit key={open} i={open} d={plan.week[open]!} title={date(open)} mine={!!own[open]} coach={s.first} men={men} />}
        {changed && !w.standing?.[g.days - 1] && <div class="row wrap" style="margin-top:12px"><button class="btn small" onClick={() => { act(keepWeek); say(`Every week with ${g.days} days will go like this.`); }}>Use this plan every time we have {g.days} days</button></div>}
        {w.standing?.[g.days - 1] && <p class="small mist" style="margin-top:12px">You use this plan every time there are {g.days} days between matches.</p>}
      </section>
      <div class="cols two">
        <Legs men={men} />
        <section class="panel"><header><h2>What you want from {s.first}<Info about="this" text="He keeps to this every week." /></h2></header>
          <div class="col" style="gap:16px">
            <label class="field"><span>Work most on</span><select value={steer.aim ?? ''} onChange={(e) => set({ aim: (e.currentTarget.value || null) as Drill | null })}><option value="">Whatever he thinks we need</option>{THEMES.map((k) => <option key={k} value={k}>{DRILL_NAMES[k][0]}</option>)}</select></label>
            <div class="field"><span>How hard to work them</span><div><Seg label="How hard to work them" of={[['easy', 'Keep them fresh'], ['normal', 'Normal'], ['hard', 'Hard']]} value={steer.push} onPick={(k) => set({ push: k })} /></div></div>
            <label class="field"><span>Who misses a session</span><select value={steer.sit === null ? '' : String(steer.sit)} onChange={(e) => set({ sit: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })}><option value="">Let him decide</option><option value="0">Nobody</option><option value="0.6">Only the very tired</option><option value="0.8">Anyone who is a little tired</option></select></label>
          </div>
        </section>
      </div>
    </>
  );
}

function Edit({ i, d, title, mine, coach, men }: { i: number; d: Day; title: string; mine: boolean; coach: string; men: Array<{ p: Player; x: Walk }> }): JSX.Element {
  const put = (x: Partial<Day>): void => act((v) => setDay(v, i, { ...structuredClone(d), ...x })), [parts, setParts] = useState(!!d.split);
  const cost = (k: Drill): number => { const on = men.filter((m) => m.p.injury <= 0 && m.p.pos[0] !== 'GK'); return on.reduce((s, m) => s + toll(m.p, { drill: k, load: d.load }), 0) / Math.max(1, on.length); };
  const unit = (u: Unit, k: string): void => { const s = { ...(d.split ?? {}) }; if (k) s[u] = k as Drill; else delete s[u]; const { split: _, ...rest } = structuredClone(d); act((v) => setDay(v, i, Object.keys(s).length ? { ...rest, split: s } : rest)); };
  const away = men.filter((m) => !m.x.in[i] && drillFor(d, m.p) !== 'rest').map((m) => m.p);
  return (
    <div class="edit">
      <div class="row between wrap"><h3>{title}</h3>{mine && <button class="btn quiet small" onClick={() => act((v) => setDay(v, i, null))}>Let {coach} choose</button>}</div>
      <div class="picks" role="group" aria-label="Session">{DRILLS.map((k) => <button key={k} class="btn" aria-pressed={d.drill === k} onClick={() => put({ drill: k, ...(d.drill === 'rest' ? { load: 'normal' as Load } : {}) })}><b>{DRILL_NAMES[k][0]}</b><span class="small mist">{DRILL_NAMES[k][1]}</span>{k !== 'rest' && <span class="tiny haze">{cost(k) < 0.005 ? 'Takes almost nothing out of them' : `Takes about ${pct(cost(k))} of their energy`}</span>}</button>)}</div>
      {(d.drill !== 'rest' || d.split) && <div class="row wrap" style="gap:14px"><Seg label="How hard" of={LOADS} value={d.load} onPick={(k) => put({ load: k })} /><Info about="how hard they work" text="Harder means more goes at everything. They learn more, and it takes more out of them." /></div>}
      <div><button class="btn quiet small" aria-expanded={parts} onClick={() => setParts(!parts)}>{parts ? 'Hide groups' : 'Give a group something different'}</button></div>
      {parts && <div class="units">{UNITS.map((u) => <label key={u} class="field"><span>{UNIT[u]}, {men.filter((m) => unitOf(m.p) === u && m.p.injury <= 0).length}</span><select value={d.split?.[u] ?? ''} onChange={(e) => unit(u, e.currentTarget.value)}><option value="">With the rest</option>{DRILLS.map((k) => <option key={k} value={k}>{DRILL_NAMES[k][0]}</option>)}</select></label>)}</div>}
      {away.length > 0 && <p class="small mist">Not training: {away.length > 9 ? `${away.slice(0, 8).map((p) => p.last).join(', ')} and ${away.length - 8} more` : list(away.map((p) => p.last))}. They are {away.some((p) => p.injury > 0) ? 'injured or need the rest' : 'tired, or you have told them to rest'}.</p>}
    </div>
  );
}

/** Now, and what is expected by the match. */
function Bar({ now, then, label }: { now: number; then: number; label: string }): JSX.Element {
  return <div class="legbar" role="img" aria-label={label}><i style={{ width: pct(then), background: tone(then), opacity: 0.45 }} /><i style={{ width: pct(Math.min(now, then)), background: tone(now) }} /></div>;
}
function Legs({ men }: { men: Array<{ p: Player; x: Walk }> }): JSX.Element {
  const [all, setAll] = useState(false), c = me(), rows = men.filter((m) => m.p.injury <= 0).sort((a, b) => a.x.end - b.x.end), show = all ? rows : rows.filter((m) => c.xi.includes(m.p.id));
  return (
    <section class="panel"><header><h2>Energy<Info about="energy" text="What each player has now, and what he should have for the match. Days off and good stamina bring it back. Training uses some up." /></h2></header>
      <table class="legs"><thead><tr><th>Player</th><th class="hide-xs" /><th class="r">Now</th><th class="r">For the match</th></tr></thead><tbody>{show.map(({ p, x }) => { const now = p.now ?? p.energy; return <tr key={p.id}><td><Num p={p} /> <PlayerLink p={p} /> <span class="tiny haze">{p.pos[0]}</span></td><td class="hide-xs" style="width:38%"><Bar now={now} then={x.end} label={`${pct(now)} now, ${pct(x.end)} for the match`} /></td><td class="r num">{pct(now)}</td><td class="r num" style={{ color: x.end < 0.72 ? tone(x.end) : undefined }}><b>{pct(x.end)}</b></td></tr>; })}</tbody></table>
      <div style="margin-top:10px"><button class="btn quiet small" onClick={() => setAll(!all)}>{all ? 'Show only the side' : 'Show the whole squad'}</button></div>
    </section>
  );
}

/** Training is over for this week. */
function Done({ w }: { w: World }): JSX.Element {
  const s = w.session, week = s?.week, tired = squadOf(w, me()).filter((p) => p.injury <= 0 && p.energy < 0.72), from = s ? w.calendar[s.md]?.day : undefined;
  return (
    <>
      <section class="panel lit"><header><div><h2>{w.md ? 'Training is done for this week' : 'Training starts after the first match'}</h2><p class="small mist">{!w.md ? 'The coach will plan each week for you, and you can change anything you like.' : tired.length ? `Still tired: ${list(tired.slice(0, 6).map((p) => p.last))}${tired.length > 6 ? ` and ${tired.length - 6} more` : ''}.` : 'Everybody has the legs for the match.'}</p></div></header>
        {w.md > 0 && <div class="row wrap"><button class="btn" onClick={() => go('team', 'side')}>Pick the team</button><button class="btn" onClick={() => go('training', 'ground')}>Watch training</button></div>}
      </section>
      {week && from !== undefined && <section class="panel"><header><h2>What they did</h2></header><ol class="days">{week.map((d, i) => <li key={i}><div class="day" data-off={d.drill === 'rest' ? '' : undefined}><span class="small mist">{DAY.format(dateOf(s!.season, from + 1 + i))}</span><b>{DRILL_NAMES[d.drill][0]}</b><span class="small">{d.drill === 'rest' ? '' : LOADS.find((l) => l[0] === d.load)![1]}</span></div></li>)}</ol></section>}
    </>
  );
}

const CHOICE = ['First choice', 'Second choice', 'Third choice'];
type Kind = Test | 'pen';
/** The figures that have come out of training: times, weights and penalties. */
function Results({ w, plan }: { w: World; plan: Thinking | null }): JSX.Element {
  const [k, setK] = useState<Kind>('race');
  return (
    <>
      <div class="scroll" style="margin-bottom:14px"><Seg label="What to look at" of={[['race', 'Speed'], ['run', 'Endurance'], ['gym', 'Strength'], ['pen', 'Penalties']]} value={k} onPick={setK} /></div>
      {k === 'pen' ? <Pens w={w} plan={plan} /> : <Measured key={k} w={w} plan={plan} k={k} />}
    </>
  );
}
/** Is a session like this already in the week? If not, a way to put one there. */
function Planned({ w, plan, drill, name }: { w: World; plan: Thinking | null; drill: Drill; name: string }): JSX.Element {
  const day = plan ? plan.week.findIndex((d) => d.drill === drill || Object.values(d.split ?? {}).includes(drill)) : -1, from = w.ground ? w.calendar[w.ground.md]?.day : undefined;
  return day >= 0 && from !== undefined ? <span class="small mist">There is a {name} session on {DAY.format(dateOf(w.season, from + 1 + day))}.</span> : plan ? <button class="btn small" onClick={() => go('training', 'week')}>Plan a {name} session</button> : <span class="small mist">You can plan a session after the next match.</span>;
}

interface Figure { label: string; short: string; say: (v: number) => string; /** is a bigger one better? */ up: boolean }
const sec = (v: number): string => v.toFixed(2);
const TESTS: Record<Test, { title: string; about: string; none: string; drill: Drill; name: string; of: Figure[] }> = {
  race: { title: 'Speed', drill: 'fitness', name: 'sprint', about: 'Seconds from a standing start. Ten metres is mostly how quickly he gets going, and thirty is mostly how fast he is at full tilt.', none: 'Nobody has been timed yet. The sprints are timed in every session that has some.', of: [{ label: '10 metres', short: '10 m', say: sec, up: false }, { label: '30 metres', short: '30 m', say: sec, up: false }] },
  run: { title: 'Endurance', drill: 'running', name: 'long run', about: 'Everyone sets off at his own pace and keeps it up until he is out of breath. How long he lasts is his endurance. The distance also depends on how fast he is.', none: 'Nobody has been on a long run yet.', of: [{ label: 'Kept going', short: 'Kept going', say: clock, up: true }, { label: 'Distance', short: 'Distance', say: (v) => `${Math.round(v)} m`, up: true }] },
  gym: { title: 'Strength', drill: 'gym', name: 'gym', about: 'The most he has squatted in a session.', none: 'Nobody has been in the gym yet.', of: [{ label: 'Squat', short: 'Squat', say: (v) => `${Math.round(v)} kg`, up: true }] },
};
function Measured({ w, plan, k }: { w: World; plan: Thinking | null; k: Test }): JSX.Element {
  const t = TESTS[k], fig = t.of.map((f, at) => ({ ...f, at })), all = readings(squadOf(w, me()), k), main = k === 'race' ? 1 : 0;
  const cols: Sorter<Reading>[] = [{ key: 'name', label: 'Player', get: (r) => r.p.last }, ...fig.map((f, i): Sorter<Reading> => ({ key: `f${i}`, label: f.short, r: true, get: (r) => r.usual[f.at]! })), { key: 'last', label: 'Last time', r: true, hide: true, get: (r) => r.last[fig[main]!.at]! }, { key: 'n', label: 'Times', r: true, get: (r) => r.n }], { rows, head } = useSort(all, cols, `f${main}`, fig[main]!.up);
  const f = fig[main]!, change = (r: Reading): JSX.Element | null => { const c = r.change?.[f.at]; if (c === undefined || k !== 'gym' || Math.abs(c) < 4) return null; return <span class={`tiny ${c > 0 ? 'good' : 'bad'}`}> {c > 0 ? '+' : '-'}{Math.abs(c).toFixed(0)}</span>; };
  return (
    <section class="panel short"><header><div><h2>{t.title}{all.length > 0 && <Info about={t.title.toLowerCase()} text={`${t.about}\nThese are averages of his last few. Nobody is at his best every day, so anything from fewer than ${ENOUGH} times is faded.`} />}</h2>{!all.length && <p class="small mist">{t.none}</p>}</div></header>
      {all.length > 0 && <table><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map((r) => <tr key={r.p.id}><td><Num p={r.p} /> <PlayerLink p={r.p} /> <span class="tiny haze">{r.p.pos[0]}</span></td>{fig.map((x, i) => <td key={x.short} class="r num nowrap"><span class={r.n < ENOUGH ? 'haze' : undefined} style={i === main ? 'font-weight:700' : undefined}>{x.say(r.usual[x.at]!)}</span>{i === main && change(r)}</td>)}<td class="r num hide-s">{f.say(r.last[f.at]!)}</td><td class="r num">{r.n}</td></tr>)}</tbody></table>}
      <div class="row wrap" style={{ marginTop: all.length ? '12px' : '0' }}><Planned w={w} plan={plan} drill={t.drill} name={t.name} /></div>
    </section>
  );
}

/** Who has scored what from the spot in training, and who takes them in matches. */
function Pens({ w, plan }: { w: World; plan: Thinking | null }): JSX.Element {
  const s = coachOf(w), rows = spotKicks(w), took = rows.filter((r) => r.n > 0), set = (w.takers ?? []).map((id) => (rows.some((r) => r.p.id === id) ? id : ''));
  const pick = (i: number, id: string): void => act((v) => { const t = CHOICE.map((_, k) => (k === i ? id : set[k] && set[k] !== id ? set[k]! : '')); v.takers = t.filter(Boolean); });
  const said = (r: Spot): string => `${r.p.last}${r.n ? `, ${r.ok} of ${r.n}` : ''}`;
  return (
    <>
      <section class="panel lit">
        <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>Who takes our penalties<Info about="penalty takers" text="In a match, the first of your choices who is on the pitch takes it. They go first in a shoot-out too." /></h2><p class="small mist">{s.first} {s.last}, your coach</p></div></div>
        <div class="says">{onPens(w).map((x, i) => <p key={i}>{i ? x : <b>{x}</b>}</p>)}</div>
        <div class="units" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))">{CHOICE.map((label, i) => <label key={label} class="field"><span>{label}</span><select value={set[i] ?? ''} disabled={i > 0 && !set[i - 1]} onChange={(e) => pick(i, e.currentTarget.value)}><option value="">{i ? 'Nobody' : 'Let them sort it out'}</option>{rows.map((r) => <option key={r.p.id} value={r.p.id}>{said(r)}</option>)}</select></label>)}</div>
      </section>
      <section class="panel short"><header><div><h2>Penalties in training{took.length > 0 && <Info about="these scores" text="Everything they have taken for you so far. With few kicks a lot of it is luck, so look at the likely range: the true figure is inside it about eight times in ten." />}</h2>{!took.length && <p class="small mist">Nobody has taken any yet. Choose a penalty session for one of the days this week, and the scores are kept here.</p>}</div></header>
        {took.length > 0 && <table><thead><tr><th>Player</th><th class="r">Scored</th><th class="r">Rate</th><th class="r">Likely range</th></tr></thead><tbody>{took.map((r) => { const [lo, hi] = likely(r); return <tr key={r.p.id}><td><Num p={r.p} /> <PlayerLink p={r.p} /> <span class="tiny haze">{r.p.pos[0]}</span>{set.includes(r.p.id) && <span class="tag" style="margin-left:6px">{CHOICE[set.indexOf(r.p.id)]}</span>}</td><td class="r num nowrap">{r.ok} of {r.n}</td><td class="r num"><b class={r.n < FAIR ? 'haze' : undefined}>{pct(r.ok / r.n)}</b></td><td class="r num nowrap">{pct(lo)} to {pct(hi)}</td></tr>; })}</tbody></table>}
        <div class="row wrap" style={{ marginTop: took.length ? '12px' : '0' }}><Planned w={w} plan={plan} drill="penalties" name="penalty" /></div>
      </section>
    </>
  );
}

function Men({ plan }: { plan: Thinking | null }): JSX.Element {
  const w = W(), sq = squadOf(w, me()).sort((a, b) => a.age - b.age);
  const grow = (p: Player): Array<[SkillKey, number]> => (Object.entries(p.growth) as Array<[SkillKey, number]>).filter((x) => Math.abs(x[1]) > 0.008).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  return (
    <section class="panel flush"><header><h2>One to one<Info about="one to one work" text={'Extra work on one skill, a position to learn, a team-mate to train with, and one habit to encourage or break.\nA player learns most from something he can only just do, and from a better player he gets on with.\nIn a new position he does the drills and practice matches of that job. Playing matches there teaches him about three times as much.'} /></h2></header>
      <div class="scroll"><table><thead><tr><th>Player</th><th class="r">Age</th><th class="r">Energy</th><th class="hide-s">What the coaches say</th><th>Extra work on</th><th>Trains as</th><th>Trains with</th><th>Habit to work on</th><th>This season</th></tr></thead><tbody>{sq.map((p) => { const st = status(p), e = plan ? walk(p, plan.week, plan.sit).end : p.energy; return <tr key={p.id}>
        <td><span class="row"><Face p={p} size={36} /><Num p={p} /><span><PlayerLink p={p} /><div class="tiny haze">{p.pos[0]}{p.injury > 0 ? `, ${st!.text.toLowerCase()}` : ''}</div></span></span></td><td class="r">{p.age}</td><td class="r num" style={{ color: e < 0.72 ? tone(e) : undefined }}>{pct(e)}</td><td class="hide-s small mist">{promise(p)}</td>
        <td><select class="slim" style="min-width:128px" aria-label={`Extra work for ${p.last}`} value={p.focus ?? ''} onChange={(ev) => { const v = ev.currentTarget.value; act(() => { p.focus = (v || null) as Player['focus']; }); }}><option value="">Nothing extra</option><option value="rest">No training, just rest</option>{keySkills(p.pos[0]!).map((k) => <option key={k} value={k}>{SKILL_NAME[k]}</option>)}</select></td>
        <td><Learns p={p} /></td>
        <td><Partner p={p} slim /></td>
        <td><select class="slim" style="min-width:150px" aria-label={`Habit for ${p.last}`} value={p.coach ? `${p.coach.habit}|${p.coach.dir}` : ''} onChange={(ev) => { const v = ev.currentTarget.value; act(() => { const [h, d] = v.split('|'); p.coach = v ? { habit: Number(h), dir: Number(d) as 1 | -1 } : null; }); }}><option value="">Let him play</option>{p.pos[0] !== 'GK' && HABIT_ASK.map(([h, d, s]) => <option key={`${h}${d}`} value={`${h}|${d}`}>{s}</option>)}</select></td>
        <td class="small nowrap">{grow(p).length ? grow(p).map(([k, v]) => <div key={k} class={v > 0 ? 'good' : 'bad'}>{v > 0 ? '▴' : '▾'} {SKILL_NAME[k]}</div>) : <span class="haze">No change yet</span>}</td></tr>; })}</tbody></table></div>
    </section>
  );
}
