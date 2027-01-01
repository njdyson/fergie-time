import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { Crest, Rate, Tabs } from './kit.tsx';
import { FlowChart, ShotMap, Versus } from './charts.tsx';
import { Info } from './hint.tsx';
import { HisMatch, type Shot, type Whole } from './hismatch.tsx';
import { Comments } from './review.tsx';
import { compName } from '../world/season.ts';
import { Result } from './league.tsx';
import { clubOf } from '../world/brains.ts';
import type { Side } from '../engine/types.ts';
import { TeamMatch } from './matchteam.tsx';
import { MatchTable } from './matchtable.tsx';
import { menOf, type Man } from './matchfigs.ts';
import type { Report } from '../world/report.ts';
import type { Taught } from '../world/learning.ts';
import type { Fixture } from '../world/types.ts';

const TABS: Array<[string, string]> = [['over', 'Overview'], ['team', 'Team'], ['man', 'Player focus'], ['table', 'Player stats']];

export function PostMatch({ f, side, r, taught, done, watch, film }: { f: Fixture; side: Side; r: Report; taught: Taught | null; /** carry on, when the final whistle has only just gone */ done?: () => void; watch: (shot?: Shot) => void; film: () => Promise<Whole | null> }): JSX.Element {
  const w = W(), h = clubOf(w, f.home), a = clubOf(w, f.away), names: [string, string] = [h.name, a.name], [at, setAt] = useState('over'), top = useRef<HTMLDivElement>(null), was = useRef(at);
  const motm = r.lines.find((l) => l.id === r.motm);
  const [who, setWho] = useState(() => [...r.lines].filter((l) => l.side === side && l.mins > 0).sort((p, q) => q.rating - p.rating)[0]!.id), [reel, setReel] = useState<Whole | null | undefined>(undefined);
  useEffect(() => { let here = true; void film().catch(() => null).then((x) => { if (here) setReel(x); }); return () => { here = false; }; }, []);
  const men = useMemo(() => menOf(r, reel?.passes ?? null), [reel, r]), show = (id: string): void => { setWho(id); setAt('man'); };
  // a new tab starts at its beginning, even when you were halfway down the last one
  useLayoutEffect(() => { if (was.current === at) return; was.current = at; const y = top.current!.getBoundingClientRect().top; if (y < 0) window.scrollBy({ top: y, behavior: 'instant' }); }, [at]);
  const [x, y] = [0, 1].map((s) => { const ls = r.lines.filter((l) => l.side === s), t = (k: 'shots' | 'onTarget' | 'passes' | 'passesOk' | 'tacklesOk' | 'fouls' | 'takeOnsOk'): number => ls.reduce((q, l) => q + l.st[k], 0); return { shots: t('shots'), on: t('onTarget'), passes: t('passes'), ok: Math.round((100 * t('passesOk')) / Math.max(1, t('passes'))), tackles: t('tacklesOk'), fouls: t('fouls'), beat: t('takeOnsOk') }; }) as [Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>, Record<'shots' | 'on' | 'passes' | 'ok' | 'tackles' | 'fouls' | 'beat', number>];
  const others = w.fixtures.filter((q) => q.md === f.md && q.id !== f.id && (f.comp === 'cup' || q.comp === f.comp)), scorers = (s: Side): string => r.goals.filter((g) => g.side === s).map((g) => `${g.name} ${g.label}${g.pen ? ' (pen)' : ''}${g.own ? ' (og)' : ''}`).join(', ');
  const body = (
    <>
      <section class="panel lit" style="text-align:center"><p class="mist small" style="margin-bottom:10px">{compName(f)}, {f.gate.toLocaleString('en-GB')} in the ground</p>
        <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:16px;align-items:center"><div class="col" style="align-items:center;gap:6px"><Crest club={h} size={58} /><b class="wide">{h.name}</b><span class="tiny mist">{scorers(0)}</span></div><div><div class="big num" style="font-size:clamp(2.6rem,7vw,4.2rem)">{r.score[0]} - {r.score[1]}</div>{r.pens && <div class="mist small">{r.pens[0]} - {r.pens[1]} on penalties</div>}</div><div class="col" style="align-items:center;gap:6px"><Crest club={a} size={58} /><b class="wide">{a.name}</b><span class="tiny mist">{scorers(1)}</span></div></div>
        <div class="row wrap" style="margin-top:16px;justify-content:center">{done && <button class="btn main big" onClick={done}>Continue</button>}<button class="btn big" onClick={() => watch()}>Watch it back</button></div></section>
      <div ref={top} class="reports"><Tabs of={TABS} value={at} onPick={setAt} /><div class="stack pane" role="tabpanel" aria-label={TABS.find(([k]) => k === at)![1]}>
      {at === 'team' && <TeamMatch r={r} film={reel} men={men} side={side} names={names} open={show} watch={watch} />}
      {at === 'man' && <div class="cols two"><HisMatch r={r} film={reel} men={men} side={side} id={who} pick={setWho} names={names} watch={watch} /><Everybody men={men} side={side} names={names} id={who} pick={setWho} /></div>}
      {at === 'table' && <MatchTable r={r} men={men} side={side} names={names} open={show} />}
      {at === 'over' && <div class="cols two after">
        <div class="stack">
          <section class="panel a-shots"><header><h2>Every shot<Info about="this picture" text="Bigger circles were better chances. Filled with a cross means it went in. Press one to watch it again." /></h2></header><ShotMap r={r} us={side} names={names} watch={watch} /></section>
          <section class="panel a-run"><header><h2>The run of it</h2></header><FlowChart r={r} us={side} names={names} /></section>
          <section class="panel last a-else"><header><h2>Elsewhere</h2></header><div class="small">{others.map((q) => <Result key={q.id} f={q} />)}</div></section>
        </div>
        <div class="stack">
          <Comments r={r} side={side} taught={taught} turn={f.id} />
          <section class="panel a-nums"><header><h2>Numbers</h2></header><div class="row between small" style="margin-bottom:6px"><b class="row" style="gap:7px"><i style="width:10px;height:10px;border-radius:3px;background:var(--home)" />{h.name}</b><b class="row" style="gap:7px">{a.name}<i style="width:10px;height:10px;border-radius:3px;background:var(--away)" /></b></div>
            <Versus a={r.xg[0]} b={r.xg[1]} label="Expected goals" show={(v) => v.toFixed(2)} /><Versus a={x.shots} b={y.shots} label="Shots" /><Versus a={x.on} b={y.on} label="On target" /><Versus a={r.poss[0]} b={r.poss[1]} label="Possession" show={(v) => `${Math.round(v)}%`} /><Versus a={x.passes} b={y.passes} label="Passes" /><Versus a={x.ok} b={y.ok} label="Passes found" show={(v) => `${v}%`} /><Versus a={x.beat} b={y.beat} label="Men beaten" /><Versus a={x.tackles} b={y.tackles} label="Tackles won" /><Versus a={x.fouls} b={y.fouls} label="Fouls" />
            {motm && <p class="small mist" style="margin-top:10px">Best on the pitch: <b style="color:var(--ink)">{motm.name}</b>, {motm.rating.toFixed(1)}.</p>}</section>
        </div>
      </div>}
      </div></div>
      {done && <div class="row end"><button class="btn main big" onClick={done}>Continue</button></div>}
    </>
  );
  // on its own after the whistle, or inside the analysis room later on
  return done ? <main class="page wide-page">{body}</main> : body;
}

/** Both sides to pick from, best first. A phone has the list above the picture instead. */
function Everybody({ men, side, names, id, pick }: { men: Man[]; side: Side; names: [string, string]; id: string; pick: (id: string) => void }): JSX.Element {
  return <section class="panel hide-s"><div class="cols even">{((side === 1 ? [1, 0] : [0, 1]) as Side[]).map((k) => <div key={k} class="pickers"><h3>{names[k]}</h3>{men.filter((m) => m.l.side === k).sort((a, b) => b.l.rating - a.l.rating).map(({ l }) => <button key={l.id} aria-pressed={l.id === id} onClick={() => pick(l.id)}><span>{l.name.replace(/^\S+\s/, '')} <span class="tiny haze">{l.pos}</span></span><Rate v={l.rating} /></button>)}</div>)}</div></section>;
}
