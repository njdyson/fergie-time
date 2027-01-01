import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, afterDay, go, keepFilm, land, me, mode, openPlayer, playOthers, say, sheets, theNorms, W, type Played as Result, type Scouted } from './store.ts';
import { Crest, Face, list, Meter, Num, PlayerLink, plural, PosTag, Rate, Seg, status, Tabs } from './kit.tsx';
import { Board, Jobs, Levers, moveSlot } from './tactics.tsx';
import { Versus } from './charts.tsx';
import { Info } from './hint.tsx';
import { PostMatch } from './postmatch.tsx';
import type { Shot } from './hismatch.tsx';
import { passesOf } from '../match/hisday.ts';
import { dangerMan, lastPlayed, oldScores } from './home.tsx';
import { available, clubOf, planFor, prepare, schoolOf, setupFor, squadOf, useIn } from '../world/brains.ts';
import { fitFor } from '../engine/roles.ts';
import { openMatchday, type Today } from '../world/week.ts';
import type { Report } from '../world/report.ts';
import type { Club, Fixture } from '../world/types.ts';
import type { Player } from '../world/player.ts';
import { asJudged } from '../world/repute.ts';
import { title } from '../world/style.ts';
import { compName } from '../world/season.ts';
import { beingWatched } from '../world/scouting.ts';
import { passagesOf } from '../match/scoutfilm.ts';
import { Session } from '../match/session.ts';
import { headOps, type Plan, type Scene } from '../match/advice.ts';
import { Advice, before, during, useAdvice } from './advice.tsx';
import { opening, showing, wholeOf, type Showing } from './film.tsx';
import { around, passages, reelsOf, wholeMatch, type Played } from '../match/film.ts';
import { assistantOf } from '../world/staff.ts';
import { kitsFor, PitchView, type Kit } from '../match/pitchview.ts';
import type { Watch } from '../match/highlights.ts';
import type { Man } from '../match/live.ts';
import { pool } from '../match/pool.ts';
import type { Side, Tactic } from '../engine/types.ts';
import type { Talk } from '../engine/manager.ts';

const WATCH: Array<[Watch, string]> = [['key', 'Key moments'], ['extended', 'Extended'], ['full', 'Every minute']];
const remembered = (): Watch => { const w = localStorage.getItem('fergie-watch'); return w === 'extended' || w === 'full' ? w : 'key'; };

export function Match(): JSX.Element {
  const w = W(), [day] = useState<Today>(() => openMatchday(w)), [stage, setStage] = useState<'pre' | 'live' | 'post'>('pre'), [watch, setWatch] = useState<Watch>(remembered), sess = useRef<Session | null>(null), others = useRef<Promise<Result[]> | null>(null), [live] = useState(() => new Map<number, Report>()), after = useRef<Report | null>(null), [busy, setBusy] = useState(false);
  const mine = day.mine!, home = mine.home === w.me, side: Side = home ? 0 : 1, h = clubOf(w, mine.home), a = clubOf(w, mine.away), setup = day.setups.find((s) => s.id === mine.id)!;
  const [kits] = useState(() => kitsFor(h.colours, a.colours));
  useEffect(() => () => { sess.current?.close(); }, []);
  const kick = (talk: Talk | null): void => {
    pool().clear();
    setup.setup = setupFor(w, mine);
    // our own match first, then the other grounds, so nobody waits for the kick-off
    let start = (): void => undefined;
    const go = new Promise<void>((ok) => { start = ok; });
    others.current = go.then(() => playOthers(day, mine.id, (id, r) => { live.set(id, r); }));
    others.current.catch(() => undefined);
    sess.current = new Session(setup.setup, side, watch, talk ? [{ kind: 'talk', side, talk, weight: 1 }] : []);
    sess.current.ready = start;
    if (import.meta.env.DEV) (window as unknown as { sess: Session }).sess = sess.current;
    localStorage.setItem('fergie-watch', watch);
    setStage('live'); window.scrollTo(0, 0);
  };
  const played = (): Played => { const s = sess.current!; return { tape: s.tape, words: s.words, half: s.half(), ticks: s.outcome!.ticks }; };
  const card = (c: Club) => ({ id: c.id, name: c.name, short: c.short, colours: c.colours }), seed = mine.id * 31 + 7;
  const reel = useRef<Omit<Showing, 'first'> | null>(null);
  /** the match just played, ready to be watched back */
  const film = (): Omit<Showing, 'first'> => (reel.current ??= { title: compName(mine), side, home: card(h), away: card(a), kits, seed, half: sess.current!.half(), passages: passages(played(), 'extended'), whole: wholeMatch(played()), passes: passesOf(sess.current!.tape) });
  const finish = async (): Promise<void> => {
    const s = sess.current!, r = s.report()!;
    setBusy(true);
    try {
      const rest = await others.current!;
      after.current = r;
      keepFilm(reelsOf(played(), { match: `${w.season}-${mine.id}`, season: w.season, md: w.md, comp: compName(mine), home: card(h), away: card(a), side, score: r.score, pens: r.pens }, kits, seed));
      // a man a scout is following may have been playing against us
      const film: Scouted[] = beingWatched(w).flatMap((who) => { const ps = passagesOf(played(), setup.setup, who); return ps.length ? [{ who, reel: { half: s.half(), kits, seed, passages: ps } }] : []; });
      s.close();
      land(day, [...rest, { id: mine.id, report: r, film }]);
      setStage('post'); window.scrollTo(0, 0);
    } catch (e) { say(`The other matches did not finish: ${(e as Error).message}`, true); }
    setBusy(false);
  };
  const css = { '--club': me().colours[0], '--home': side === 0 ? 'var(--us)' : 'var(--them)', '--away': side === 0 ? 'var(--them)' : 'var(--us)' };
  if (stage === 'pre') return <div class="shell" style={css}><Preview f={mine} watch={watch} setWatch={setWatch} kick={kick} changed={day.changed} /></div>;
  if (stage === 'live') return <div class="match" style={css}><Live s={sess.current!} h={h} a={a} side={side} kits={kits} live={live} day={day} finish={finish} busy={busy} f={mine} rewatch={() => roll(film())} /></div>;
  return <div class="shell" style={css}><PostMatch f={mine} side={side} r={after.current!} taught={W().reports.find((x) => x.fixture === mine.id && x.season === w.season)?.taught ?? null} fresh done={afterDay} watch={(t) => roll(film(), t)} film={() => Promise.resolve(film())} /></div>;
}
/** Start the film at the beginning, or at something that happened. */
function roll(x: Omit<Showing, 'first'>, shot?: Shot): void { showing.value = { ...x, first: shot && x.whole ? { ...around(x.whole, x.passages, shot.t, shot.side, x.half, shot.kind), ...(shot.who ? { focus: shot.who } : {}) } : opening(x) }; }

/** The last match again: the same page as after it, for as long as the match is the last one. */
export function Review(): JSX.Element {
  const w = W(), last = lastPlayed(w), back = (): void => { mode.value = 'game'; };
  useEffect(() => { if (!last) back(); else window.scrollTo(0, 0); }, []);
  if (!last) return <div class="shell" />;
  const { f, report, taught } = last, side: Side = f.home === w.me ? 0 : 1;
  const css = { '--club': me().colours[0], '--home': side === 0 ? 'var(--us)' : 'var(--them)', '--away': side === 0 ? 'var(--them)' : 'var(--us)' };
  const film = () => wholeOf(`${w.season}-${f.id}`);
  const watch = (shot?: Shot): void => { void film().then((x) => { if (x) roll(x, shot); else say('The film of that match is not on this device.', true); }); };
  return <div class="shell" style={css}><PostMatch f={f} side={side} r={report} taught={taught} done={back} watch={watch} film={film} /></div>;
}

// ── Before ──────────────────────────────────────────────────────────────────

function Preview({ f, watch, setWatch, kick, changed }: { f: Fixture; watch: Watch; setWatch: (w: Watch) => void; kick: (t: Talk | null) => void; changed: string[] }): JSX.Element {
  const w = W(), c = me(), home = f.home === w.me, o = clubOf(w, home ? f.away : f.home), nm = theNorms(), [talk, setTalk] = useState<Talk | null>(null), ref = w.refs[(f.id * 7 + w.season) % w.refs.length]!;
  const prep = useMemo(() => prepare(w, o, c, !home), []), keen = w.session?.week?.some((d) => d.drill === 'matchPrep' && d.load !== 'light') ? 9 : c.scouting > 0.55 ? 1 : 0, notes = prep.notes.slice(0, keen), ex = squadOf(w, o).filter((p) => p.story?.some((s) => s.text.includes(c.name))).slice(0, 1);
  const out = squadOf(w, o).filter((p) => !available(p) && p.value > 1500).slice(0, 4), rows = oldScores(w, c, o).slice(0, 4), d = dangerMan(w, o), men = c.xi.map((id) => w.players[id]!), tired = men.filter((p) => p.energy < 0.7);
  const help = useAdvice(), side: Side = home ? 0 : 1;
  useEffect(() => {
    const su = setupFor(w, f, true), sheets = [su.home, su.away] as const, scene: Scene = { side, score: [0, 0], knockout: f.comp === 'cup', minute: 0, ours: sheets[side].xi.map((q) => q.id), theirs: sheets[1 - side]!.xi.map((q) => q.id), squad: [...sheets[side].xi, ...sheets[side].bench].map((q) => q.id), names: Object.fromEntries(sheets.flatMap((t) => [...t.xi, ...t.bench]).map((q) => [q.id, w.players[q.id]?.last ?? q.name])) };
    help.ask({ plans: before(c.tactic), scene, turn: f.id, key: JSON.stringify(su), play: async () => (seed, t) => pool().glimpse(su, seed, headOps(side, t)) });
    return () => pool().clear();
  }, []);
  return (
    <main class="page" style="max-width:1180px">
      <div class="row between wrap"><button class="btn quiet" onClick={() => { mode.value = 'game'; }}>Back to the office</button><span class="mist">{compName(f)}</span></div>
      <div class="versus"><Head c={clubOf(w, f.home)} /><span class="wide haze" style="font-size:1.6rem">v</span><Head c={clubOf(w, f.away)} /></div>
      <div class="cols two">
        <div class="stack">
          <section class="panel lit"><header><h2>What we know about them</h2></header>
            <ul class="list">
              <li><b>{o.boss.name}</b><span class="mist">'s side {schoolOf(o).say}. Expect {o.tactic.name}.</span></li>
              {notes.map((n) => <li key={n}><span class="amber">From training this week:</span> he {n}.</li>)}
              {keen === 0 && <li class="small haze">A week of match preparation would tell us more about what he has planned.</li>}
              <li class="row"><Face p={d} size={52} /><div><PlayerLink p={d} full /><div class="small mist">{title(d, nm)}. The one to stop.</div></div></li>
              {out.length > 0 && <li><span class="mist">Missing for them:</span> {out.map((p, i) => <span key={p.id}>{i ? ', ' : ''}<PlayerLink p={p} /></span>)}</li>}
              {rows.map((r) => <li key={r.p.id + r.q.id}><PlayerLink p={r.p} /> <span class="mist">{r.v > 0 ? 'had a hard time against' : 'got the better of'}</span> <PlayerLink p={r.q} /> <span class="mist">{r.v > 0 ? 'before. Is that the match-up you want?' : 'before. He will fancy it.'}</span></li>)}
              {ex.map((p) => <li key={p.id}><PlayerLink p={p} /> <span class="mist">used to play for you.</span></li>)}
              <li><b>{ref.name}</b> <span class="mist">has the whistle. {ref.strict > 0.62 ? 'He blows for everything.' : ref.strict < 0.38 ? 'He lets a lot go.' : 'A fair referee.'} {ref.cards > 0.62 ? 'Quick to his pocket.' : ''} {ref.generous > 0.66 ? 'He adds on every second.' : ref.generous < 0.34 ? 'He does not hang about at the end.' : ''}</span></li>
            </ul></section>
          <Advice a={help} today={planFor(w, f)?.name ?? null} undo={() => { act(() => { w.forToday = null; }); say('Back to our usual plan.'); }}
            use={(p) => { if (p.tactic) { act(() => { w.forToday = { season: w.season, fixture: f.id, name: p.name, tactic: structuredClone(p.tactic!), usual: structuredClone(c.tactic) }; }); say(`${p.name}. The players have been told.`); } }} />
        </div>
        <div class="stack">
          <section class="panel"><header><h2>Your side</h2><button class="btn small" onClick={() => { mode.value = 'game'; go('team', 'side'); }}>Change it</button></header>
            {changed.length > 0 && <p class="small amber" style="margin-bottom:8px">{assistantOf(w).name} had to bring in {list(changed.map((id) => w.players[id]!.last))}.</p>}
            <p class="small mist" style="margin-bottom:8px">{c.tactic.name}{tired.length ? `. Heavy legs: ${list(tired.map((p) => p.last))}` : ''}</p>
            <ul class="list small">{men.map((p, i) => <li key={p.id} class="row" style="padding:5px 0"><Num p={p} /><PosTag pos={c.tactic.slots[i]!.pos} /><span class="grow"><PlayerLink p={p} /></span>{status(p) && <span class={`tag ${status(p)!.tone}`}>{status(p)!.text}</span>}<span style="width:46px"><Meter v={p.energy} label="Energy" /></span></li>)}</ul></section>
          <section class="panel col"><h2>Last word before they go out<Info about="the last word" text="It does not land the same way with everyone. Big egos like a challenge. Nervous players do not." /></h2>
            <div class="cols even" style="gap:8px">{([['encourage', 'You are good enough'], ['demand', 'I expect a win'], ['calm', 'Play your own game'], [null, 'Say nothing']] as Array<[Talk | null, string]>).map(([k, l]) => <button key={l} class="btn" aria-pressed={talk === k} onClick={() => setTalk(k)}>{l}</button>)}</div>
            <div class="field"><span>Watch</span><Seg label="How much to watch" of={WATCH} value={watch} onPick={setWatch} /></div>
            <button class="btn main big" onClick={() => kick(talk)}>Kick off</button></section>
        </div>
      </div>
    </main>
  );
}
const Head = ({ c }: { c: Club }): JSX.Element => <div class="col" style="align-items:center;gap:6px;min-width:0"><Crest club={c} size={78} /><h1>{c.name}</h1></div>;

// ── During ──────────────────────────────────────────────────────────────────

type Pane = 'feed' | 'stats' | 'team' | 'plan' | 'help';
function Live({ s, h, a, side, kits, live, day, finish, busy, f, rewatch }: { s: Session; h: Club; a: Club; side: Side; kits: [Kit, Kit]; live: Map<number, Report>; day: Today; finish: () => void; busy: boolean; f: Fixture; rewatch: () => void }): JSX.Element {
  void s.beat.value;
  const cv = useRef<HTMLCanvasElement>(null), [pane, setPane] = useState<Pane>('feed'), help = useAdvice(), [minds, setMinds] = useState(true), [legs, setLegs] = useState(false), look = useRef({ minds, legs });
  look.current = { minds, legs };
  useEffect(() => {
    const v = new PitchView(cv.current!); v.colours = h.colours; v.seed = f.id * 31 + 7;
    let id = 0, last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      // the match waits while you read about somebody
      if (!sheets.value.length) s.advance(dt);
      const sm = s.sample(), man = (i: number): Man | undefined => sm?.men[i];
      v.draw(s.tape, s.t, dt, { kits, names: (i) => { const m = man(i); return { num: m?.num ?? 0, name: m?.name ?? '' }; }, minds: look.current.minds, legs: look.current.legs ? (i) => man(i)?.energy ?? 1 : null, watch: s.cur || s.stage !== 'play' ? 1 : 0, focus: -1 });
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent): void => { if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,select,button,textarea')) { e.preventDefault(); s.playing = !s.playing; s.beat.value++; } };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', key); };
  }, [s]);
  const sc = s.score(), sm = s.sample(), said = s.words.filter((x) => x.t <= s.t), top = [...said].reverse().find((x) => s.t - x.t < (s.cur ? 60 : 900)), fl = s.flash.value;
  const by = (k: Side): JSX.Element[] => s.tape.events.filter((e) => e.t <= s.t && (e.kind === 'goal' || e.kind === 'ownGoal') && e.side === k).map((e) => <span key={e.t}>{nameOf(s, e.id)} {s.clock(e.t)}{e.kind === 'ownGoal' ? ' (og)' : ''}</span>);
  return (
    <>
      <header class="score">
        <div class="side"><Crest club={h} size={40} /><div style="min-width:0"><div class="clip">{h.name}</div><div class="tiny mist row wrap hide-s" style="gap:2px 9px;font-weight:500;font-stretch:100%">{by(0)}</div></div></div>
        <div class="now"><b aria-live="polite">{sc[0]} - {sc[1]}</b><span>{s.stage === 'waiting' ? 'Kick-off' : s.stage === 'half' ? 'Half-time' : s.stage === 'full' ? 'Full-time' : `${s.clock()}'`}</span></div>
        <div class="side r"><div style="min-width:0"><div class="clip">{a.name}</div><div class="tiny mist row wrap end hide-s" style="gap:2px 9px;font-weight:500;font-stretch:100%">{by(1)}</div></div><Crest club={a} size={40} /></div>
      </header>
      <div class="arena" style={pane === 'plan' ? '--aside:clamp(470px, 34vw, 680px)' : ''}>
        <div class="main">
          <div class="pitchbox">
            <canvas ref={cv} aria-label="The match from above" />
            {s.error && <div class="busy" style="position:absolute"><h2>The match engine stopped</h2><p class="note">{s.error}</p><button class="btn main" onClick={() => { mode.value = 'game'; }}>Back to the office</button></div>}
            {fl && s.t - fl.n < 40 && s.t >= fl.n && <div key={fl.n} class="goalflash" style={{ '--glow': kits[fl.side].body }}><b>{fl.own ? 'Own goal' : 'Goal'}</b><span>{nameOf(s, fl.name)}, {fl.side === 0 ? h.name : a.name}</span></div>}
            {s.stage === 'half' ? <HalfTime s={s} side={side} open={setPane} /> : s.stage === 'full' ? <FullTime s={s} h={h} a={a} finish={finish} busy={busy} rewatch={rewatch} /> : top && !(fl && s.t - fl.n < 34 && s.t >= fl.n) ? <div class="shoutout"><span class="min">{top.label}'</span>{top.text}</div> : null}
          </div>
          <Momentum s={s} side={side} />
          <div class="controls live">
            <button class="btn main" style="min-width:92px" disabled={s.stage !== 'play'} onClick={() => { s.playing = !s.playing; s.beat.value++; }}>{s.playing ? 'Pause' : 'Play'}</button>
            <button class="btn" disabled={s.stage !== 'play'} onClick={() => s.skip('clip')}>Next moment</button>
            <button class="btn quiet" disabled={s.stage !== 'play'} onClick={() => s.skip('break')}>Skip to {s.t > s.half() ? 'full-time' : 'half-time'}</button>
            <button class="btn quiet" disabled={s.stage !== 'play' || !s.outcome} onClick={() => s.replay()}>Watch again</button>
            <span class="grow" />
            <select class="slim" style="width:auto" aria-label="How much to watch" value={s.watch} onChange={(e) => { s.setWatch(e.currentTarget.value as Watch); localStorage.setItem('fergie-watch', s.watch); }}>{WATCH.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select class="slim" style="width:auto" aria-label="Speed" value={s.pace} onChange={(e) => { s.pace = Number(e.currentTarget.value); s.beat.value++; }}><option value={0.5}>Half speed</option><option value={1}>Real speed</option><option value={1.6}>Brisk</option><option value={2.5}>Fast</option></select>
            <button class="btn small quiet" aria-pressed={minds} data-tip="Show what the player on the ball is weighing up" onClick={() => setMinds(!minds)}>Minds</button>
            <button class="btn small quiet" aria-pressed={legs} data-tip="Show how much each player has left" onClick={() => setLegs(!legs)}>Legs</button>
          </div>
        </div>
        <aside>
          <div style="padding:4px 18px 0"><Tabs of={[['feed', 'Commentary'], ['team', 'Players'], ['plan', 'Tactics'], ['help', 'Assistant'], ['stats', 'Scores']]} value={pane} onPick={(k) => setPane(k as Pane)} /></div>
          <div class="body">
            {pane === 'feed' && <><Shouts s={s} /><ul class="feed">{[...said].reverse().slice(0, 60).map((x, i) => <li key={`${x.t}${i}`} class={x.kind}><span class="m">{x.label}'</span><span>{x.text}</span></li>)}</ul></>}
            {pane === 'stats' && sm && <><Numbers s={s} h={h} a={a} /><h3 style="margin:20px 0 4px">Elsewhere</h3><Elsewhere s={s} live={live} day={day} /></>}
            {pane === 'team' && sm && <Men s={s} side={side} />}
            {pane === 'plan' && sm && <Planner s={s} side={side} />}
            {pane === 'help' && <Help s={s} side={side} a={help} knockout={f.comp === 'cup'} done={() => setPane('feed')} />}
          </div>
        </aside>
      </div>
    </>
  );
}
const nameOf = (s: Session, id: string): string => { for (const t of [s.setup.home, s.setup.away]) for (const q of [...t.xi, ...t.bench]) if (q.id === id) return q.name; return ''; };
const min = (s: Session): number => { const h = s.half(); return s.t > h ? 45 + Math.min(45, (s.t - h) / 600) : Math.min(45, s.t / 600); };

function Momentum({ s, side }: { s: Session; side: Side }): JSX.Element {
  void s.beat.value;
  const pts = s.tape.samples.filter((x) => x.t <= s.seen && x.t % 600 === 0), sgn = side === 0 ? 1 : -1, n = 96;
  const goals = s.tape.events.filter((e) => e.t <= s.seen && (e.kind === 'goal' || e.kind === 'ownGoal'));
  return (
    <div style="padding:7px 16px 4px;background:var(--stand);border-top:1px solid var(--seat)">
      <svg viewBox={`0 0 ${n} 16`} preserveAspectRatio="none" width="100%" height="34" role="img" aria-label="Who has been on top, minute by minute">
        <path d={`M0 8H${n}`} stroke="var(--seat-2)" stroke-width="1" vector-effect="non-scaling-stroke" />
        {pts.map((x) => { const v = Math.max(-1, Math.min(1, x.flow * sgn * 1.6)), hh = Math.abs(v) * 7.4; return <rect key={x.t} x={x.t / 600 - 0.88} width="0.76" y={v > 0 ? 8 - hh : 8} height={Math.max(0.1, hh)} fill={v > 0 ? 'var(--us)' : 'var(--them)'} data-tip={`${s.clock(x.t)}'`} />; })}
        {goals.map((g) => <path key={g.t} d={`M${g.t / 600} ${g.side === side ? 0 : 16}V8`} stroke="#fff" stroke-width="2.5" vector-effect="non-scaling-stroke" />)}
        <path d={`M${s.t / 600} 0V16`} stroke="var(--amber)" stroke-width="1.5" vector-effect="non-scaling-stroke" />
      </svg>
      <div class="row between tiny haze"><span>Above the line: you on top. White marks: goals.</span></div>
    </div>
  );
}

function Help({ s, side, a, knockout, done }: { s: Session; side: Side; a: ReturnType<typeof useAdvice>; knockout: boolean; done: () => void }): JSX.Element {
  void s.beat.value;
  const w = W(), sm = s.sample(), over = s.stage === 'full', now = Math.round(min(s)), sc = s.score(Math.max(s.seen, s.t));
  const ask = (): void => {
    if (!sm) return;
    const ids = (k: number): string[] => sm.men.slice(k * 11, k * 11 + 11).filter((m) => !m.off).map((m) => m.id);
    const scene: Scene = { side, score: sc, knockout, minute: Math.max(1, now), ours: ids(side), theirs: ids(1 - side), squad: [side === 0 ? s.setup.home : s.setup.away].flatMap((t) => [...t.xi, ...t.bench]).map((q) => q.id), names: Object.fromEntries([s.setup.home, s.setup.away].flatMap((t) => [...t.xi, ...t.bench]).map((q) => [q.id, w.players[q.id]?.last ?? q.name])) };
    a.ask({ plans: during(s.plan), scene, turn: now, key: `${s.setup.seed}|${s.seen}|${JSON.stringify(s.plan)}`, play: () => s.ahead() }, structuredClone(s.plan));
  };
  useEffect(() => { if (!a.state && !over) ask(); }, []);
  if (over) return <p class="note" style="padding-top:14px">It is over. Nothing left to put right.</p>;
  // the match has moved on since he spoke
  const said = a.state, old = said && (said.scene.score[0] !== sc[0] || said.scene.score[1] !== sc[1] || now - said.scene.minute > 9 || JSON.stringify(said.base) !== JSON.stringify(s.plan));
  return <div style="margin:10px -18px 0"><Advice a={a} again={ask} old={old ? `He said that at ${said.scene.score[0]}-${said.scene.score[1]}, after ${plural(said.scene.minute, 'minute')}.` : undefined}
    use={(p: Plan) => { if (!p.tactic) return; s.plan = structuredClone(p.tactic); s.send([{ kind: 'tactic', side, tactic: structuredClone(p.tactic) }]); say(`${p.name}. The message is on its way.`); done(); }} /></div>;
}

function Shouts({ s }: { s: Session }): JSX.Element {
  void s.beat.value;
  const wait = s.talkWait(), on = s.stage === 'play' || s.stage === 'waiting';
  return <div style="padding:10px 0 4px"><div class="row wrap" style="gap:6px">{([['encourage', 'Encourage'], ['demand', 'Demand more'], ['calm', 'Calm down'], ['praise', 'Well played']] as Array<[Talk, string]>).map(([k, l]) => <button key={k} class="btn small" disabled={!on || wait > 0} onClick={() => { s.say(k, 0.55); }}>{l}</button>)}</div>{wait > 0 && on && <p class="tiny haze" style="margin-top:5px">They have just heard you. Give it {plural(wait, 'minute')}.</p>}</div>;
}

function Numbers({ s, h, a }: { s: Session; h: Club; a: Club }): JSX.Element {
  void s.beat.value;
  const [x, y] = s.sample()!.teams, pc = (v: number): string => `${v}%`;
  return <div style="padding-top:12px"><div class="row between small" style="margin-bottom:8px"><b class="row" style="gap:7px"><i style="width:10px;height:10px;border-radius:3px;background:var(--home)" />{h.short}</b><b class="row" style="gap:7px">{a.short}<i style="width:10px;height:10px;border-radius:3px;background:var(--away)" /></b></div>
    <Versus a={x.poss} b={y.poss} label="Possession" show={pc} /><Versus a={x.shots} b={y.shots} label="Shots" /><Versus a={x.on} b={y.on} label="On target" /><Versus a={x.xg} b={y.xg} label="Expected goals" show={(v) => v.toFixed(2)} /><Versus a={x.passes} b={y.passes} label="Passes" /><Versus a={Math.round((100 * x.ok) / Math.max(1, x.passes))} b={Math.round((100 * y.ok) / Math.max(1, y.passes))} label="Passes found" show={pc} /><Versus a={x.tackles} b={y.tackles} label="Tackles won" /><Versus a={x.corners} b={y.corners} label="Corners" /><Versus a={x.fouls} b={y.fouls} label="Fouls" /></div>;
}

const heart = (m: Man): { t: string; c: string } | null => (m.off ? { t: 'Sent off', c: 'bad' } : m.hurt > 0.4 ? { t: 'Hurt', c: 'bad' } : m.frus > 0.55 ? { t: 'Losing his head', c: 'bad' } : m.note > 0.42 ? { t: 'Being given a hard time', c: 'amber' } : m.conf > 0.4 ? { t: 'Full of belief', c: 'good' } : m.conf < -0.32 ? { t: 'Gone into his shell', c: 'amber' } : null);
function Men({ s, side }: { s: Session; side: Side }): JSX.Element {
  void s.beat.value;
  const w = W(), sm = s.sample()!, off = side * 11, men = sm.men.slice(off, off + 11), sheet = side === 0 ? s.setup.home : s.setup.away, [out, setOut] = useState<string | null>(null);
  const on = new Set(sm.men.map((m) => m.id)), came = new Set(s.tape.events.filter((e) => e.kind === 'sub' && e.t <= s.t).flatMap((e) => [e.id, e.qid])), asked = s.asked.filter((x) => !came.has(x.on)), left = 5 - s.tape.events.filter((e) => e.kind === 'sub' && e.t <= s.t && e.side === side).length - asked.length;
  const bench = sheet.bench.filter((q) => !on.has(q.id) && !came.has(q.id) && !asked.some((x) => x.on === q.id)), o = men.find((m) => m.id === out);
  const suits = (id: string, slot: number): number => { const p = w.players[id]; return p ? useIn(asJudged(w, p), s.plan.slots[slot]!.pos) : 0; };
  return (
    <div style="padding-top:8px">
      <p class="small mist">{left > 0 ? `${plural(left, 'change')} left. Press a name for his profile.` : 'You have made all your changes.'}</p>
      <ul class="list">{men.map((m, i) => { const st = heart(m), p = asked.find((x) => x.out === m.id); return <li key={m.id} style="padding:5px 0"><div class="row"><button class="row grow" style="min-width:0" onClick={() => openPlayer(m.id)}><Num p={m} /><PosTag pos={s.plan.slots[i]!.pos} /><span class="grow" style="min-width:0"><b class="clip" style="font-weight:620;display:block">{m.name}{m.yellow ? <span data-tip="Booked" style="display:inline-block;width:8px;height:11px;background:var(--amber);border-radius:1px;margin-left:6px" /> : null}{m.goals ? <span class="tiny good"> {plural(m.goals, 'goal')}</span> : null}</b>{p ? <span class="tiny amber">Coming off for {nameOf(s, p.on)}</span> : st ? <span class={`tiny ${st.c}`}>{st.t}</span> : null}</span><span style="width:44px"><Meter v={m.energy} label="Energy" /></span><Rate v={m.rating} /></button><button class="btn small" aria-label={`Take ${m.name} off`} disabled={m.off || left <= 0 || !!p || s.stage === 'full'} aria-expanded={out === m.id} onClick={() => setOut(out === m.id ? null : m.id)}>{out === m.id ? 'Cancel' : 'Sub'}</button></div>
        {o && out === m.id && <div class="col" style="gap:4px;padding:6px 0 4px 40px"><span class="small mist">Who comes on?</span>{[...bench].sort((x, y) => suits(y.id, i) - suits(x.id, i)).map((q) => { const pl = w.players[q.id], odd = fitFor(q.pos, s.plan.slots[i]!.pos) < 0.5; return <div key={q.id} class="row"><button class="row grow small" style="min-width:0;min-height:32px" onClick={() => openPlayer(q.id)}><Num p={q} /><PosTag pos={q.pos[0]!} /><span class="grow" style="min-width:0"><span class="clip" style="display:block">{q.name}</span>{odd && <span class="tiny amber">Out of position</span>}</span>{pl && <span class="tiny mist">{Math.round(pl.energy * 100)}%</span>}</button><button class="btn small" aria-label={`Bring ${q.name} on for ${m.name}`} onClick={() => { s.sub(m.id, q.id); setOut(null); }}>Bring on</button></div>; })}{!bench.length && <span class="small haze">Nobody left on the bench.</span>}</div>}</li>; })}</ul>
      {asked.length > 0 && <p class="small amber">Changes are made when the ball next goes dead.</p>}
    </div>
  );
}

function Planner({ s, side }: { s: Session; side: Side }): JSX.Element {
  void s.beat.value;
  const w = W(), sm = s.sample()!, men: Array<Player | null> = sm.men.slice(side * 11, side * 11 + 11).map((m) => (m.off ? null : w.players[m.id] ?? null)), [t, setT] = useState<Tactic>(() => structuredClone(s.plan)), [open, setOpen] = useState(-1), [part, setPart] = useState<'shape' | 'style'>('shape'), [ball, setBall] = useState(true), dirty = JSON.stringify(t) !== JSON.stringify(s.plan), club = clubOf(w, w.me);
  const set = (f: (t: Tactic) => void): void => { const n = structuredClone(t); f(n); setT(n); }, energy = (id: string): number => sm.men.find((m) => m.id === id)?.energy ?? 1;
  return (
    <div class="col" style="padding-top:10px">
      <div class="row between"><Seg label="Tactics" of={[['shape', 'Shape and instructions'], ['style', 'Style']]} value={part} onPick={setPart} /><button class="btn main small" disabled={!dirty || s.stage === 'full'} onClick={() => { s.plan = structuredClone(t); s.send([{ kind: 'tactic', side, tactic: structuredClone(t) }]); say(s.cur ? 'They will hear it when this passage ends.' : 'Message sent.'); }}>Tell the players</button></div>
      {part === 'style' ? <Levers t={t} set={set} /> : <>
        <div><Seg label="Show the shape" of={[['on', 'With the ball'], ['off', 'Without it']]} value={ball ? 'on' : 'off'} onPick={(k) => setBall(k === 'on')} /></div>
        <Board t={t} men={men} club={club} ball={ball} sel={men[open]?.id ?? null} onPick={openPlayer} energy={energy} onMove={(i, x, y) => { const n = structuredClone(t), err = moveSlot(n, i, x, y, men[i] ?? undefined); if (err) say(err, true); else setT(n); }} onSwap={(p, q) => set((n) => { const x = n.slots[p]!; n.slots[p] = n.slots[q]!; n.slots[q] = x; })} />
        <h3>Instructions</h3>
        <Jobs t={t} men={men} open={open} onOpen={setOpen} set={(i, r) => set((n) => { n.slots[i]!.role = r; })} />
      </>}
    </div>
  );
}

function Elsewhere({ s, live, day }: { s: Session; live: Map<number, Report>; day: Today }): JSX.Element {
  void s.beat.value;
  const w = W(), m = min(s), mine = day.mine!, fs = day.fixtures.filter((f) => f.id !== mine.id && (mine.comp === 'cup' || f.comp === mine.comp));
  return <ul class="list">{fs.map((f) => { const r = live.get(f.id), g = r?.goals.filter((x) => x.min <= m || s.stage === 'full') ?? [], sc = [0, 0]; g.forEach((x) => { sc[x.side]!++; }); return <li key={f.id} style="padding:7px 0"><div style="display:grid;grid-template-columns:1fr auto 1fr;gap:9px;align-items:center"><span class="clip" style="text-align:right">{clubOf(w, f.home).name}</span><b class="num">{r ? `${sc[0]} - ${sc[1]}` : '-'}</b><span class="clip">{clubOf(w, f.away).name}</span></div>{g.length > 0 && <div class="tiny haze" style="text-align:center">{g.map((x) => `${x.name.replace(/^\S+\.\s/, '')} ${x.label}`).join(', ')}</div>}</li>; })}</ul>;
}

function HalfTime({ s, side, open }: { s: Session; side: Side; open: (p: Pane) => void }): JSX.Element {
  void s.beat.value;
  const sm = s.sample(), men = sm?.men.slice(side * 11, side * 11 + 11).filter((m) => !m.off) ?? [], [said, setSaid] = useState<Talk | null>(null), low = men.filter((m) => m.conf < -0.22).map((m) => m.name), hot = men.filter((m) => m.frus > 0.5).map((m) => m.name), dead = men.filter((m) => m.energy < 0.5).map((m) => m.name), fly = men.filter((m) => m.conf > 0.4).map((m) => m.name);
  const T: Array<[Talk, string, string]> = [['encourage', 'Pick them up', 'Good for those who have lost belief'], ['demand', 'Read the riot act', 'Fires up the strong, frightens the nervous'], ['calm', 'Take the heat out', 'Settles tempers, takes the edge off too'], ['praise', 'Tell them they were superb', 'Only works if it is true']];
  return (
    <div style="position:absolute;inset:0;background:rgba(6,10,28,.9);overflow:auto;display:grid;place-items:center;padding:18px"><div class="col" style="width:min(560px,100%);gap:14px">
      <h2 style="font-size:1.7rem">Half-time</h2>
      <ul class="list small">{low.length > 0 && <li><b>{list(low)}</b> <span class="mist">{low.length > 1 ? 'have' : 'has'} gone quiet.</span></li>}{hot.length > 0 && <li><b>{list(hot)}</b> <span class="mist">{hot.length > 1 ? 'are' : 'is'} close to losing it.</span></li>}{dead.length > 0 && <li><b>{list(dead)}</b> <span class="mist">{dead.length > 1 ? 'are' : 'is'} running on empty.</span></li>}{fly.length > 0 && <li><b>{list(fly)}</b> <span class="mist">{fly.length > 1 ? 'think' : 'thinks'} anything is possible.</span></li>}{!low.length && !hot.length && !dead.length && !fly.length && <li class="mist">Heads are clear. Nobody stands out.</li>}</ul>
      <div class="cols even" style="gap:8px">{T.map(([k, l, d]) => <button key={k} class="btn" style="display:block;white-space:normal;text-align:left;padding:10px 12px" disabled={said !== null} aria-pressed={said === k} onClick={() => { setSaid(k); s.say(k, 1); }}>{l}<br /><span class="tiny mist" style="font-weight:450">{d}</span></button>)}</div>
      <div class="row wrap"><button class="btn main" disabled={!s.outcome} onClick={() => s.secondHalf()}>Second half</button><button class="btn" onClick={() => open('plan')}>Change tactics</button><button class="btn" onClick={() => open('team')}>Change players</button><button class="btn" onClick={() => open('help')}>Ask {assistantOf(W()).first}</button><button class="btn quiet" onClick={() => open('stats')}>See the stats</button></div>
    </div></div>
  );
}

function FullTime({ s, h, a, finish, busy, rewatch }: { s: Session; h: Club; a: Club; finish: () => void; busy: boolean; rewatch: () => void }): JSX.Element {
  void s.beat.value;
  const r = s.report()!, [k, setK] = useState(0), pens = r.kicks.length > 0, over = !pens || k >= r.kicks.length;
  useEffect(() => { if (!pens || over) return undefined; const id = setTimeout(() => setK(k + 1), k === 0 ? 1400 : 1150); return () => clearTimeout(id); }, [k]);
  const shown = r.kicks.slice(0, k), sc = [0, 1].map((x) => shown.filter((q) => q.side === x && q.scored).length);
  return (
    <div style="position:absolute;inset:0;background:rgba(6,10,28,.86);overflow:auto;display:grid;place-items:center;padding:18px;text-align:center"><div class="col" style="align-items:center;gap:16px;width:min(560px,100%)">
      <h2 style="font-size:1.6rem">{pens ? 'Penalties' : 'Full-time'}</h2>
      <div class="row" style="gap:20px"><Crest club={h} size={60} /><span class="big num" style="font-size:3.6rem">{pens ? `${sc[0]} - ${sc[1]}` : `${r.score[0]} - ${r.score[1]}`}</span><Crest club={a} size={60} /></div>
      {pens && <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 26px;width:100%" aria-live="polite">{[0, 1].map((x) => <div key={x} class="col" style={`gap:4px;text-align:${x ? 'left' : 'right'}`}>{shown.filter((q) => q.side === x).map((q, i) => <span key={i} class={q.scored ? 'good' : 'bad'}>{q.name}: {q.how === 'in' ? 'scores' : q.how === 'saved' ? 'saved' : q.how === 'post' ? 'hits the post' : q.how === 'over' ? 'over the bar' : 'wide'}</span>)}</div>)}</div>}
      <div class="row wrap" style="justify-content:center">{!over && <button class="btn" onClick={() => setK(r.kicks.length)}>Show me the end</button>}{over && <button class="btn main big" disabled={busy} onClick={finish}>{busy ? 'Waiting for the other grounds' : 'Into the dressing room'}</button>}{over && <button class="btn big" onClick={rewatch}>Watch it back</button>}</div>
    </div></div>
  );
}
