/** Watching it back: a goal, a chance or the whole afternoon, on the same pitch it happened on. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { say, W } from './store.ts';
import { cards, fetchReel, ours } from './cupboard.ts';
import { Crest, plural, Seg, Tabs } from './kit.tsx';
import { Info } from './hint.tsx';
import { Cross, ICON } from './menu.tsx';
import { sideways, small, upright } from './screen.ts';
import { clockAt, manAt, marksIn, scoreAt, type Card, type Occasion, type Passage, type Reel } from '../match/film.ts';
import type { Side } from '../engine/types.ts';
import { RUN_UP, type Mark } from '../match/marks.ts';
import { CardFlash, Reds, Timeline } from './marks.tsx';
import { trackOf, type Pass } from '../match/hisday.ts';
import { choicesOf } from '../match/choices.ts';
import { PitchView, type Heat } from '../match/pitchview.ts';
import type { Camera, Likeness, Stage } from '../match/three/stage.ts';
import { portrait } from '../world/faces.ts';
import { seasonName } from '../world/season.ts';

export interface Showing extends Occasion {
  passages: Passage[];
  /** only while the match is fresh: afterwards just the passages are kept */
  whole?: Passage;
  /** every pass in it, if they were kept */
  passes?: Pass[];
  /** where to begin */
  first: Passage;
}
export const showing = signal<Showing | null>(null);
const last = (n: string): string => n.replace(/^\S+\.\s*/, '');

type Pick = 'goals' | 'best' | 'all';
type Whose = 'both' | 'us' | 'them';
const isBest = (p: Passage): boolean => p.goals.length > 0 || p.weight >= 0.14;
const WHAT: Record<Passage['kind'], string> = { goal: 'Goal', chance: 'Chance', card: 'Red card', penalty: 'Penalty', flow: 'Passage of play' };
const headline = (p: Passage): string => {
  if (p.goals.length) return p.goals.map((g) => `${last(g.name)}${g.own ? ' (og)' : ''}`).join(', ');
  const has = (k: Mark['kind']): boolean => !!p.marks?.some((m) => m.kind === k);
  return p.kind === 'card' && p.marks && !has('red') ? 'Injury' : p.kind === 'penalty' && has('penMiss') ? 'Penalty missed' : WHAT[p.kind];
};

const CAMERAS: Array<[Camera, string]> = [['auto', 'Highlights'], ['tv', 'TV'], ['goal', 'Behind the goal'], ['close', 'Close up'], ['eyes', 'Player\'s eyes']];
export const SPEEDO = 'fergie-3d-speed';
const LIKED = 'fergie-3d', liked = (): Camera | '' => { const v = localStorage.getItem(LIKED); return CAMERAS.find(([k]) => k === v)?.[0] ?? ''; };
/** What we know of a man's looks. Somebody long retired gets an ordinary build and a plain face. */
function likeness(id: string, num: number, name: string): Likeness {
  const p = W().players[id];
  return { id, num, name, face: p ? portrait(p) : null, tall: p?.height ?? 1.81, foot: p?.foot ?? 1 };
}

/** Build the ground and the players for a match. */
export async function openStage(cv: HTMLCanvasElement, of: Occasion): Promise<Stage> {
  const [m] = await Promise.all([import('../match/three/stage.ts'), document.fonts.load('800 20px "Archivo Variable"')]);
  return m.Stage.open(cv, { kits: of.kits, home: { ...of.home, seats: W().clubs.find((c) => c.id === of.home.id)?.seats }, away: of.away, seed: of.seed, who: likeness });
}

export const pictures = (s: Stage['state']): string => `${s.resting ? 'Still' : s.ms ? `${Math.round(1000 / s.ms)} a second` : 'Timing'}${s.chip ? ` (${s.chip.toFixed(1)} ms each)` : ''}, ${s.sharp > 0.98 ? 'full' : `${Math.round(s.sharp * 100)}%`} sharpness, ${s.frills ? 'everything on' : s.fine ? 'grass blades and blur off' : 'grass blades, blur and strands of hair off'}`;

export function Film({ s }: { s: Showing }): JSX.Element {
  const [cur, setCur] = useState<Passage>(s.first), [playing, setPlaying] = useState(true), [pace, setPace] = useState(1), [minds, setMinds] = useState(false), [on, setOn] = useState(false), [whose, setWhose] = useState<Whose>('both'), [man, setMan] = useState(-1), of: Occasion = cur.of ?? s, side = s.side, noted = s.passages.some((p) => p.good !== undefined), [, beat] = useState(0);
  const has = { goals: s.passages.some((p) => p.goals.length), rest: s.passages.some((p) => !isBest(p)) };
  const [pick, setPick] = useState<Pick>(() => (s.first === s.whole || isBest(s.first) ? 'best' : 'all'));
  const cv = useRef<HTMLCanvasElement>(null), bar = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), t = useRef(cur.a), solid = useRef<HTMLCanvasElement>(null);
  // '' is the view from above; anything else is a camera in the stadium
  const [cam, setCam] = useState<Camera | ''>(liked), [ready, setReady] = useState(false), again = useRef<{ from: number; to: number; view: Camera; n: number } | null>(null), stage = useRef<Stage | null>(null);
  // how well the 3D picture is running, for anybody who wants to know
  const [speedo, setSpeedo] = useState(() => localStorage.getItem(SPEEDO) === '1'), swap = useRef<() => void>(() => undefined); swap.current = () => { setSpeedo(!speedo); localStorage.setItem(SPEEDO, speedo ? '' : '1'); };
  const [shape, setShape] = useState(false), [warm, setWarm] = useState(false), [list, setList] = useState<'clips' | 'mind'>('clips'), view = useRef<PitchView | null>(null);
  /** follow somebody, and turn to what he was thinking */
  const follow = (i: number): void => { setMan(i); setList(i < 0 ? 'clips' : 'mind'); if (i >= 0) setPane('clips'); };
  const [, his, him] = man < 0 ? [0, '', ''] : manAt(cur, t.current, man), choices = useMemo(() => (man < 0 ? [] : choicesOf(cur, man)), [cur, man]);
  // the match in full is the only film long enough to say where a man spent it
  const heat = useMemo((): Heat | null => {
    if (!warm || !s.whole) return null;
    const team: Side = man < 0 ? s.side ?? 0 : man < 11 ? 0 : 1, ids = him ? [him] : [...new Set(s.whole.men.flatMap((m) => m.who.slice(team * 11 + 1, team * 11 + 11).map((x) => x[2])))], where: number[] = [];
    for (const id of ids) trackOf(s.whole, s.half, id)?.where.forEach((h) => h.forEach((v, i) => { where[i] = (where[i] ?? 0) + v; }));
    return { where, side: team };
  }, [warm, s, him, man < 0]);
  // a small screen gives the picture the room, and brings up the clips or the settings when asked
  const narrow = small.value, tall = narrow && upright.value, solid3 = tall && cam !== '', [picked, setPane] = useState<'clips' | 'more' | null>(null), pane = picked ?? (solid3 ? 'clips' : null);
  // on its side in 3D the picture is the whole screen, and the buttons go away while it runs. A tap brings them back
  const cinema = sideways.value && cam !== '' && !pane, [awake, wake] = useState(1), hush = cinema && playing && !awake;
  useEffect(() => { if (!cinema || !playing || !awake) return undefined; const id = setTimeout(() => wake(0), 3000); return () => clearTimeout(id); }, [cinema, playing, awake]);
  const stir = (): void => wake((n) => n + 1);
  const live = useRef({ cur, playing, pace, minds, man, of, cam, shape, heat, tall });
  live.current = { cur, playing, pace, minds, man, of, cam, shape, heat, tall };
  const film = (to: Camera | ''): void => { again.current = null; setCam(to); localStorage.setItem(LIKED, to); };
  const shown = s.passages.filter((p) => (whose === 'both' || (p.side === side) === (whose === 'us')) && (noted || pick === 'all' || (pick === 'goals' ? p.goals.length > 0 : isBest(p))));
  // somebody watching a shot that is not on the list goes to whatever came after it
  const step = (d: 1 | -1): Passage | undefined => { const i = shown.indexOf(cur); return i >= 0 ? shown[i + d] : cur === s.whole ? undefined : d > 0 ? shown.find((p) => p.a + p.at > cur.a + cur.at) : [...shown].reverse().find((p) => p.a + p.at < cur.a + cur.at); };
  const start = (p: Passage): void => { again.current = null; t.current = p.a; setCur(p); setPlaying(true); };
  const next = useRef<() => void>(() => undefined);
  next.current = () => {
    // a goal is shown again, slowly: from beside the net, then the finish from another side
    const g = cur.goals[cur.goals.length - 1];
    const n0 = again.current?.n ?? 0;
    if (n0 < 2 && cam === 'auto' && ready && g && cur !== s.whole) { again.current = n0 ? { from: Math.max(cur.a, g.t - 13), to: Math.min(cur.b, g.t + 7), view: 'reverse', n: 2 } : { from: Math.max(cur.a, g.t - 16), to: Math.min(cur.b, g.t + 9), view: 'replay', n: 1 }; t.current = again.current.from; return; }
    if (again.current) { again.current = null; t.current = cur.b; }
    const n = on ? step(1) : undefined; if (n) start(n); else setPlaying(false);
  };
  const toggle = (): void => { if (!playing && t.current >= cur.b) t.current = cur.a; setPlaying(!playing); };
  const press = useRef(toggle); press.current = toggle;

  useEffect(() => {
    const v = new PitchView(cv.current!); v.seed = s.seed; view.current = v;
    let id = 0, was = performance.now(), told = 0;
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - was) / 1000), { cur: p, playing: go, pace: x, minds: m, man: f, of: o, cam: c } = live.current, r = again.current, end = r ? r.to : p.b; was = now;
      if (go) { t.current = Math.min(end, t.current + dt * 10 * x * (r ? 0.4 : 1)); if (t.current >= end) next.current(); }
      v.colours = o.home.colours;
      const him = f < 0 && p.focus ? p.men[p.men.length - 1]!.who.findIndex((x) => x[2] === p.focus) : f;
      if (c && stage.current) { try { stage.current.draw(p, t.current, dt, again.current?.view ?? c, him); } catch (e) { console.error(e); flat.current(); } }
      else v.draw(p.tape, t.current, dt, { kits: o.kits, names: (i) => { const [num, name] = manAt(p, t.current, i); return { num, name }; }, minds: m, legs: null, watch: 1, focus: him, mind: f, shape: live.current.shape, heat: live.current.heat, upright: live.current.tall });
      if (bar.current) bar.current.value = String(t.current);
      if (now - told > 120) { told = now; beat((n) => n + 1); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const back = document.activeElement as HTMLElement | null, flow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; box.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); showing.value = null; }
      // some browsers keep Alt + D for themselves
      else if (e.code === 'KeyD' && (e.altKey || e.shiftKey) && !e.ctrlKey && !e.metaKey && !e.repeat) { e.preventDefault(); e.stopPropagation(); swap.current(); }
      else if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,select,button')) { e.preventDefault(); e.stopPropagation(); press.current(); }
    };
    window.addEventListener('keydown', key, true);
    return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', key, true); document.body.style.overflow = flow; back?.focus?.(); };
  }, [s]);

  // if the picture fails, go back to the view from above and carry on
  const flat = useRef<() => void>(() => undefined);
  flat.current = () => { stage.current = null; again.current = null; setCam(''); say('The 3D view could not run on this device.', true); };
  // the stadium is built the first time somebody asks for it, and again for a match between other clubs
  const wanted = cam !== '', match = `${of.home.id}${of.away.id}${of.seed}`;
  useEffect(() => {
    if (!wanted) return undefined;
    let on = true, made: Stage | null = null;
    openStage(solid.current!, of).then((st) => {
      if (!on) { st.close(); return; }
      made = st;
      solid.current!.addEventListener('webglcontextlost', () => { if (on) flat.current(); });
      stage.current = made; setReady(true);
    }).catch((e) => { console.error(e); if (on) flat.current(); });
    return () => { on = false; stage.current = null; setReady(false); made?.close(); };
  }, [wanted, match]);

  const now = t.current, sc = scoreAt(cur, again.current ? cur.b : now), g = cur.goals.find((x) => now >= x.t && now - x.t < 40), over = !playing && now >= cur.b, len = Math.max(1, cur.b - cur.a);
  const marks = marksIn(cur), lit = again.current || g ? undefined : marks.find((m) => (m.kind === 'yellow' || m.kind === 'red') && now >= m.t && now - m.t < (m.kind === 'red' ? 45 : 30)), past = marksIn(s.whole && !cur.of ? s.whole : cur).filter((m) => m.t <= now), clock = (x: number): string => clockAt(cur, x, of.half);
  const settings = (
    <>
      <button class="btn small quiet" aria-pressed={on} data-tip="Go straight on to the next one" onClick={() => { setOn(!on); if (!on && over) { const n = step(1); if (n) start(n); } }}>Play on</button>
      <select class="slim" style="width:auto" aria-label="Speed" value={pace} onChange={(e) => setPace(Number(e.currentTarget.value))}><option value={0.5}>Half speed</option><option value={1}>Real speed</option><option value={1.6}>Brisk</option><option value={2.5}>Fast</option><option value={8}>Very fast</option></select>
      <Seg label="View" of={[['2d', '2D'], ['3d', '3D']]} value={wanted ? '3d' : '2d'} onPick={(k) => film(k === '3d' ? cam || 'auto' : '')} />
      {wanted && <select class="slim" style="width:auto" aria-label="Camera" value={cam} onChange={(e) => film(e.currentTarget.value as Camera)}>{CAMERAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
      {!wanted && <button class="btn small quiet" aria-pressed={minds} data-tip="Show what the player on the ball was weighing up" onClick={() => setMinds(!minds)}>Minds</button>}
      {!wanted && <button class="btn small quiet" aria-pressed={shape} data-tip="Outline each side as they stand, without the goalkeeper" onClick={() => setShape(!shape)}>Shape</button>}
      {!wanted && s.whole && <button class="btn small quiet" aria-pressed={warm} data-tip={'Where they spent the match while the ball was in play. Brighter is longer.\nYour outfield players together, or whoever you are following.'} onClick={() => setWarm(!warm)}>Heatmap</button>}
    </>
  );
  return (
    <div class={`film match onair ${cinema ? 'cinema' : ''} ${hush ? 'hush' : ''}`} role="dialog" aria-modal="true" aria-label={s.title} tabIndex={-1} ref={box} onKeyDownCapture={stir}>
      <header class="score">
        <div class="side"><Crest club={of.home} size={40} /><div class="clip">{of.home.name}</div><Reds marks={past} side={0} clock={clock} /></div>
        <div class="now"><b>{sc[0]} - {sc[1]}</b><span>{clockAt(cur, now, of.half)}'</span></div>
        <div class="side r"><Reds marks={past} side={1} clock={clock} /><div class="clip">{of.away.name}</div><Crest club={of.away} size={40} /></div>
      </header>
      <div class={`arena live ${narrow && pane ? 'opened' : ''} ${solid3 ? 'in3d' : ''}`}>
        <div class="main">
          <div class="pitchbox">
            <canvas ref={cv} aria-label="The match from above" onClick={(e) => follow(view.current!.manAt(e.clientX, e.clientY))} style={{ cursor: 'pointer', visibility: wanted && ready ? 'hidden' : 'visible' }} />
            {wanted && <canvas key={match} ref={solid} class="solid" aria-label="The match in 3D" onClick={() => (cinema && playing && awake ? wake(0) : stir())} style={{ visibility: ready ? 'visible' : 'hidden' }} />}
            {narrow && <button class="shut offpitch" aria-label="Close the film" onClick={() => { showing.value = null; }}><Cross /></button>}
            {speedo && wanted && ready && stage.current && <div class="speedo num">{pictures(stage.current.state)}</div>}
            {wanted && !ready && <div class="shoutout"><span class="dots">Opening the stadium</span></div>}
            {again.current && <><div key={again.current.n} class="sweep" aria-hidden="true" style={{ background: of.kits[cur.goals[cur.goals.length - 1]!.side].body }} /><div class="again">Replay</div></>}
            {g && !again.current && <div key={g.t} class={`goalflash ${wanted ? 'low' : ''}`} style={{ '--glow': of.kits[g.side].body }}><b>{g.own ? 'Own goal' : 'Goal'}</b><span>{g.name}, {g.side === 0 ? of.home.name : of.away.name}</span></div>}
            {lit && <div class="cardflashes"><CardFlash key={lit.t + lit.id} m={lit} club={lit.side === 0 ? of.home.name : of.away.name} mine={lit.side === side} low={wanted} /></div>}
            {!g && (cur.caption || (cur.text && now > cur.b - 40)) && <div class="shoutout"><span class="min">{cur.label}'</span>{cur.caption ?? cur.text}</div>}
          </div>
          <div class="scrub" onPointerDown={stir} onPointerUp={stir}>
            {marks.length > 0 && <Timeline marks={marks} a={cur.a} b={cur.b} now={now} clock={clock} colours={[of.kits[0].body, of.kits[1].body]} go={(m) => { again.current = null; t.current = Math.max(cur.a, m.t - RUN_UP); setPlaying(true); beat((n) => n + 1); }} />}
            <input ref={bar} type="range" min={cur.a} max={cur.b} step={0.1} aria-label="Where you are" aria-valuetext={`Minute ${clockAt(cur, now, of.half)}`} onInput={(e) => { again.current = null; t.current = Number(e.currentTarget.value); beat((n) => n + 1); }} />
            <div class="marks" aria-hidden="true">{marks.map((x) => <i key={x.t} style={{ left: `${(100 * (x.t - cur.a)) / len}%`, background: of.kits[x.side].body }} />)}</div>
          </div>
          {narrow ? <nav class="matchbar" aria-label="Film" onClick={stir}>
            <button class="go" onClick={toggle}>{playing ? ICON.pause : over ? ICON.again : ICON.play}<span>{playing ? 'Pause' : over ? 'Again' : 'Play'}</span></button>
            <button disabled={!step(-1)} onClick={() => start(step(-1)!)}>{ICON.back}<span>Previous</span></button>
            <button disabled={!step(1)} onClick={() => start(step(1)!)}>{ICON.next}<span>Next</span></button>
            {([['clips', 'Clips'], ['more', 'More']] as const).map(([k, l]) => <button key={k} aria-pressed={pane === k} onClick={() => setPane(pane === k ? null : k)}>{ICON[k]}<span>{l}</span></button>)}
          </nav> : <div class="controls">
            <button class="btn main" style="min-width:104px" onClick={toggle}>{playing ? 'Pause' : over ? 'Again' : 'Play'}</button>
            {!over && <button class="btn quiet" onClick={() => { again.current = null; t.current = cur.a; setPlaying(true); }}>From the start</button>}
            <button class="btn" disabled={!step(-1)} onClick={() => start(step(-1)!)}>Previous</button>
            <button class="btn" disabled={!step(1)} onClick={() => start(step(1)!)}>Next</button>
            <span class="grow" />
            {settings}
          </div>}
        </div>
        {(!narrow || pane) && <aside>
          {narrow ? <div class="panehead"><h2>{pane === 'more' ? 'More' : 'Clips'}</h2>{picked && <button class="shut" aria-label="Back to the picture" onClick={() => setPane(null)}><Cross /></button>}</div>
            : <div class="row between" style="padding:10px 18px 8px"><b class="small mist">{s.title}</b><button class="btn small" onClick={() => { showing.value = null; }}>Close</button></div>}
          {narrow && pane === 'more' ? <div class="body"><div class="row wrap filmset">{!over && <button class="btn small quiet" onClick={() => { again.current = null; t.current = cur.a; setPlaying(true); }}>From the start</button>}{settings}</div></div> : <>
          {!noted && <div style="padding:0 18px 6px"><Seg label="What to show" of={[...(has.goals ? [['goals', 'Goals'] as [Pick, string]] : []), ['best', 'Best chances'], ...(has.rest ? [['all', 'Every attack'] as [Pick, string]] : [])]} value={pick} onPick={setPick} /></div>}
          <div class="row wrap" style="padding:0 18px 8px">{side !== null && <Seg label="Whose attacks" of={[['both', 'Both sides'], ['us', 'For'], ['them', 'Against']]} value={whose} onPick={setWhose} />}
            <select class="slim grow" style="width:auto;min-width:130px" aria-label="Follow a player" value={man} onChange={(e) => follow(Number(e.currentTarget.value))}><option value={-1}>Follow a player</option>{((side === 1 ? [1, 0] : [0, 1]) as Side[]).map((k) => <optgroup key={k} label={k === 0 ? of.home.name : of.away.name}>{Array.from({ length: 11 }, (_, i) => k * 11 + i).map((i) => { const [num, name] = manAt(cur, now, i); return <option key={i} value={i}>{num} {name}</option>; })}</optgroup>)}</select></div>
          {man >= 0 && <div style="padding:0 18px"><Tabs of={[['clips', 'Clips'], ['mind', `${last(his)}'s choices`]]} value={list} onPick={(k) => setList(k as 'clips' | 'mind')} /></div>}
          <div class="body">
            {man >= 0 && list === 'mind' ? <ul class="clips">
              {choices.map((c, i) => <li key={c.t}><button aria-current={now >= c.t - 1 && now < (choices[i + 1]?.t ?? Infinity) - 1 && now - c.t < 50} onClick={() => { again.current = null; t.current = c.t; setPlaying(false); }}><span class="m">{clockAt(cur, c.t, of.half)}'</span><span class="grow"><b>{c.did[0]!.toUpperCase() + c.did.slice(1)}</b><span class="small mist">{c.over.length ? `Also saw: ${c.over.join(', ')}` : 'Saw nothing else on'}{c.pressed ? '. Under pressure' : ''}</span></span></button></li>)}
              {!choices.length && <li class="empty">{last(his)} did not have the ball here.</li>}
            </ul> : <ul class="clips">
              {s.whole && <li><button aria-current={cur === s.whole} onClick={() => start(s.whole!)}><span class="m" /><span><b>The whole match</b><span class="small mist">Slide to any moment</span></span></button></li>}
              {shown.map((p) => { const end = scoreAt(p, Infinity); const at = p.of ?? s; return <li key={`${at.title}${p.a + p.at}`}><button aria-current={cur === p} onClick={() => start(p)}><span class="m">{p.label}'</span><span class="grow"><b>{headline(p)}{p.goals.length > 0 && <span class="num amber"> {end[0]}-{end[1]}</span>}<span class="mist" style="font-weight:500">, {p.side === 0 ? at.home.short : at.away.short}</span></b>{(p.caption ?? p.text) && <span class="small mist">{p.good !== undefined && <span class={`tag ${p.good ? 'good' : 'bad'}`} style="margin-right:6px">{p.good ? 'Good' : 'Bad'}</span>}{p.caption ?? p.text}</span>}</span></button></li>; })}
              {!shown.length && <li class="empty">{pick === 'goals' ? 'No goals to show.' : 'Nobody came close.'}</li>}
            </ul>}
          </div>
          </>}
        </aside>}
      </div>
    </div>
  );
}

// ── The cupboard ────────────────────────────────────────────────────────────

export const cardTitle = (c: Card): string => `${c.comp}, ${seasonName(c.season)}`;
/** What the viewer needs to know about the match on a card. */
export const about = (c: Card, r: Reel): Occasion => ({ title: cardTitle(c), home: c.home, away: c.away, side: c.side, kits: r.kits, seed: r.seed, half: r.half });
/** The best place to start: the first goal, or failing that whatever there was. */
export const opening = (s: Omit<Showing, 'first'>): Passage => s.passages.find((p) => p.goals.length) ?? s.passages[0] ?? s.whole!;
/** The match in full, if it is the last one played. */
export async function wholeOf(match: string): Promise<Omit<Showing, 'first'> | null> {
  const c = cards.value.find((x) => x.match === match && x.part === 'match');
  if (!c) return null;
  const r = await fetchReel(c).catch(() => null);
  return r?.whole ? { ...about(c, r), passages: r.passages, whole: r.whole, ...(r.passes ? { passes: r.passes } : {}) } : null;
}
/** Get out everything kept from a match, and start with one scene of it. */
export async function watchCard(match: string, from?: { part: Card['part']; n: number }): Promise<void> {
  try {
    const full = await wholeOf(match);
    if (full && !from) { showing.value = { ...full, first: opening(full) }; return; }
    const got = await Promise.all(ours().filter((c) => c.match === match && c.part !== 'match').map(async (c) => ({ c, reel: await fetchReel(c) }))), one = got[0];
    if (!one) throw new Error('There is no film of that match.');
    const passages = got.flatMap((x) => x.reel.passages).sort((a, b) => a.a + a.at - b.a - b.at), first = got.find((x) => x.c.part === from?.part)?.reel.passages[from!.n] ?? passages[0]!;
    // while all of it is still here, open the scene as part of the whole
    const mid = (first.a + first.b) / 2 + first.at, there = full?.passages.find((p) => p.a <= mid && p.b >= mid);
    showing.value = full && there ? { ...full, first: there } : { ...about(one.c, one.reel), passages, first };
  } catch (e) { say((e as Error).message, true); }
}

/** Goes beside one of my results wherever it is listed, when there is something to watch. */
export function WatchIcon({ match }: { match: string }): JSX.Element | null {
  return ours().some((c) => c.match === match) ? <button class="watchit" aria-label="Watch the highlights" data-tip="Watch the highlights" onClick={() => void watchCard(match)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M9.8 7.6v8.8l6.8-4.4z" fill="currentColor" /></svg></button> : null;
}

/** A row of goals to press. */
function Goals({ c, only }: { c: Card; only?: string }): JSX.Element {
  return <span class="row wrap" style="gap:6px">{c.scenes.map((x, n) => (x.goals.length && (!only || x.goals.some((g) => g.id === only && !g.own)) ? <button key={n} class="btn small" data-tip={x.text} onClick={() => void watchCard(c.match, { part: 'goals', n })}>{x.goals.map((g) => `${last(g.name)}${g.own ? ' (og)' : ''}`).join(', ')} <span class="amber num">{x.label}'</span></button> : null))}</span>;
}

/** Every match of mine with something kept from it. */
export function Archive(): JSX.Element {
  const w = W(), all = ours(), seasons = [...new Set(all.map((c) => c.season))].sort((a, b) => b - a), [pick, setPick] = useState<number | null>(null), at = pick ?? seasons[0] ?? w.season;
  const matches = [...new Set(all.filter((c) => c.season === at).map((c) => c.match))].map((m) => all.filter((c) => c.match === m)).sort((a, b) => b[0]!.md - a[0]!.md);
  if (!all.length) return <section class="panel"><p class="empty">Nothing yet. The goals and best chances from every match you manage are kept here.</p></section>;
  return (
    <section class="panel">
      <header><h2>Your matches<Info about="what is kept" text={'Goals, for and against, are kept for good.\nChances are kept until the season ends, and your latest match in full until the next one.'} /></h2>{seasons.length > 1 && <select class="slim" style="width:auto" aria-label="Season" value={at} onChange={(e) => setPick(Number(e.currentTarget.value))}>{seasons.map((s) => <option key={s} value={s}>{seasonName(s)}</option>)}</select>}</header>
      <ul class="list">{matches.map((cs) => { const c = cs[0]!, goals = cs.find((x) => x.part === 'goals'), more = cs.find((x) => x.part === 'chances')?.scenes.length ?? 0; return (
        <li key={c.match} class="filmrow">
          <div><b>{c.home.name} <span class="num">{c.score[0]} - {c.score[1]}</span> {c.away.name}</b><div class="tiny haze">{c.comp}{c.pens ? `, ${c.pens[0]}-${c.pens[1]} on penalties` : ''}{cs.some((x) => x.part === 'match') ? ', kept in full until your next match' : more ? `, ${plural(more, 'chance')} kept` : ''}</div></div>
          {goals ? <Goals c={goals} /> : <span class="small haze">No goals</span>}
          <button class="btn small" onClick={() => void watchCard(c.match)}>Watch</button>
        </li>); })}</ul>
    </section>
  );
}

/** The goals of his that I was there for. */
export function HisGoals({ id }: { id: string }): JSX.Element | null {
  const mine = cards.value.filter((c) => c.part === 'goals' && c.scenes.some((x) => x.goals.some((g) => g.id === id && !g.own)));
  if (!mine.length) return null;
  return <section class="panel"><header><h2>His goals</h2><span class="tiny haze">In your matches</span></header><ul class="list">{mine.slice(0, 40).map((c) => <li key={c.match} class="row between wrap"><span class="small">{c.home.short} {c.score[0]}-{c.score[1]} {c.away.short} <span class="haze">{cardTitle(c)}</span></span><Goals c={c} only={id} /></li>)}</ul></section>;
}

