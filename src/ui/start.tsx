import { useEffect, useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { accept, begin, beginReal, hasWorld, mode, say, W } from './store.ts';
import { owner } from './account.ts';
import { RealFile, realReady } from './realfile.tsx';
import { YearBar } from './lobby.tsx';
import { Info } from './hint.tsx';
import { Crest, money, Seg } from './kit.tsx';
import { FULL, SMALL, type Size } from '../world/season.ts';
import { target } from '../world/world.ts';
import { schoolOf, squadOf } from '../world/brains.ts';
import { title } from '../world/style.ts';
import { onFresh } from './title.tsx';
import { leagues, type Club } from '../world/types.ts';

const seed = (): string => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
const fresh = (size: Size): void => begin(seed(), 'The Gaffer', size);
onFresh(() => fresh(SMALL));
const TEAMS = 'Who you will find when you get there.\nInvented | every career has different players, managers and stories, and finding out who is good is half the job.\nReal | the clubs and players of the 2026/27 season, as good at each thing as they are in life. They grow old and retire like anybody else, and those who come after them are invented.';
const SIZES = { small: SMALL, full: FULL };
const SIZE = 'How many clubs there are in this career. It cannot be changed once you have started.\n32 clubs | sixteen in each division, and 30 league matches a season.\n44 clubs | twenty in the First Division and twenty-four in the Second, as in England. That is 38 league matches or 46, with some in midweek, and a longer cup. The season before you arrive takes about twice as long to finish.';

export function Start(): JSX.Element {
  const w = W();
  const [name, setName] = useState(''), [pick, setPick] = useState<string>(''), [div, setDiv] = useState<0 | 1>(1), [edit, setEdit] = useState(false), [own, setOwn] = useState({ name: '', short: '', a: '#e23b4a', b: '#ffffff' }), [ready, setReady] = useState(false), [coming, setComing] = useState(false), [add, setAdd] = useState(false);
  useEffect(() => { void realReady().then(setReady); }, []);
  const real = !!w?.called, clear = (): void => { setPick(''); setEdit(false); };
  const bring = (): void => { setComing(true); beginReal(seed(), 'The Gaffer').then(clear).catch((e: Error) => say(e.message, true)).finally(() => setComing(false)); };
  const clubs = useMemo(() => (hasWorld() ? w.clubs.filter((c) => c.div === div).sort((a, b) => b.rep - a.rep) : []), [w, div]);
  const c = w.clubs.find((x) => x.id === pick) ?? null;
  const go = (): void => {
    if (!c) return;
    w.manager = name.trim() || 'The Gaffer';
    accept(c.id, edit && own.name.trim().length > 1 ? { name: own.name.trim(), short: (own.short.trim() || own.name.trim().slice(0, 3)).toUpperCase().slice(0, 3), colours: [own.a, own.b] } : undefined);
  };
  return (
    <div class="shell"><main class="page" style="max-width:1180px">
      <div class="row between wrap"><h1>Take a job</h1><button class="btn quiet" onClick={() => { mode.value = 'title'; }}>Back</button></div>
      <p class="note">{real ? 'The clubs and players of 2026/27. What happens to them from here is up to you.' : 'Every world is new: different players, different managers, different stories.'} {real ? `${leagues(w)[1]} clubs` : 'Second division clubs'} are the best place to learn. The money and the expectations are smaller.</p>
      {(ready || owner.value) && <div class="row wrap"><span class="mist">Teams<Info about="real teams" text={TEAMS} /></span><Seg label="Teams" of={[['made', 'Invented'], ['real', coming ? 'Getting them' : 'Real']]} value={real || coming ? 'real' : 'made'} onPick={(k) => { if (coming) return; if (k === 'real') { if (real) return; if (ready) bring(); else setAdd(true); } else if (real) { clear(); fresh(SMALL); } }} />{owner.value && ready && <button class="btn quiet small" onClick={() => setAdd(true)}>Change the file</button>}</div>}
      {add && <RealFile ready={ready} close={() => setAdd(false)} done={(on) => { setAdd(false); setReady(on); if (on) bring(); else if (real) { clear(); fresh(SMALL); } }} />}
      {!real && <div class="row wrap"><span class="mist">League size<Info about="league size" text={SIZE} /></span><Seg label="League size" of={[['small', '32 clubs'], ['full', '44 clubs']]} value={w.clubs.length > 32 ? 'full' : 'small'} onPick={(k) => { if (SIZES[k][0] + SIZES[k][1] !== w.clubs.length) { clear(); fresh(SIZES[k]); } }} /></div>}
      <YearBar />
      <div class="cols two">
        <section class="panel flush"><header style="flex-wrap:wrap"><h2>{leagues(w)[div]}</h2><div class="seg" role="group" aria-label="Division" style="flex-wrap:nowrap"><button aria-pressed={div === 1} onClick={() => setDiv(1)}>{real ? leagues(w)[1] : 'Second'}</button><button aria-pressed={div === 0} onClick={() => setDiv(0)}>{real ? leagues(w)[0] : 'First'}</button></div></header>
          <div class="scroll"><table><thead><tr><th>Club</th><th class="hide-s">The board want</th><th class="r">Squad worth</th><th class="r">Money</th></tr></thead><tbody>{clubs.map((x) => <tr key={x.id} class="press" style={x.id === pick ? 'background:var(--steel);box-shadow:inset 3px 0 0 var(--lamp)' : ''} onClick={() => { setPick(x.id); if (innerWidth < 960) setTimeout(() => document.getElementById('offer')?.scrollIntoView({ behavior: 'smooth' }), 40); }}><td><button class="row" aria-pressed={x.id === pick}><Crest club={x} size={28} /><b>{x.name}</b></button></td><td class="hide-s mist">{target(w, x).text}</td><td class="r">{money(squadOf(w, x).reduce((a, p) => a + p.value, 0))}</td><td class="r">{money(x.cash)}</td></tr>)}</tbody></table></div>
        </section>
        <section id="offer" class="panel lit col" style="position:sticky;top:20px;align-self:start">
          {c ? <Pitch c={c} /> : <p class="empty">Pick a club to see what you would be walking into.</p>}
          {c && <>
            <label class="check"><input type="checkbox" checked={edit} onChange={(e) => { setEdit(e.currentTarget.checked); setOwn({ name: c.name, short: c.short, a: c.colours[0], b: c.colours[1] }); }} /><span>Make it my own club</span></label>
            {edit && <div class="row wrap"><label class="field" style="flex:2 1 160px"><span>Name</span><input type="text" maxLength={24} value={own.name} onInput={(e) => setOwn({ ...own, name: e.currentTarget.value })} /></label><label class="field" style="width:78px"><span>Short</span><input type="text" maxLength={3} value={own.short} onInput={(e) => setOwn({ ...own, short: e.currentTarget.value })} /></label><label class="field"><span>Colours</span><span class="row"><input type="color" value={own.a} onInput={(e) => setOwn({ ...own, a: e.currentTarget.value })} aria-label="First colour" /><input type="color" value={own.b} onInput={(e) => setOwn({ ...own, b: e.currentTarget.value })} aria-label="Second colour" /></span></label></div>}
            <label class="field"><span>Your name</span><input type="text" maxLength={28} placeholder="The Gaffer" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
            <button class="btn main big" onClick={go}>Take charge of {edit && own.name ? own.name : c.name}</button>
          </>}
        </section>
      </div>
    </main></div>
  );
}

function Pitch({ c }: { c: Club }): JSX.Element {
  const w = W(), sq = squadOf(w, c).sort((a, b) => b.value - a.value), star = sq[0]!, kid = sq.find((p) => p.age < 21);
  return (
    <div class="col">
      <div class="row"><Crest club={c} size={56} /><div><h2>{c.name}</h2><div class="mist small">{c.nick}, {c.ground}, {c.seats.toLocaleString('en-GB')} seats</div></div></div>
      <ul class="list">
        <li><b>{target(w, c).text}</b><div class="mist small">is what the board will judge you on.</div></li>
        <li><b>{star.first} {star.last}</b><div class="mist small">{title(star, null)}, {star.age}. The one everybody would like to sign.</div></li>
        {kid && <li><b>{kid.first} {kid.last}</b><div class="mist small">{title(kid, null)}, {kid.age}. The one the academy talks about.</div></li>}
        <li><b>{schoolOf(c).name}</b><div class="mist small">was the last man's way: a side that {schoolOf(c).say}.</div></li>
      </ul>
    </div>
  );
}
