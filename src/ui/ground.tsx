/** The training ground: what the squad did this week, who learned from whom, and the drills themselves for anyone who wants to watch. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, groundAt, me, say, W } from './store.ts';
import type { Pos } from '../engine/types.ts';
import { aJob, jobName, toLearn } from '../world/places.ts';
import { DAY, Dialog, PlayerLink, plural, Seg } from './kit.tsx';
import { Info } from './hint.tsx';
import { squadOf } from '../world/brains.ts';
import { turnAgain, type Copied, type Session } from '../world/growing.ts';
import { SMALL, STAND_IN, WORKS, type Work } from '../world/ground.ts';
import type { Player } from '../world/player.ts';
import { dateOf } from '../world/season.ts';
import { pool } from '../match/pool.ts';
import { PitchView, type Kit } from '../match/pitchview.ts';
import { Tape } from '../match/tape.ts';
import { META, POS } from '../match/live.ts';
import type { Reel } from '../match/reel.ts';

const NAME: Record<Work, string> = { duel: 'One on one', finish: 'Finishing', pass: 'Passing', cross: 'Crossing', race: 'Sprints', game: 'Practice match', range: 'Long shots', small: 'Small-sided', setPiece: 'Corners and free kicks', pen: 'Penalties', run: 'Long run', gym: 'Gym' };
const COPIED: Record<Work, [string, string?]> = { duel: ['going past people', 'defending one on one'], finish: ['finishing', 'stopping shots'], pass: ['passing'], cross: ['crossing', 'meeting crosses'], race: ['sprinting'], game: ['playing'], range: ['shooting from distance', 'stopping long shots'], small: ['playing'], setPiece: ['set pieces'], pen: ['penalties', 'saving penalties'], run: ['running'], gym: ['lifting'] };
const at = (c: Copied): string => COPIED[c.work][c.other ? 1 : 0] ?? COPIED[c.work][0];

/** minutes and seconds */
export const clock = (v: number): string => { const t = Math.round(v); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
function what(s: Session, i: number): { title: string; how: string } {
  const t = s.turns[i]!, name = (id: string): string => (id.startsWith(STAND_IN) ? 'a youth player' : s.men[id]!.name), [a, b] = t.men.map(name), tally = s.tally[i]!, of = (k: number): { n: number; ok: number } | undefined => tally.find((x) => x.id === t.men[k]);
  const x = of(0), y = of(1);
  switch (t.work) {
    case 'duel': return { title: `${a} against ${b}`, how: x ? `Got past ${x.ok} of ${x.n}` : y ? `Stopped ${y.ok} of ${y.n}` : '' };
    case 'range': return { title: `${a} against ${b}`, how: x ? `On target ${x.ok} of ${x.n}` : y ? `Kept out ${y.ok} of ${y.n}` : '' };
    case 'finish': case 'pen': return { title: `${a} against ${b}`, how: x ? `Scored ${x.ok} of ${x.n}` : y ? `Kept out ${y.ok} of ${y.n}` : '' };
    case 'pass': return { title: `${a} and ${b}`, how: [x?.n && `${a} ${x.ok} of ${x.n}`, y?.n && `${b} ${y.ok} of ${y.n}`].filter(Boolean).join(', ') };
    case 'cross': return { title: `${a} to ${b}`, how: x ? `On the spot ${x.ok} of ${x.n}` : '' };
    case 'race': return { title: t.men.map(name).join(', '), how: tally.map((r) => `${s.men[r.id]!.name} ${r.marks ? `${r.marks[1]!.toFixed(2)} s` : `won ${r.ok}`}`).join(', ') };
    case 'run': { const r = tally.filter((q) => q.marks).sort((p, q) => q.marks![0]! - p.marks![0]!); return { title: `Laps of the pitch, ${tally.length} together`, how: `Kept going longest: ${r.slice(0, 3).map((q) => `${s.men[q.id]!.name} ${clock(q.marks![0]!)}`).join(', ')}` }; }
    case 'gym': { const r = tally.filter((q) => q.marks).sort((p, q) => q.marks![0]! - p.marks![0]!); return { title: tally.length > 1 ? `Squats, ${tally.length} together` : `Squats, ${name(tally[0]!.id)}`, how: r.slice(0, 3).map((q) => `${s.men[q.id]!.name} ${q.marks![0]} kg`).join(', ') }; }
    case 'game': return { title: 'Shirts against bibs', how: plural(t.times, 'minute') };
    case 'small': return { title: `Seven a side, with ${t.men.filter((id) => !id.startsWith(STAND_IN)).slice(-2).map(name).join(' and ')}`, how: plural(t.times, 'minute') };
    case 'setPiece': return { title: 'Shirts against bibs', how: `${t.times} set pieces, taking turns to attack` };
  }
}

function Row({ s, i, watch }: { s: Session; i: number; watch: (i: number) => void }): JSX.Element {
  const x = what(s, i), n = s.turns[i]!.day, from = W().calendar[s.md]?.day, on = n === undefined || from === undefined ? '' : DAY.format(dateOf(s.season, from + 1 + n));
  return <li class="row between"><div style="min-width:0"><b style="font-weight:620">{x.title}</b><div class="small mist">{[on, x.how].filter(Boolean).join(': ')}</div></div>{s.turns[i]!.work !== 'gym' && <button class="btn small" onClick={() => watch(i)} aria-label={`Watch ${x.title}`}>Watch</button>}</li>;
}

/** The whole squad's week, for the training page. */
export function Ground(): JSX.Element {
  const w = W(), s = w.session, busy = groundAt.value, [work, setWork] = useState<Work>('duel'), [see, setSee] = useState<number | null>(null), [all, setAll] = useState(false);
  const kinds = s ? WORKS.filter((k) => s.turns.some((t) => t.work === k)) : [], now = kinds.includes(work) ? work : kinds[0], rows = s ? s.turns.map((_, i) => i).filter((i) => s.turns[i]!.work === now) : [];
  const copied = (s?.copied ?? []).filter((c) => w.players[c.id] && w.players[c.from]);
  return (
    <section class="panel"><header><div><h2>On the training ground{s && !busy && <Info about="the training ground" text="What they did between the last two matches. Players learn from what they do here, and from each other." />}</h2>{(busy || !s) && <p class="small mist">{busy ? <span class="dots">The squad is out there now</span> : 'The squad trains after every match. You can watch what they did here.'}</p>}</div></header>
      {s && now && <div class="col">
        <div class="scroll"><Seg label="Drill" of={kinds.map((k): [Work, string] => [k, NAME[k]])} value={now} onPick={(k) => { setWork(k); setAll(false); }} /></div>
        <div class={copied.length ? 'cols two roomy' : ''}><div><ul class="list">{rows.slice(0, all ? 99 : 6).map((i) => <Row key={i} s={s} i={i} watch={setSee} />)}</ul>
        {rows.length > 6 && !all && <div><button class="btn quiet small" onClick={() => setAll(true)}>Show all {rows.length}</button></div>}</div>
        {copied.length > 0 && <div><h3 class="mist" style="margin-bottom:4px">Picked up from a team-mate</h3><ul class="list" style="--pad:5px">{copied.slice(0, 6).map((c) => <li key={`${c.id}${at(c)}`} class="small"><PlayerLink p={w.players[c.id]!} /> learned from <PlayerLink p={w.players[c.from]!} /> at {at(c)}</li>)}</ul></div>}</div>
      </div>}
      {see !== null && s && <Watch s={s} i={see} onClose={() => setSee(null)} />}
    </section>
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
      {see !== null && <Watch s={s} i={see} onClose={() => setSee(null)} />}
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
const CLOSE: Partial<Record<Work, number>> = { duel: 2, finish: 1.9, pass: 1.6, cross: 1.5, race: 1.15, run: 1.15, range: 1.5, pen: 2, small: 1.45, setPiece: 1.35 };
const SHIRTS: [Kit, Kit] = [{ body: '#f4f7ff', trim: '#0b1026', ink: '#0b1026' }, { body: '#ff9f1c', trim: '#0b1026', ink: '#0b1026' }];

function Watch({ s, i, onClose }: { s: Session; i: number; onClose: () => void }): JSX.Element {
  const cv = useRef<HTMLCanvasElement>(null), [reel, setReel] = useState<Reel | null>(null), [bad, setBad] = useState(''), [run, setRun] = useState(true), [fast, setFast] = useState(false), [, beat] = useState(0), st = useRef({ t: 1, run: true, fast: false });
  st.current.run = run; st.current.fast = fast;
  const x = what(s, i), turn = s.turns[i]!, match = turn.work === 'game' || turn.work === 'small' || turn.work === 'run', end = reel ? reel.chunk.n : 1, over = st.current.t >= end - 1, said = reel ? [...reel.said].reverse().find((q) => q.t <= st.current.t && (!match || st.current.t - q.t < 60)) : undefined, gone = reel ? reel.said.filter((q) => q.t <= st.current.t).length : 0;
  useEffect(() => { let on = true; pool().reel(turnAgain(s, i)).then((r) => { if (on) setReel(r); }, (e: Error) => { if (on) setBad(e.message); }); return () => { on = false; }; }, []);
  useEffect(() => {
    if (!reel || !cv.current) return undefined;
    const v = new PitchView(cv.current), tape = new Tape(), men = turn.men.map((id) => s.men[id]!), club = me();
    v.colours = club.colours; tape.add(reel.chunk);
    // which man each dot is: the drills put them in set places
    const spot = { duel: [9, 13], finish: [9, 11], range: [9, 11], pen: [9, 11], pass: [6, 7], cross: [9, 10], small: men.map((_, k) => (k < SMALL.side ? k : k - SMALL.side + 11)), game: men.map((_, k) => k), race: men.map((_, k) => k), run: men.map((_, k) => k), gym: [] as number[], setPiece: men.map((_, k) => k) }[turn.work];
    const who = (d: number): { num: number; name: string } => { const k = turn.work === 'pass' ? -1 : spot.indexOf(d), m = men[k]; return m ? { num: m.num, name: m.name } : turn.work === 'pass' ? passer(d) : { num: 1, name: '' }; };
    const passer = (d: number): { num: number; name: string } => { const go = reel.said.filter((q) => q.t < st.current.t - 8).length; return men[(d === 6 ? 0 : 1) ^ (go % 2)]!; };
    let id = 0, last = performance.now(), told = 0;
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (st.current.run) st.current.t = Math.min(tape.n - 1, st.current.t + dt * 10 * (st.current.fast ? 3 : 1));
      const k = Math.floor(st.current.t);
      let mx = 0, my = 0, n = 0;
      if (turn.work === 'race' || turn.work === 'run') for (let d = 0; d < 22; d++) if (tape.meta[k * META + d] !== 255) { mx += tape.pos[k * POS + 3 + d * 2]! / 100; my += tape.pos[k * POS + 4 + d * 2]! / 100; n++; }
      v.draw(tape, st.current.t, dt, { kits: SHIRTS, names: who, minds: false, legs: null, watch: 1, focus: -1, busy: men.length > 6 && turn.work !== 'game', ...(turn.work === 'small' ? { small: SMALL } : {}), ...(CLOSE[turn.work] ? { near: CLOSE[turn.work]! } : {}), ...(n ? { at: [mx / n, my / n] as [number, number] } : {}) });
      if (now - told > 120) { told = now; beat((b) => b + 1); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [reel]);
  return (
    <Dialog wide title={`${NAME[turn.work]}: ${x.title}`} onClose={onClose}>
      <div class="pitchbox" style="height:min(52vh,430px);flex:none"><canvas ref={cv} role="img" aria-label={`${x.title}. ${x.how}`} /></div>
      <div class="row between wrap" style="min-height:28px"><b aria-live="polite">{bad || (!reel ? <span class="dots">Setting it up</span> : said?.text ?? '')}</b>{reel && !match && <span class="small mist num">{Math.min(gone, turn.times)} of {turn.times}</span>}</div>
      <div class="row wrap"><button class="btn main" style="min-width:92px" disabled={!reel} onClick={() => { if (over) { st.current.t = 1; setRun(true); } else setRun(!run); }}>{over ? 'Again' : run ? 'Pause' : 'Play'}</button><button class="btn" aria-pressed={fast} onClick={() => setFast(!fast)}>Faster</button><button class="btn quiet" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}
