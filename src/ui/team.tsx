import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { act, me, openPlayer, say, tab, theNorms, W } from './store.ts';
import { Face, guess, Level, Meter, money, PlayerLink, PosTag, promise, Rate, Seg, SKILL_NAME, status, Tabs, useSort, type Sorter } from './kit.tsx';
import { Board, Levers, moveSlot, RolePick } from './tactics.tsx';
import { available, bestRole, pickBench, pickEleven, squadOf, useIn } from '../world/brains.ts';
import { Ground, Partner } from './ground.tsx';
import { assistantOf } from '../world/staff.ts';
import { fitFor, FORMATIONS, makeTactic } from '../engine/roles.ts';
import { SCHOOLS } from '../world/clubs.ts';
import { DRILL_NAMES, seasonTotal } from '../world/week.ts';
import { asSeen, keySkills, type Player } from '../world/player.ts';
import { title } from '../world/style.ts';
import type { Drill } from '../world/types.ts';
import type { SkillKey, Tactic } from '../engine/types.ts';
import { HABITS } from '../engine/types.ts';

export function Team(): JSX.Element {
  const t = tab.value.team ?? 'side';
  return (
    <>
      <h1>{t === 'side' ? 'Team' : t === 'squad' ? 'Squad' : 'Training'}</h1>
      <Tabs of={[['side', 'Selection and tactics'], ['squad', 'Squad'], ['train', 'Training']]} value={t} onPick={(k) => { tab.value = { ...tab.value, team: k }; }} />
      {t === 'side' ? <Side /> : t === 'squad' ? <Squad /> : <Training />}
    </>
  );
}

const trouble = (p: Player, pos: Tactic['slots'][number]['pos']): string | null => (!available(p) ? status(p)!.text : p.energy < 0.6 ? 'Very tired' : fitFor(p.pos, pos) < 0.5 ? 'Out of position' : null);

function Side(): JSX.Element {
  const w = W(), c = me(), t = c.tactic, [sel, setSel] = useState<string | null>(null), [ball, setBall] = useState(true), [pane, setPane] = useState<'plan' | 'man'>('plan');
  const men = c.xi.map((id) => w.players[id] ?? null), si = sel ? c.xi.indexOf(sel) : -1, sp = sel ? w.players[sel] ?? null : null;
  const others = squadOf(w, c).filter((p) => !c.xi.includes(p.id)), bench = c.bench.map((id) => w.players[id]!).filter(Boolean), rest = others.filter((p) => !c.bench.includes(p.id)).sort((a, b) => useIn(asSeen(b), b.pos[0]!) - useIn(asSeen(a), a.pos[0]!));
  const set = (f: (t: Tactic) => void): void => { act((x) => { f(x.clubs.find((k) => k.id === x.me)!.tactic); }); };
  const swap = (a: string, b: string): void => act(() => {
    const ia = c.xi.indexOf(a), ib = c.xi.indexOf(b), ba = c.bench.indexOf(a), bb = c.bench.indexOf(b);
    if (ia >= 0) c.xi[ia] = b; if (ib >= 0) c.xi[ib] = a;
    if (ba >= 0) c.bench[ba] = b; if (bb >= 0) c.bench[bb] = a;
    c.bench = c.bench.filter((id, i) => !c.xi.includes(id) && c.bench.indexOf(id) === i);
    for (const [id, i] of [[b, ia], [a, ib]] as const) if (i >= 0 && !c.tactic.slots[i]!.role) c.tactic.slots[i]!.role = bestRole(asSeen(w.players[id]!), c.tactic.slots[i]!.pos);
  });
  const pick = (id: string): void => { if (sel && sel !== id) { const both = !c.xi.includes(sel) && !c.xi.includes(id); if (!both) { swap(sel, id); setSel(null); return; } } setSel(sel === id ? null : id); if (sel !== id) setPane('man'); };
  const form = (f: string): void => act(() => { const old = c.tactic; c.tactic = { ...makeTactic(f), mentality: old.mentality, line: old.line, press: old.press, counterPress: old.counterPress, width: old.width, tempo: old.tempo, direct: old.direct, compact: old.compact, marking: old.marking, focus: old.focus, corners: old.corners, offsideTrap: old.offsideTrap, wasteTime: old.wasteTime }; const ids = pickEleven(c.xi.map((id) => w.players[id]!).filter(Boolean).map(asSeen), c.tactic.slots); c.xi = ids.length === 11 ? ids : c.xi; c.tactic.slots.forEach((s, i) => { const p = w.players[c.xi[i]!]; if (p) s.role = bestRole(asSeen(p), s.pos); }); });
  const auto = (): void => { act(() => { c.xi = pickEleven(squadOf(w, c).map(asSeen), c.tactic.slots); c.bench = pickBench(squadOf(w, c).map(asSeen), c.xi); c.tactic.slots.forEach((s, i) => { s.role = bestRole(asSeen(w.players[c.xi[i]!]!), s.pos); }); }); say(`${assistantOf(w).name} has picked the strongest side available.`); };
  const Row = ({ p }: { p: Player }): JSX.Element => { const s = status(p), fit = si >= 0 ? fitFor(p.pos, t.slots[si]!.pos) : 0; return <li><button class="row" style={`width:100%;padding:3px 6px;margin:0 -6px;border-radius:4px;${sel === p.id ? 'background:var(--seat)' : ''}`} onClick={() => pick(p.id)} aria-pressed={sel === p.id}><Face p={p} size={36} /><PosTag pos={p.pos[0]!} off={si >= 0 && fit < 0.6} /><span class="grow clip"><b style="font-weight:620">{p.last}</b></span>{s && <span class={`tag ${s.tone}`}>{s.text}</span>}<span style="width:38px"><Meter v={p.energy} label="Energy" /></span><Level p={p} /></button></li>; };
  return (
    <div class="cols side">
      <section class="panel lit col">
        <div class="row between wrap"><label class="row"><span class="mist small">Shape</span><select class="slim" value={FORMATIONS[t.name] ? t.name : ''} onChange={(e) => { if (e.currentTarget.value) form(e.currentTarget.value); }}>{!FORMATIONS[t.name] && <option value="">{t.name}, your own</option>}{Object.keys(FORMATIONS).map((f) => <option key={f}>{f}</option>)}</select></label>
          <Seg label="Show the shape" of={[['on', 'With the ball'], ['off', 'Without it']]} value={ball ? 'on' : 'off'} onPick={(k) => setBall(k === 'on')} /></div>
        <Board t={t} men={men} club={c} ball={ball} sel={sel} onPick={(id) => pick(id)} bad={(p, i) => trouble(p, t.slots[i]!.pos)}
          onMove={(i, x, y) => { const err = act(() => moveSlot(c.tactic, i, x, y, men[i] ?? undefined)); if (err) say(err, true); }} onSwap={(a, b) => { if (men[a] && men[b]) swap(men[a]!.id, men[b]!.id); }} />
        <p class="tiny haze">Drag a man to change the shape, or on to a team-mate to swap them. White lines join players who know each other's game.</p>
      </section>
      <section class="panel">
        <header><h2>Bench</h2><button class="btn small" onClick={auto}>Pick for me</button></header>
        <p class="small mist" style="margin-bottom:4px">{sel ? `Choose who takes ${sp?.last}'s place, or press him again to cancel.` : 'Press one man, then another, to swap them.'}</p>
        <ul class="list" style="--pad:4px">{bench.map((p) => <Row key={p.id} p={p} />)}</ul>
        {rest.length > 0 && <><h3 class="mist" style="margin:14px 0 2px">Left out</h3><ul class="list">{rest.map((p) => <Row key={p.id} p={p} />)}</ul></>}
      </section>
      <section class="panel">
        <header><Seg label="Panel" of={[['plan', 'How we play'], ['man', 'The player']]} value={pane} onPick={setPane} /></header>
        {pane === 'plan' ? <>
          <label class="field" style="margin-bottom:6px"><span>Start from a style</span><select value="" onChange={(e) => { const k = e.currentTarget.value; if (k) { set((x) => { Object.assign(x, { mentality: 0.5, line: 0.5, press: 0.5, counterPress: 0.5, width: 0.5, tempo: 0.5, direct: 0.5, compact: 0.5, marking: 0.5, focus: 'mixed' }, SCHOOLS[k]!.t); }); say(`${SCHOOLS[k]!.name}: a side that ${SCHOOLS[k]!.say}.`); } e.currentTarget.value = ''; }}><option value="">Choose one, then make it yours</option>{Object.entries(SCHOOLS).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}</select></label>
          <Levers t={t} set={set} />
        </> : sp ? <div class="col">
          <div class="row"><Face p={sp} size={84} /><div class="grow"><b class="wide">{sp.first} {sp.last}</b><div class="small mist">{title(sp, theNorms())}, {sp.age}</div><div class="small mist">{sp.pos.join(', ')}</div></div><button class="btn small" onClick={() => openPlayer(sp.id)}>Profile</button></div>
          {si >= 0 ? <><h3>What he is asked to do at {t.slots[si]!.pos}</h3><RolePick p={sp} slot={t.slots[si]!} set={(r) => set((x) => { x.slots[si]!.role = r; })} /></> : <p class="note small">He is not in the eleven. Press the man he should replace.</p>}
        </div> : <p class="empty">Press a player to see what he can do in his position.</p>}
      </section>
    </div>
  );
}

const avg = (p: Player): number => (p.form.length ? p.form.reduce((a, b) => a + b, 0) / p.form.length : 0);
function Squad(): JSX.Element {
  const w = W(), c = me(), sq = squadOf(w, c), nm = theNorms(), order = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'];
  const cols: Sorter<Player>[] = [
    { key: 'pos', label: 'Pos', get: (p) => 20 - order.indexOf(p.pos[0]!) }, { key: 'name', label: 'Name', get: (p) => p.last }, { key: 'age', label: 'Age', r: true, get: (p) => p.age }, { key: 'level', label: 'Level', r: true, get: (p) => guess(p, 'level').mid },
    { key: 'energy', label: 'Energy', hide: true, get: (p) => p.energy }, { key: 'form', label: 'Form', r: true, get: avg }, { key: 'apps', label: 'Apps', r: true, hide: true, get: (p) => seasonTotal(p, w.season).apps }, { key: 'goals', label: 'Goals', r: true, hide: true, get: (p) => seasonTotal(p, w.season).goals }, { key: 'assists', label: 'Assists', r: true, hide: true, get: (p) => seasonTotal(p, w.season).assists },
    { key: 'content', label: 'Mood', hide: true, get: (p) => p.content }, { key: 'wage', label: 'Wage', r: true, hide: true, get: (p) => p.wage }, { key: 'contract', label: 'Contract', r: true, hide: true, get: (p) => p.contract }, { key: 'value', label: 'Value', r: true, get: (p) => p.value },
  ];
  const { rows, head } = useSort(sq, cols, 'pos');
  return (
    <section class="panel flush"><div class="scroll"><table><thead><tr>{cols.map(head)}</tr></thead><tbody>{rows.map((p) => { const s = status(p), t = seasonTotal(p, w.season); return (
      <tr key={p.id} class="press" onClick={() => openPlayer(p.id)}><td><PosTag pos={p.pos[0]!} /></td><td><span class="row"><Face p={p} size={44} /><span style="min-width:0"><PlayerLink p={p} full /><div class="tiny haze">{title(p, nm)}{s ? <span class={s.tone === 'bad' ? 'bad' : 'amber'}>, {s.text.toLowerCase()}</span> : ''}{p.listed ? ', for sale' : ''}</div></span></span></td><td class="r">{p.age}</td><td class="r"><Level p={p} /></td><td class="hide-s" style="width:74px"><Meter v={p.energy} label="Energy" /></td><td class="r"><Rate v={avg(p)} /></td><td class="r hide-s">{t.apps}</td><td class="r hide-s">{t.goals}</td><td class="r hide-s">{t.assists}</td><td class="hide-s small mist">{p.unhappy ? <span class="bad">Wants away</span> : p.content > 0.7 ? 'Happy' : p.content > 0.4 ? 'Fine' : p.content > 0.2 ? 'Restless' : 'Fed up'}</td><td class="r hide-s">{money(p.wage)}</td><td class="r hide-s">{p.contract <= 1 ? <span class="amber">This summer</span> : `${p.contract} yrs`}</td><td class="r">{money(p.value)}</td></tr>); })}</tbody></table></div></section>
  );
}

export const HABIT_ASK: Array<[number, 1 | -1, string]> = [
  [0, 1, 'Keep it simple'], [1, 1, 'Look long earlier'], [1, -1, 'Stop hitting it long'], [2, 1, 'Look for the killer pass'], [2, -1, 'Stop forcing the killer pass'], [3, 1, 'Switch the play more'], [4, 1, 'Cross more often'], [4, -1, 'Cross less'],
  [5, 1, 'Carry the ball forward'], [5, -1, 'Release it instead of carrying'], [6, 1, 'Take your man on'], [6, -1, 'Stop taking men on'], [7, 1, 'Shoot when you get in the box'], [8, 1, 'Shoot from distance'], [8, -1, 'Stop shooting from distance'], [10, 1, 'Run in behind'], [10, -1, 'Stay in front of the defence'], [11, 1, 'Come short for it'], [11, -1, 'Stay high'],
];
export const habitAsk = (h: number, d: number): string => HABIT_ASK.find((x) => x[0] === h && x[1] === d)?.[2] ?? HABITS[h]!;

function Training(): JSX.Element {
  const w = W(), sq = squadOf(w, me()).sort((a, b) => a.age - b.age);
  const grow = (p: Player): Array<[SkillKey, number]> => (Object.entries(p.growth) as Array<[SkillKey, number]>).filter((x) => Math.abs(x[1]) > 0.008).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  return (
    <>
      <section class="panel lit"><header><h2>What the squad works on</h2></header>
        <div class="cols" style="grid-template-columns:repeat(auto-fill,minmax(235px,1fr));gap:10px">{(Object.keys(DRILL_NAMES) as Drill[]).map((k) => <button key={k} class="btn" aria-pressed={w.drill === k} style="display:block;text-align:left;white-space:normal;height:100%;padding:11px 13px" onClick={() => act((x) => { x.drill = k; })}>{DRILL_NAMES[k][0]}<br /><span class="small mist" style="font-weight:450">{DRILL_NAMES[k][1]}</span></button>)}</div>
      </section>
      <Ground />
      <section class="panel flush"><header><div><h2>One to one</h2><p class="small mist">Extra work on one skill, a team-mate to train with, and one habit to encourage or break. A man learns most from something he can only just do, and from a better man he gets on with.</p></div></header>
        <div class="scroll"><table><thead><tr><th>Player</th><th class="r">Age</th><th class="hide-s">What the coaches say</th><th>Extra work on</th><th>Trains with</th><th>Habit to work on</th><th>This season</th></tr></thead><tbody>{sq.map((p) => <tr key={p.id}>
          <td><span class="row"><Face p={p} size={36} /><span><PlayerLink p={p} /><div class="tiny haze">{p.pos[0]}</div></span></span></td><td class="r">{p.age}</td><td class="hide-s small mist">{promise(p)}</td>
          <td><select class="slim" style="min-width:128px" aria-label={`Extra work for ${p.last}`} value={p.focus ?? ''} onChange={(e) => { const v = e.currentTarget.value; act(() => { p.focus = (v || null) as Player['focus']; }); }}><option value="">Nothing extra</option><option value="rest">Lighter load</option>{keySkills(p.pos[0]!).map((k) => <option key={k} value={k}>{SKILL_NAME[k]}</option>)}</select></td>
          <td><Partner p={p} slim /></td>
          <td><select class="slim" style="min-width:150px" aria-label={`Habit for ${p.last}`} value={p.coach ? `${p.coach.habit}|${p.coach.dir}` : ''} onChange={(e) => { const v = e.currentTarget.value; act(() => { const [h, d] = v.split('|'); p.coach = v ? { habit: Number(h), dir: Number(d) as 1 | -1 } : null; }); }}><option value="">Let him play</option>{p.pos[0] !== 'GK' && HABIT_ASK.map(([h, d, s]) => <option key={`${h}${d}`} value={`${h}|${d}`}>{s}</option>)}</select></td>
          <td class="small nowrap">{grow(p).length ? grow(p).map(([k, v]) => <div key={k} class={v > 0 ? 'good' : 'bad'}>{v > 0 ? '▴' : '▾'} {SKILL_NAME[k]}</div>) : <span class="haze">No change yet</span>}</td></tr>)}</tbody></table></div>
      </section>
    </>
  );
}
