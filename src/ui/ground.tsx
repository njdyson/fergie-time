/** The training ground: what the squad did this week, who learned from whom, and the drills themselves for anyone who wants to watch. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, groundAt, me, say, W } from './store.ts';
import type { Pos } from '../engine/types.ts';
import { aJob, jobName, toLearn } from '../world/places.ts';
import { DAY, Dialog, PlayerLink, plural, Seg } from './kit.tsx';
import { Info } from './hint.tsx';
import { squadOf } from '../world/brains.ts';
import { turnAgain, type Copied, type Session } from '../world/growing.ts';
import { GYM, SMALL, STAND_IN, type Work } from '../world/ground.ts';
import { clock, JOBS, PLAYED } from '../world/marks.ts';
import { DRILL, ORDER, recipeIn, type Day, type Recipe, type Unit } from '../world/plan.ts';
import type { Player } from '../world/player.ts';
import { dateOf } from '../world/season.ts';
import { DRILL_NAMES } from '../world/week.ts';
import type { World } from '../world/types.ts';
import { pool } from '../match/pool.ts';
import { PitchView, type Kit } from '../match/pitchview.ts';
import { Tape } from '../match/tape.ts';
import { META, POS } from '../match/live.ts';
import { NONSTOP, type Reel } from '../match/reel.ts';

/** What a day's session is called: mine has a name of its own. */
export function callIt(w: World, d: Day, u?: Unit): string { const id = d.as?.[u ?? 'all'], k = u ? d.split?.[u] ?? d.drill : d.drill; return w.sessions?.find((s) => s.id === id)?.name ?? DRILL_NAMES[k][0]; }
/** The drills in it, by name. */
export const inside = (r: Recipe): string => ORDER.filter((k) => r[k]).map((k, i) => (i ? DRILL[k].name.toLowerCase() : DRILL[k].name)).join(', ');

const COPIED: Partial<Record<Work, [string, string?]>> = { duel: ['going past people', 'defending one on one'], finish: ['finishing', 'stopping shots'], pass: ['passing'], cross: ['crossing', 'meeting crosses'], range: ['shooting from distance', 'stopping long shots'], pen: ['penalties', 'saving penalties'] };
const at = (c: Copied): string => COPIED[c.work]?.[c.other ? 1 : 0] ?? COPIED[c.work]?.[0] ?? DRILL[c.work].name.toLowerCase();
const nameOf = (s: Session, id: string): string => (id.startsWith(STAND_IN) ? 'a youth player' : s.men[id]!.name);
const real = (ids: string[]): string[] => ids.filter((id) => !id.startsWith(STAND_IN));
const byMark = (s: Session, i: number, k = 0): Session['tally'][number] => s.tally[i]!.filter((q) => q.marks).sort((p, q) => q.marks![k]! - p.marks![k]!);
const MARK: Partial<Record<Work, string>> = { gym: 'kg', jump: 'cm', throw: 'm' };

/** One turn on his own page. */
function what(s: Session, i: number): { title: string; how: string } {
  const t = s.turns[i]!, [a, b] = t.men.map((id) => nameOf(s, id)), tally = s.tally[i]!, of = (k: number): { n: number; ok: number } | undefined => tally.find((x) => x.id === t.men[k]);
  const x = of(0), y = of(1);
  switch (t.work) {
    case 'duel': return { title: `${a} against ${b}`, how: x ? `Got past ${x.ok} of ${x.n}` : y ? `Stopped ${y.ok} of ${y.n}` : '' };
    case 'range': return { title: `${a} against ${b}`, how: x ? `On target ${x.ok} of ${x.n}` : y ? `Kept out ${y.ok} of ${y.n}` : '' };
    case 'finish': case 'pen': return { title: `${a} against ${b}`, how: x ? `Scored ${x.ok} of ${x.n}` : y ? `Kept out ${y.ok} of ${y.n}` : '' };
    case 'pass': return { title: `${a} and ${b}`, how: [x?.n && `${a} ${x.ok} of ${x.n}`, y?.n && `${b} ${y.ok} of ${y.n}`].filter(Boolean).join(', ') };
    case 'cross': return { title: `${a} to ${b}`, how: x ? `On the spot ${x.ok} of ${x.n}` : '' };
    case 'race': return { title: t.men.map((id) => nameOf(s, id)).join(', '), how: tally.map((r) => `${s.men[r.id]!.name} ${r.marks ? `${r.marks[1]!.toFixed(2)} s` : `won ${r.ok}`}`).join(', ') };
    case 'run': return { title: `Laps of the pitch, ${tally.length} together`, how: `Quickest: ${byMark(s, i).reverse().slice(0, 3).map((q) => `${s.men[q.id]!.name} ${clock(q.marks![0]!)}`).join(', ')}` };
    case 'gym': case 'jump': case 'throw': return { title: tally.length > 1 ? `${DRILL[t.work].name}, ${tally.length} together` : DRILL[t.work].name, how: byMark(s, i).slice(0, 3).map((q) => `${s.men[q.id]!.name} ${q.marks![0]} ${MARK[t.work]}`).join(', ') };
    case 'game': return { title: 'Shirts against bibs', how: plural(t.times, 'minute') };
    case 'small': return { title: `Seven a side, with ${real(t.men).slice(-2).map((id) => nameOf(s, id)).join(' and ')}`, how: plural(t.times, 'minute') };
    case 'setPiece': return { title: 'Shirts against bibs', how: `${t.times} set pieces, taking turns to attack` };
  }
}

function Row({ s, i, watch }: { s: Session; i: number; watch: (i: number) => void }): JSX.Element {
  const x = what(s, i), t = s.turns[i]!, from = W().calendar[s.md]?.day, on = t.day === undefined || from === undefined ? '' : DAY.format(dateOf(s.season, from + 1 + t.day));
  return <li class="row between"><div style="min-width:0"><b style="font-weight:620">{DRILL[t.work].name}</b><div class="small">{x.title}</div><div class="small mist">{[on, x.how].filter(Boolean).join(': ')}</div></div>{!GYM.includes(t.work) && <button class="btn small" onClick={() => watch(i)} aria-label={`Watch ${x.title}`}>Watch</button>}</li>;
}

/** The whole squad's week: choose a day, then a drill, and watch everyone do it. */
export function Ground({ title }: { title: string }): JSX.Element {
  const w = W(), s = w.session, busy = groundAt.value, [day, setDay] = useState(-1), [work, setWork] = useState<Work | null>(null), [part, setPart] = useState(0);
  const from = s ? w.calendar[s.md]?.day : undefined, days = s ? [...new Set(s.turns.map((t) => t.day ?? 0))].sort((a, b) => a - b) : [], on = days.includes(day) ? day : undefined;
  const did = s && on !== undefined ? ORDER.filter((k) => s.turns.some((t) => (t.day ?? 0) === on && t.work === k)) : [], now = work && did.includes(work) ? work : did[0], all = s ? s.turns.map((_, i) => i).filter((i) => (s.turns[i]!.day ?? 0) === on && s.turns[i]!.work === now) : [];
  const games = !!now && NONSTOP.includes(now) && all.length > 1, is = games ? [all[part] ?? all[0]!] : all, next = now ? did[did.indexOf(now) + 1] : undefined;
  const copied = (s?.copied ?? []).filter((c) => w.players[c.id] && w.players[c.from]), pick = (k: Work): void => { setWork(k); setPart(0); };
  if (busy || !s || !days.length) return <section class="panel"><header><div><h2>{title}</h2><p class="small mist">{busy ? <span class="dots">They are training now</span> : 'They have not trained.'}</p></div></header></section>;
  return (
    <>
      <section class="panel"><header><h2>{title}<Info about="the training ground" text="Choose a day to watch its drills. Players learn from what they do here, and from each other." /></h2></header>
        <div class="col" style="gap:14px">
          <ol class="days slim">{(s.week ?? days.map(() => null)).map((x, d) => { const can = days.includes(d), when = from !== undefined && <span class="small mist">{DAY.format(dateOf(s.season, from + 1 + d))}</span>, name = <b>{x ? callIt(w, x) : 'Training'}</b>; return <li key={d}>{can ? <button class="day" aria-pressed={d === on} onClick={() => { setDay(d === on ? -1 : d); setWork(null); setPart(0); }}>{when}{name}{x && <span class="small mist hide-s">{inside(recipeIn(x))}</span>}<span class="small" style="color:var(--lamp)">{d === on ? 'Watching' : 'Watch'}</span></button> : <div class="day" data-off="">{when}{name}</div>}</li>; })}</ol>
          {now && <div class="scroll"><Seg label="Drill" of={did.map((k): [Work, string] => [k, DRILL[k].name])} value={now} onPick={pick} /></div>}
          {games && <div class="scroll"><Seg label="Which one" of={all.map((_, i): [string, string] => [String(i), `${now === 'run' ? 'Group' : 'Game'} ${i + 1}`])} value={String(all[part] === undefined ? 0 : part)} onPick={(k) => setPart(Number(k))} /></div>}
          {now && <Viewer key={`${s.season}.${s.md}.${is.join()}`} s={s} is={is} more={next && <button class="btn" onClick={() => pick(next)}>Next: {DRILL[next].name.toLowerCase()}</button>} />}
        </div>
      </section>
      {copied.length > 0 && <section class="panel"><header><h2>Picked up from a team-mate<Info about="learning from a team-mate" text="A player who knows a better team-mate well learns from watching him do the same drill." /></h2></header><ul class="list" style="--pad:5px">{copied.slice(0, 8).map((c) => <li key={`${c.id}${at(c)}`} class="small"><PlayerLink p={w.players[c.id]!} /> learned from <PlayerLink p={w.players[c.from]!} /> at {at(c)}</li>)}</ul></section>}
    </>
  );
}

/** One man's week, for his own page. */
export function HisWeek({ p }: { p: Player }): JSX.Element | null {
  const w = W(), s = w.session, [see, setSee] = useState<number | null>(null);
  if (!s) return null;
  const mine = s.turns.map((_, i) => i).filter((i) => s.turns[i]!.men.includes(p.id)), from = s.copied.filter((c) => c.id === p.id && w.players[c.from]);
  if (!mine.length) return null;
  return (
    <section class="panel"><header><h2>His last week in training</h2></header>
      <ul class="list">{mine.map((i) => <Row key={i} s={s} i={i} watch={setSee} />)}</ul>
      {from.length > 0 && <p class="small" style="margin-top:8px">He learned from watching {from.map((c, i) => <span key={at(c)}>{i ? ', and ' : ''}<PlayerLink p={w.players[c.from]!} /> at {at(c)}</span>)}.</p>}
      {see !== null && <Dialog wide title={`${DRILL[s.turns[see]!.work].name}: ${what(s, see).title}`} onClose={() => setSee(null)}><Viewer s={s} is={[see]} /></Dialog>}
    </section>
  );
}

/** Who he is put with: against each other in one on ones, side by side in everything else. */
export function Partner({ p, slim }: { p: Player; slim?: boolean }): JSX.Element {
  const w = W(), sq = squadOf(w, me()).filter((q) => q.id !== p.id).sort((a, b) => a.last.localeCompare(b.last));
  return <select class={slim ? 'slim' : ''} style={slim ? 'min-width:140px' : ''} aria-label={`Training partner for ${p.last}`} value={sq.some((q) => q.id === p.partner) ? p.partner! : ''} onChange={(e) => { const v = e.currentTarget.value; act(() => { p.partner = v || null; }); }}><option value="">Anyone</option>{sq.map((q) => <option key={q.id} value={q.id}>{q.num}. {q.last}, {q.pos[0]}</option>)}</select>;
}

/** The position he is asked to learn. */
export function Learns({ p }: { p: Player }): JSX.Element {
  W();
  return <select class="slim" style="min-width:150px" aria-label={`Position for ${p.last} to learn`} disabled={p.pos[0] === 'GK'} value={p.learning ?? ''} onChange={(e) => { const v = e.currentTarget.value as Pos | ''; act(() => { p.learning = v || null; }); if (v) say(`${p.last} will train as ${aJob(v)}.`); }}><option value="">His own position</option>{toLearn(p).map((x) => <option key={x} value={x}>{jobName(x)}</option>)}</select>;
}

/** How much closer to stand than for a match. */
const CLOSE: Partial<Record<Work, number>> = { duel: 1.7, finish: 1.7, pass: 1.6, cross: 1.5, race: 1.15, range: 1.5, pen: 1.9, small: 1.45, setPiece: 1.35 };
/** Far enough back to see every lap. */
const WHOLE = (wide: number): { near: number; at: [number, number] } => ({ near: wide < 700 ? 0.57 : 0.77, at: [52.5, 34] });
const SHIRTS: [Kit, Kit] = [{ body: '#f4f7ff', trim: '#0b1026', ink: '#0b1026' }, { body: '#ff9f1c', trim: '#0b1026', ink: '#0b1026' }];

interface Stand { title: string; rows: Array<{ id: string; n: number; ok: number }> }
/** How everybody stands after the last go that is over. */
function table(s: Session, is: number[], reel: Reel, t: number): Stand[] {
  const work = s.turns[is[0]!]!.work, last = new Map<number, Array<[number, number]>>();
  for (const q of reel.said) if (q.t <= t && q.score) last.set(q.turn, q.score);
  const jobs = work === 'pass' ? [JOBS.find(([k]) => k === 'pass')![1]] : work === 'race' ? ['Races won'] : [0, 1].map((k) => JOBS.find(([j]) => j === `${work}${k}`)?.[1]).filter((x): x is string => !!x);
  return jobs.map((title, job) => {
    const sum = new Map<string, { id: string; n: number; ok: number }>();
    is.forEach((i, k) => s.turns[i]!.men.forEach((id, j) => { if ((jobs.length > 1 && j !== job) || id.startsWith(STAND_IN)) return; const x = sum.get(id) ?? { id, n: 0, ok: 0 }, [n, ok] = last.get(k)?.[j] ?? [0, 0]; x.n += n; x.ok += ok; sum.set(id, x); }));
    return { title, rows: [...sum.values()].sort((a, b) => b.ok / Math.max(1, b.n) - a.ok / Math.max(1, a.n) || b.n - a.n) };
  }).filter((x) => x.rows.length);
}
const Who = ({ s, id }: { s: Session; id: string }): JSX.Element => { const p = W().players[id]; return p ? <PlayerLink p={p} /> : <>{s.men[id]!.name}</>; };

/** What they ended up with, for a drill that is timed, measured or played. */
function Final({ s, is }: { s: Session; is: number[] }): JSX.Element | null {
  const work = s.turns[is[0]!]!.work, rows = is.flatMap((i) => s.tally[i]!);
  if (work === 'small' || work === 'game') {
    const of = (x: (typeof rows)[number], k: (typeof PLAYED)[number]): number => x.play![PLAYED.indexOf(k)]!, did = rows.filter((x) => x.play).sort((a, b) => of(b, 'goals') - of(a, 'goals') || of(b, 'passesOk') - of(a, 'passesOk'));
    return did.length ? <table class="figs"><thead><tr><th>Player</th><th class="r">Goals</th><th class="r">Shots</th><th class="r">Passes found</th><th class="r">Tackles won</th></tr></thead><tbody>{did.map((x) => <tr key={x.id}><td><Who s={s} id={x.id} /></td><td class="r num">{of(x, 'goals')}</td><td class="r num">{of(x, 'shots')}</td><td class="r num nowrap">{of(x, 'passesOk')} of {of(x, 'passes')}</td><td class="r num">{of(x, 'tackles')}</td></tr>)}</tbody></table> : null;
  }
  const by = work === 'race' ? 1 : 0, best = new Map<string, number[]>(), up = work !== 'race' && work !== 'run';
  for (const x of rows) if (x.marks) { const was = best.get(x.id), v = (m: number[]): number => (up ? m[0]! : -m[by]!); if (!was || v(x.marks) > v(was)) best.set(x.id, x.marks); }
  if (!best.size) return null;
  const cols: Array<[string, (m: number[]) => string]> = work === 'race' ? [['10 m', (m) => `${m[0]!.toFixed(2)} s`], ['30 m', (m) => `${m[1]!.toFixed(2)} s`]] : work === 'run' ? [['5 km', (m) => clock(m[0]!)]] : work === 'range' ? [['Hardest shot', (m) => `${m[0]} km/h`]] : [[{ gym: 'Squat', jump: 'Box jump', throw: 'Long throw' }[work as 'gym'] ?? 'Best', (m) => `${m[0]} ${MARK[work] ?? ''}`]];
  return <table class="figs"><thead><tr><th>Player</th>{cols.map(([l]) => <th key={l} class="r">{l}</th>)}</tr></thead><tbody>{[...best].sort(([, a], [, b]) => (up ? b[0]! - a[0]! : a[by]! - b[by]!)).map(([id, m]) => <tr key={id}><td><Who s={s} id={id} /></td>{cols.map(([l, f]) => <td key={l} class="r num nowrap">{f(m)}</td>)}</tr>)}</tbody></table>;
}

/** A drill on the pitch with everyone who did it, and how they are all getting on beside it. */
function Viewer({ s, is, more }: { s: Session; is: number[]; /** where to go next, once it is over */ more?: JSX.Element | undefined }): JSX.Element {
  const cv = useRef<HTMLCanvasElement>(null), [reel, setReel] = useState<Reel | null>(null), [bad, setBad] = useState(''), [run, setRun] = useState(true), [fast, setFast] = useState(false), [, beat] = useState(0), st = useRef({ t: 1, run: true, fast: false });
  st.current.run = run; st.current.fast = fast;
  const turns = useMemo(() => is.map((i) => turnAgain(s, i)), []), work = turns[0]!.work, still = GYM.includes(work), whole = NONSTOP.includes(work), end = reel ? reel.chunk.n : 1, t = st.current.t, over = !!reel && t >= end - 1;
  const gone = reel ? reel.said.filter((q) => q.t <= t) : [], last = gone[gone.length - 1], said = last && (!whole || t - last.t < 60) ? last : undefined, goes = reel?.said.length ?? 0;
  useEffect(() => { if (still) return undefined; let on = true; pool().reel(turns).then((r) => { if (on) setReel(r); }, (e: Error) => { if (on) setBad(e.message); }); return () => { on = false; }; }, []);
  useEffect(() => {
    if (!reel || !cv.current) return undefined;
    const v = new PitchView(cv.current), tape = new Tape(reel.chunk.n + 2), club = me();
    v.colours = club.colours; tape.add(reel.chunk);
    const legs = reel.legs.map((l) => ({ from: l.from, who: new Map(l.who), busy: new Set(l.who.slice(0, turns[l.turn]!.men.length).map(([d]) => d)) }));
    let id = 0, last = performance.now(), told = 0, leg = legs[0]!;
    const who = (d: number): { num: number; name: string } => { const q = leg.who.get(d), m = q === undefined ? undefined : q.startsWith(STAND_IN) ? turns.flatMap((x) => x.men).find((x) => x.id === q) : s.men[q]; return m ? { num: m.num, name: leg.busy.has(d) ? m.name : '' } : { num: 1, name: '' }; };
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (st.current.run) st.current.t = Math.min(tape.n - 1, st.current.t + dt * 10 * (st.current.fast ? 3 : 1));
      const k = Math.floor(st.current.t);
      for (let j = legs.length - 1; j >= 0; j--) if (legs[j]!.from <= k || !j) { leg = legs[j]!; break; }
      let mx = 0, my = 0, n = 0;
      if (work === 'race') for (const d of leg.who.keys()) if (tape.meta[k * META + d] !== 255 && d < 4) { mx += tape.pos[k * POS + 3 + d * 2]! / 100; my += tape.pos[k * POS + 4 + d * 2]! / 100; n++; }
      v.draw(tape, st.current.t, dt, { kits: SHIRTS, names: who, minds: false, legs: null, watch: 1, focus: -1, busy: work === 'small' || work === 'setPiece' || work === 'run', ...(work === 'small' ? { small: SMALL } : {}), ...(CLOSE[work] ? { near: CLOSE[work]! } : {}), ...(work === 'run' ? WHOLE(cv.current?.clientWidth ?? 1000) : {}), ...(n ? { at: [mx / n, my / n] as [number, number] } : {}) });
      if (now - told > 120) { told = now; beat((b) => b + 1); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [reel]);
  if (still) return <div class="col" style="gap:10px"><Final s={s} is={is} />{more && <div>{more}</div>}</div>;
  return (
    <div class="watching">
      <div class="col" style="gap:10px;min-width:0">
        <div class="pitchbox drill"><canvas ref={cv} role="img" aria-label={`${DRILL[work].name} on the training pitch`} /></div>
        <div class="row between wrap" style="min-height:28px"><b aria-live="polite">{bad || (!reel ? <span class="dots">Setting it up</span> : said?.text ?? '')}</b>{reel && (!whole || work === 'setPiece') && <span class="small mist num">{gone.length} of {goes}</span>}</div>
        <div class="row wrap"><button class="btn main" style="min-width:92px" disabled={!reel} onClick={() => { if (over) { st.current.t = 1; setRun(true); } else setRun(!run); }}>{over ? 'Again' : run ? 'Pause' : 'Play'}</button><button class="btn" aria-pressed={fast} onClick={() => setFast(!fast)}>Faster</button>{reel && !over && <button class="btn quiet" onClick={() => { st.current.t = end - 1; beat((b) => b + 1); }}>Skip to the end</button>}{more}</div>
      </div>
      <div class="standings">
        {over && <div class="scroll"><Final s={s} is={is} /></div>}
        {reel && !whole && table(s, is, reel, t).map((x) => <div key={x.title}><h3>{x.title}</h3><ul>{x.rows.map((r) => <li key={r.id} class="row between small"><Who s={s} id={r.id} /><span class={`num nowrap ${r.n ? '' : 'haze'}`}>{r.n ? `${r.ok} of ${r.n}` : '-'}</span></li>)}</ul></div>)}
        {reel && whole && !over && <div><h3>So far</h3>{gone.length ? <ul>{gone.slice(-9).reverse().map((q) => <li key={q.t} class="small">{q.text}</li>)}</ul> : <p class="small mist">{work === 'run' ? 'They have just set off.' : 'No goals yet.'}</p>}</div>}
      </div>
    </div>
  );
}
