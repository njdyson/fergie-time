/** Training: the week the coach has planned, every way to change it, and what came of it. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, go, me, nextFixture, say, tab, trained, W } from './store.ts';
import { DAY, Face, list, Num, PlayerLink, plural, promise, Seg, SKILL_NAME, StaffFace, status, Tabs, useSort, type Sorter } from './kit.tsx';
import { Info } from './hint.tsx';
import { Ground, Learns, Partner } from './ground.tsx';
import { HABIT_ASK } from './team.tsx';
import { clubOf, squadOf } from '../world/brains.ts';
import { amount, coachSays, DRILL, drillFor, goesIn, handBack, keepRecipe, keepWeek, LONGEST, MINS, minutes, myWeek, ORDER, recipeIn, setDay, SESSION, STEER, THEMES, toll, UNITS, unitOf, walk, type Day, type Load, type Recipe, type Steer, type Thinking, type Unit, type Walk } from '../world/plan.ts';
import { Words } from './words.tsx';
import { onSpotKicks, onWeek } from '../talk/words.ts';
import { keySkills, type Player } from '../world/player.ts';
import { dateOf } from '../world/season.ts';
import { ENOUGH, FAIR_SEASON, FAIR_WEEK, formAt, gamesOf, JOBS, measure, PLAYED, TIMED, type Form, type Job, type Measure, type Played } from '../world/marks.ts';
import { Trend } from './hismarks.tsx';
import type { Work } from '../world/ground.ts';
import { FAIR, likely, onPens, spotKicks, type Spot } from '../world/pens.ts';
import { coachOf } from '../world/staff.ts';
import { DRILL_NAMES } from '../world/week.ts';
import type { Drill, World } from '../world/types.ts';
import type { SkillKey } from '../engine/types.ts';
import { fresh, TIRED } from '../world/fresh.ts';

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

function Week({ w, plan }: { w: World; plan: Thinking }): JSX.Element {
  const g = w.ground!, s = coachOf(w), [open, setOpen] = useState(() => Math.max(0, plan.week.findIndex((d) => d.drill !== 'rest'))), f = nextFixture(w), opp = f && clubOf(w, f.home === w.me ? f.away : f.home), from = w.calendar[g.md]!.day, own = g.mine ?? w.standing?.[g.days - 1] ?? [];
  const date = (i: number): string => DAY.format(dateOf(w.season, from + 1 + i)), changed = own.some(Boolean), steer = w.steer ?? STEER;
  const men = squadOf(w, me()).map((p) => ({ p, x: walk(p, plan.week, plan.sit) }));
  const set = (x: Partial<Steer>): void => act((v) => { v.steer = { ...(v.steer ?? STEER), ...x }; });
  return (
    <>
      <section class="panel lit">
        <div class="row top" style="gap:14px"><StaffFace s={s} size={64} /><div class="grow"><h2>{plural(g.days, 'day')} until {opp ? `${opp.name} ${f!.home === w.me ? 'at home' : 'away'}` : 'the next round'}</h2><p class="small mist">{s.first} {s.last}, your coach</p></div></div>
        <div class="says"><Words s={s} x={onWeek(w, plan, opp?.name ?? null)} plain={coachSays(w, plan).map((x, i) => <p key={i}>{i ? x : <b>{x}</b>}</p>)} /></div>
        <div class="row wrap" style="margin-top:14px"><button class="btn main" onClick={() => void trained().then(() => say('Training is done for this week.'))}>Hold this training</button>{changed && <button class="btn" onClick={() => { act(handBack); }}>Leave it to {s.first}</button>}<Info about="this week" text={`${s.first} has planned the week, and you can leave it to him. If you go straight to the match, this is what they will do.`} /></div>
      </section>
      <section class="panel"><header><h2>The week<Info about="changing a day" text={`Choose a day to see its drills and change them. ${s.first} plans the other days around yours.`} /></h2></header>
        <ol class="days">{plan.week.map((d, i) => { const here = men.filter((m) => m.x.in[i]).length, split = Object.keys(d.split ?? {}).length, off = d.drill === 'rest' && !split; return <li key={i}><button class="day" aria-pressed={open === i} data-off={off ? '' : undefined} onClick={() => setOpen(i)}><span class="small mist">{date(i)}</span><b>{DRILL_NAMES[d.drill][0]}</b><span class="small">{off ? '' : `${LOADS.find((l) => l[0] === d.load)![1]}, ${here} training`}</span>{split > 0 && <span class="small mist">Split into groups</span>}{own[i] && <span class="tag" style="justify-self:start">Your choice</span>}</button></li>; })}
          <li><div class="day match"><span class="small mist">{date(g.days - 1)}</span><b>{opp ? `${opp.name} ${f!.home === w.me ? '(H)' : '(A)'}` : 'No match'}</b><span class="small">{opp ? 'Match day' : ''}</span></div></li></ol>
        {plan.week[open] && <Edit key={`${g.season}.${g.md}.${open}`} i={open} d={plan.week[open]!} title={date(open)} mine={!!own[open]} coach={s.first} men={men} />}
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

const same = (a: Recipe, b: Recipe): boolean => ORDER.every((k) => (a[k] ?? 0) === (b[k] ?? 0));
/** What it takes out of them, in words. */
const takes = (v: number): string => (v < 0.005 ? 'Takes almost nothing out of them' : `Takes about ${pct(v)} of their energy`);

/** One day: the session, the drills it is made of, and every way to change them. */
function Edit({ i, d, title, mine, coach, men }: { i: number; d: Day; title: string; mine: boolean; coach: string; men: Array<{ p: Player; x: Walk }> }): JSX.Element {
  const w = W(), [picking, setPicking] = useState(false), [parts, setParts] = useState(!!d.split), [part, setPart] = useState<Unit | 'all'>('all');
  const u = parts && part !== 'all' ? part : undefined, name = u ? d.split?.[u] : d.drill, recipe = u && !name ? {} : recipeIn(d, u), usual = name ? w.recipes?.[name] ?? SESSION[name] : {}, known = !!name && !!w.recipes?.[name], long = minutes(recipe);
  const on = men.filter((m) => m.p.injury <= 0 && (u ? unitOf(m.p) === u : unitOf(m.p) !== 'gk')), cost = (r: Recipe): number => on.reduce((s, m) => s + toll(m.p, { drill: 'balanced', load: d.load, drills: r }), 0) / Math.max(1, on.length);
  const put = (f: (x: Day) => void): void => act((v) => { const x = structuredClone(d); f(x); setDay(v, i, x); });
  const choose = (k: Drill | null): void => { put((x) => {
    if (!u) { x.drill = k!; delete x.drills; if (d.drill === 'rest' && k !== 'rest') x.load = 'normal'; return; }
    const split = { ...x.split }, own = { ...x.parts };
    delete own[u]; if (k) split[u] = k; else delete split[u];
    if (Object.keys(split).length) x.split = split; else delete x.split;
    if (Object.keys(own).length) x.parts = own; else delete x.parts;
  }); setPicking(false); };
  const drills = (r: Recipe): void => put((x) => { if (u) x.parts = { ...x.parts, [u]: r }; else x.drills = r; });
  const change = (k: Work, n: number): void => { const r = { ...recipe }; if (n > 0) r[k] = n; else delete r[k]; drills(r); };
  // as many as it takes to make a difference: on a light day two more in the plan can be one more each
  const step = (k: Work, by: 1 | -1): number => { const n = recipe[k] ?? 0; let m = n + by; while (m > 0 && goesIn({ [k]: m }, d.load, k) === goesIn({ [k]: n }, d.load, k)) m += by; return m; };
  const has = ORDER.filter((k) => recipe[k]), fits = (k: Work): boolean => long + (step(k, 1) - (recipe[k] ?? 0)) * MINS[k] <= LONGEST, more = ORDER.filter((k) => !recipe[k] && fits(k));
  const away = men.filter((m) => !m.x.in[i] && drillFor(d, m.p) !== 'rest').map((m) => m.p), edited = !!name && !same(recipe, usual);
  return (
    <div class="edit">
      <div class="row between wrap"><div><div class="small mist">{title}</div><h3 class="big">{name ? DRILL_NAMES[name][0] : 'With the rest'}{edited && <span class="tag" style="margin-left:8px">Changed</span>}</h3></div>
        <div class="row wrap"><button class="btn" aria-expanded={picking} onClick={() => setPicking(!picking)}>Change session</button>{mine && <button class="btn quiet" onClick={() => { act((v) => setDay(v, i, null)); setPicking(false); }}>Let {coach} choose</button>}</div></div>
      {parts && <div><Seg label="Who it is for" of={[['all', 'Everyone'], ...UNITS.map((x): [Unit, string] => [x, `${UNIT[x]}${d.split?.[x] ? ' *' : ''}`])]} value={part} onPick={(k) => { setPart(k); setPicking(false); }} /></div>}
      {picking && <div class="picks" role="group" aria-label="Session">{u && <button class="btn" aria-pressed={!name} onClick={() => choose(null)}><b>With the rest</b><span class="small mist">The same session as everyone else.</span></button>}{DRILLS.map((k) => <button key={k} class="btn" aria-pressed={name === k} onClick={() => choose(k)}><b>{DRILL_NAMES[k][0]}</b><span class="small mist">{DRILL_NAMES[k][1]}</span>{k !== 'rest' && <span class="tiny haze">{takes(cost(w.recipes?.[k] ?? SESSION[k]))}</span>}</button>)}</div>}
      {!picking && (!name || name === 'rest' ? <p class="small mist">{name ? 'No training. Their legs come back.' : `They do what everyone else does: ${DRILL_NAMES[d.drill][0].toLowerCase()}.`}</p> : <>
        <ul class="drills">{has.map((k) => { const n = recipe[k]!, [at, of] = amount(recipe, d.load, k); return <li key={k}>
          <div class="what"><b>{DRILL[k].name}</b><div class="small mist">{DRILL[k].what}</div></div>
          <div class="step"><button class="btn small" aria-label={`Less: ${DRILL[k].name}`} disabled={has.length < 2 && step(k, -1) < 1} onClick={() => change(k, step(k, -1))}>-</button><span class="num"><b>{at}</b> <span class="small mist">{of}</span></span><button class="btn small" aria-label={`More: ${DRILL[k].name}`} disabled={!fits(k)} onClick={() => change(k, step(k, 1))}>+</button></div>
          <span class="small mist num nowrap cost">{k === 'small' || k === 'game' ? '' : `${Math.round(n * MINS[k])} min`}</span>
          <button class="btn quiet small" aria-label={`Take out ${DRILL[k].name}`} disabled={has.length < 2} onClick={() => change(k, 0)}>Take out</button></li>; })}</ul>
        <div class="row between wrap" style="gap:12px 24px">
          <label class="row" style="gap:8px"><span class="small mist nowrap">Add a drill</span><select class="slim" value="" disabled={!more.length} onChange={(e) => { const k = e.currentTarget.value as Work; if (k) change(k, 1); e.currentTarget.value = ''; }}><option value="">{more.length ? 'Choose one' : 'No time for another'}</option>{more.map((k) => <option key={k} value={k}>{DRILL[k].name}</option>)}</select></label>
          <div class="full"><div class="row between small"><span class="num">{Math.round(long)} of {LONGEST} minutes</span><span class="mist">{takes(cost(recipe))}</span></div><div class="legbar" role="img" aria-label={`${Math.round(long)} of ${LONGEST} minutes used`}><i style={{ width: pct(Math.min(1, long / LONGEST)), background: 'var(--us)' }} /></div></div>
        </div>
        {(edited || known) && <div class="row wrap">{edited && <button class="btn small" onClick={() => { act((v) => keepRecipe(v, name, recipe)); say(`${DRILL_NAMES[name][0]} will always be done like this.`); }}>Always do it this way</button>}
          <button class="btn quiet small" onClick={() => { act((v) => keepRecipe(v, name, null)); drills({ ...SESSION[name] }); }}>Go back to {coach}'s drills</button></div>}
      </>)}
      {(d.drill !== 'rest' || d.split) && <div class="row wrap" style="gap:10px 14px"><span class="small mist">How hard</span><Seg label="How hard" of={LOADS} value={d.load} onPick={(k) => put((x) => { x.load = k; })} /><Info about="how hard they work" text="Harder means more goes at everything in the same time. They learn more, and it takes more out of them." /><button class="btn quiet small" aria-expanded={parts} onClick={() => { setParts(!parts); setPart('all'); }}>{parts ? 'Hide groups' : 'Give a group something different'}</button></div>}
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
  const s = w.session, week = s?.week, tired = squadOf(w, me()).filter((p) => p.injury <= 0 && p.energy < TIRED), from = s ? w.calendar[s.md]?.day : undefined;
  return (
    <>
      <section class="panel lit"><header><div><h2>{w.md ? 'Training is done for this week' : 'Training starts after the first match'}</h2><p class="small mist">{!w.md ? 'The coach will plan each week for you, and you can change anything you like.' : tired.length ? `Still tired: ${list(tired.slice(0, 6).map((p) => p.last))}${tired.length > 6 ? ` and ${tired.length - 6} more` : ''}.` : 'Everybody has the legs for the match.'}</p></div></header>
        {w.md > 0 && <div class="row wrap"><button class="btn" onClick={() => go('team', 'side')}>Pick the team</button><button class="btn" onClick={() => go('training', 'ground')}>Watch training</button></div>}
      </section>
      {week && from !== undefined && <section class="panel"><header><h2>What they did</h2></header><ol class="days">{week.map((d, i) => <li key={i}><div class="day" data-off={d.drill === 'rest' ? '' : undefined}><span class="small mist">{DAY.format(dateOf(s!.season, from + 1 + i))}</span><b>{DRILL_NAMES[d.drill][0]}</b><span class="small mist">{ORDER.filter((k) => recipeIn(d)[k]).map((k, n) => (n ? DRILL[k].name.toLowerCase() : DRILL[k].name)).join(', ')}</span></div></li>)}</ol></section>}
    </>
  );
}

const CHOICE = ['First choice', 'Second choice', 'Third choice'];
type Kind = 'speed' | 'legs' | 'power' | 'duels' | 'shots' | 'passes' | 'keepers' | 'pens' | 'games';
const KINDS: Array<[Kind, string]> = [['speed', 'Speed'], ['legs', 'Endurance'], ['power', 'Strength'], ['duels', 'One on one'], ['shots', 'Shooting'], ['passes', 'Passing'], ['keepers', 'Keepers'], ['pens', 'Penalties'], ['games', 'Practice games']];
/** What is under each heading: figures from the watch and the tape by name, or jobs in the drills. */
const TAPED: Partial<Record<Kind, string[]>> = { speed: ['30 metres', '10 metres', 'Top sprint speed'], legs: ['Long run, kept going', 'Long run, distance'], power: ['Squat', 'Box jump', 'Long throw'], shots: ['Hardest shot'] };
const DONE: Partial<Record<Kind, Job[]>> = { duels: ['duel0', 'duel1'], shots: ['finish0', 'range0'], passes: ['pass', 'cross0', 'cross1'], keepers: ['finish1', 'range1', 'pen1'] };
const NOTE: Record<string, string> = {
  '10 metres': 'From a standing start. Mostly how quickly he gets going.', '30 metres': 'From a standing start. Mostly how fast he is at full tilt.', 'Top sprint speed': 'Over the last twenty of his thirty metres.',
  'Long run, kept going': 'Everyone sets off at his own pace and keeps it up until he is out of breath. This is the best guide to stamina.', 'Long run, distance': 'How far he got on the long run. It also depends on how fast he is.',
  Squat: 'The most he has squatted in a session.', 'Box jump': 'How high he can jump. Being tall helps in the air too, and that is not counted here.', 'Long throw': 'How far he can throw the ball in. It goes by strength.', 'Hardest shot': 'From 18 to 30 metres, in training. Mostly how well he strikes a long shot, and partly how strong he is.',
};
/** The figures that have come out of training, for the whole squad. The same ones are on each player's own page. */
function Results({ w, plan }: { w: World; plan: Thinking | null }): JSX.Element {
  const [k, setK] = useState<Kind>('speed'), [of, setOf] = useState(''), names = [...(DONE[k] ?? []), ...(TAPED[k] ?? [])], now = names.includes(of as Job) ? of : names[0] ?? '';
  return (
    <>
      <div class="scroll" style="margin-bottom:14px"><Seg label="What to look at" of={KINDS} value={k} onPick={setK} /></div>
      {names.length > 1 && <div class="scroll" style="margin-bottom:14px"><Seg label="Which figure" of={names.map((x): [string, string] => [x, JOBS.find(([j]) => j === x)?.[1] ?? x])} value={now} onPick={setOf} /></div>}
      {k === 'pens' ? <Pens w={w} plan={plan} /> : k === 'games' ? <Games w={w} plan={plan} /> : TAPED[k]?.includes(now) ? <Measured key={now} w={w} plan={plan} name={now} /> : <Rated key={now} w={w} plan={plan} k={now as Job} />}
    </>
  );
}
/** Is this drill already in the week? If not, a way to put it there. */
function Planned({ w, plan, work }: { w: World; plan: Thinking | null; work: Work }): JSX.Element {
  const day = plan ? plan.week.findIndex((d) => recipeIn(d)[work] || UNITS.some((u) => recipeIn(d, u)[work])) : -1, from = w.ground ? w.calendar[w.ground.md]?.day : undefined;
  return <div class="row wrap" style="margin-top:12px">{day >= 0 && from !== undefined ? <span class="small mist">They do this on {DAY.format(dateOf(w.season, from + 1 + day))}.</span> : plan ? <><span class="small mist">It is not in the plan for this week.</span><button class="btn small" onClick={() => go('training', 'week')}>Change the plan</button></> : <span class="small mist">You can plan a session after the next match.</span>}</div>;
}
const Name = ({ p }: { p: Player }): JSX.Element => <td><Num p={p} /> <PlayerLink p={p} /> <span class="tiny haze">{p.pos[0]}</span></td>;

/** One figure from the watch, the tape or the bar. */
function Measured({ w, plan, name }: { w: World; plan: Thinking | null; name: string }): JSX.Element {
  const { g, show } = TIMED.find((t) => t.name === name)!, all = squadOf(w, me()).flatMap((p) => { const m = measure(p, g); return m ? [{ p, m }] : []; });
  const cols: Sorter<{ p: Player; m: Measure }>[] = [{ key: 'name', label: 'Player', get: (r) => r.p.last }, { key: 'usual', label: 'Average', r: true, get: (r) => r.m.usual }, { key: 'best', label: 'Season\'s best', r: true, get: (r) => r.m.best }, { key: 'last', label: 'Last effort', r: true, hide: true, get: (r) => r.m.last }, { key: 'n', label: 'Times', r: true, hide: true, get: (r) => r.m.n }], { rows, head } = useSort(all, cols, 'usual', g.up);
  return (
    <section class="panel short"><header><div><h2>{name}{all.length > 0 && <Info about={name.toLowerCase()} text={`${NOTE[name] ?? ''}\nThe average is of his last six. Nobody is at his best every day, so one from fewer than ${ENOUGH} is faded.`} />}</h2>{!all.length && <p class="small mist">Nobody has been measured yet.</p>}</div></header>
      {all.length > 0 && <table class="measures"><thead><tr>{cols.map(head)}<th class="hide-s" style="width:150px">This season</th></tr></thead><tbody>{rows.map(({ p, m }) => <tr key={p.id}><Name p={p} /><td class="r num nowrap"><b class={m.n < ENOUGH ? 'haze' : undefined}>{show(m.usual)}</b></td><td class="r num nowrap">{show(m.best)}</td><td class="r num nowrap hide-s">{show(m.last)}</td><td class="r num hide-s">{m.n}</td><td class="hide-s">{m.all.length > 1 && <Trend m={m} g={g} show={show} />}</td></tr>)}</tbody></table>}
      <Planned w={w} plan={plan} work={g.k} />
    </section>
  );
}
/** How often it comes off at one job in the drills. */
function Rated({ w, plan, k }: { w: World; plan: Thinking | null; k: Job }): JSX.Element {
  const [, name, about] = JOBS.find(([j]) => j === k)!, all = squadOf(w, me()).flatMap((p) => { const f = formAt(p, k); return f && f.season === w.season ? [{ p, f }] : []; }), rate = (r: number[]): number => r[2]! / r[1]!;
  const cols: Sorter<{ p: Player; f: Form }>[] = [{ key: 'name', label: 'Player', get: (r) => r.p.last }, { key: 'rate', label: 'Season', r: true, get: (r) => (r.f.n < FAIR_SEASON ? -1 : 0) + r.f.ok / r.f.n }, { key: 'best', label: 'Best week', r: true, hide: true, get: (r) => (r.f.best ? rate(r.f.best) : -1) }, { key: 'last', label: 'Last effort', r: true, get: (r) => rate(r.f.last) }], { rows, head } = useSort(all, cols, 'rate');
  return (
    <section class="panel short"><header><div><h2>{name}{all.length > 0 && <Info about={name.toLowerCase()} text={`${about ? `${about}.\n` : ''}A few goes are mostly luck, so a rate from fewer than ${FAIR_SEASON} is faded and comes last, and a best week needs at least ${FAIR_WEEK}. It also depends on who he was up against.`} />}</h2>{!all.length && <p class="small mist">Nobody has done this yet this season.</p>}</div></header>
      {all.length > 0 && <table class="measures"><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map(({ p, f }) => <tr key={p.id}><Name p={p} /><td class="r num nowrap"><b class={f.n < FAIR_SEASON ? 'haze' : undefined}>{pct(f.ok / f.n)}</b> <span class="tiny haze">{f.ok} of {f.n}</span></td><td class="r num nowrap hide-s">{f.best ? `${f.best[2]} of ${f.best[1]}` : <span class="haze">-</span>}</td><td class="r num nowrap">{f.last[2]} of {f.last[1]}</td></tr>)}</tbody></table>}
      <Planned w={w} plan={plan} work={k.replace(/\d/, '') as Work} />
    </section>
  );
}
/** Practice matches and small-sided games, added up over the season. */
function Games({ w, plan }: { w: World; plan: Thinking | null }): JSX.Element {
  const all = squadOf(w, me()).flatMap((p) => { const g = gamesOf(p, w.season); return g && g.mins ? [{ p, g }] : []; }), of = (key: (typeof PLAYED)[number], label: string, hide = false): Sorter<{ p: Player; g: Played }> => ({ key, label, r: true, hide, get: (r) => r.g[key] });
  const cols: Sorter<{ p: Player; g: Played }>[] = [{ key: 'name', label: 'Player', get: (r) => r.p.last }, of('mins', 'Minutes of play'), of('goals', 'Goals'), of('shots', 'Shots', true), { key: 'passes', label: 'Passes found', r: true, get: (r) => r.g.passesOk / Math.max(1, r.g.passes) }, of('tackles', 'Tackles won', true), of('beaten', 'Men beaten', true)], { rows, head } = useSort(all, cols, 'goals');
  return (
    <section class="panel short"><header><div><h2>Practice games{all.length > 0 && <Info about="practice games" text={'Practice matches and small-sided games this season, added together. A small pitch gives everyone more of the ball and more shots.\nThe coach stops them a lot to talk, so there are fewer minutes of play than the time set aside.'} />}</h2>{!all.length && <p class="small mist">There have been none yet this season.</p>}</div></header>
      {all.length > 0 && <table class="measures"><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map(({ p, g }) => <tr key={p.id}><Name p={p} /><td class="r num">{g.mins}</td><td class="r num">{g.goals}</td><td class="r num hide-s">{g.shots}</td><td class="r num nowrap">{g.passes ? pct(g.passesOk / g.passes) : '-'} <span class="tiny haze">of {g.passes}</span></td><td class="r num hide-s">{g.tackles}</td><td class="r num hide-s">{g.beaten}</td></tr>)}</tbody></table>}
      <Planned w={w} plan={plan} work={plan?.week.some((d) => recipeIn(d).game) ? 'game' : 'small'} />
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
        <div class="says"><Words s={s} x={onSpotKicks(w)} plain={onPens(w).map((x, i) => <p key={i}>{i ? x : <b>{x}</b>}</p>)} /></div>
        <div class="units" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))">{CHOICE.map((label, i) => <label key={label} class="field"><span>{label}</span><select value={set[i] ?? ''} disabled={i > 0 && !set[i - 1]} onChange={(e) => pick(i, e.currentTarget.value)}><option value="">{i ? 'Nobody' : 'Let them sort it out'}</option>{rows.map((r) => <option key={r.p.id} value={r.p.id}>{said(r)}</option>)}</select></label>)}</div>
      </section>
      <section class="panel short"><header><div><h2>Penalties in training{took.length > 0 && <Info about="these scores" text="Everything they have taken for you so far. With few kicks a lot of it is luck, so look at the likely range: the true figure is inside it about eight times in ten." />}</h2>{!took.length && <p class="small mist">Nobody has taken any yet. Choose a penalty session for one of the days this week, and the scores are kept here.</p>}</div></header>
        {took.length > 0 && <table><thead><tr><th>Player</th><th class="r">Scored</th><th class="r">Rate</th><th class="r">Likely range</th></tr></thead><tbody>{took.map((r) => { const [lo, hi] = likely(r); return <tr key={r.p.id}><td><Num p={r.p} /> <PlayerLink p={r.p} /> <span class="tiny haze">{r.p.pos[0]}</span>{set.includes(r.p.id) && <span class="tag" style="margin-left:6px">{CHOICE[set.indexOf(r.p.id)]}</span>}</td><td class="r num nowrap">{r.ok} of {r.n}</td><td class="r num"><b class={r.n < FAIR ? 'haze' : undefined}>{pct(r.ok / r.n)}</b></td><td class="r num nowrap">{pct(lo)} to {pct(hi)}</td></tr>; })}</tbody></table>}
        <Planned w={w} plan={plan} work="pen" />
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
