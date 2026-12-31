import { useMemo, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { begin, hasWorld, mode, preseason, takeJob, W, say } from './store.ts';
import { Crest, money } from './kit.tsx';
import { target } from '../world/world.ts';
import { levelOf, schoolOf, squadOf } from '../world/brains.ts';
import { guess } from '../world/player.ts';
import { title } from '../world/style.ts';
import { onFresh } from './title.tsx';
import type { Club } from '../world/types.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

onFresh(() => begin(`${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`, 'The Gaffer'));

export function Start(): JSX.Element {
  const w = W();
  const [name, setName] = useState(''), [pick, setPick] = useState<string>(''), [div, setDiv] = useState<0 | 1>(1), [edit, setEdit] = useState(false), [own, setOwn] = useState({ name: '', short: '', a: '#e23b4a', b: '#ffffff' }), [busy, setBusy] = useState(false);
  const clubs = useMemo(() => (hasWorld() ? w.clubs.filter((c) => c.div === div).sort((a, b) => b.rep - a.rep) : []), [w, div]);
  const c = w.clubs.find((x) => x.id === pick) ?? null;
  const go = async (): Promise<void> => {
    if (!c) return;
    setBusy(true);
    w.manager = name.trim() || 'The Gaffer';
    const r = edit && own.name.trim().length > 1 ? { name: own.name.trim(), short: (own.short.trim() || own.name.trim().slice(0, 3)).toUpperCase().slice(0, 3), colours: [own.a, own.b] as [string, string] } : undefined;
    try { await takeJob(c.id, r); } catch (e) { say((e as Error).message, true); setBusy(false); }
  };
  const ps = preseason.value;
  return (
    <div class="shell"><main class="page" style="max-width:1180px">
      <div class="row between wrap"><h1>Take a job</h1><button class="btn quiet" onClick={() => { mode.value = 'title'; }}>Back</button></div>
      <p class="note">Every world is new: different players, different managers, different stories. Second division clubs are the best place to learn. The money and the expectations are smaller.</p>
      <div class="cols two">
        <section class="panel flush"><header><h2>{LEAGUE_NAMES[div]}</h2><div class="seg" role="group" aria-label="Division"><button aria-pressed={div === 1} onClick={() => setDiv(1)}>Second</button><button aria-pressed={div === 0} onClick={() => setDiv(0)}>First</button></div></header>
          <div class="scroll"><table><thead><tr><th>Club</th><th class="hide-s">The board want</th><th class="r">Squad</th><th class="r">Money</th></tr></thead><tbody>{clubs.map((x) => <tr key={x.id} class="press" style={x.id === pick ? 'background:var(--steel);box-shadow:inset 3px 0 0 var(--lamp)' : ''} onClick={() => { setPick(x.id); if (innerWidth < 960) setTimeout(() => document.getElementById('offer')?.scrollIntoView({ behavior: 'smooth' }), 40); }}><td><button class="row" aria-pressed={x.id === pick}><Crest club={x} size={28} /><b>{x.name}</b></button></td><td class="hide-s mist">{target(w, x).text}</td><td class="r">{Math.round(levelOf(w, x) * 100)}</td><td class="r">{money(x.cash)}</td></tr>)}</tbody></table></div>
        </section>
        <section id="offer" class="panel lit col" style="position:sticky;top:20px">
          {c ? <Pitch c={c} /> : <p class="empty">Pick a club to see what you would be walking into.</p>}
          {c && <>
            <label class="check"><input type="checkbox" checked={edit} onChange={(e) => { setEdit(e.currentTarget.checked); setOwn({ name: c.name, short: c.short, a: c.colours[0], b: c.colours[1] }); }} /><span>Make it my own club</span></label>
            {edit && <div class="row wrap"><label class="field" style="flex:2 1 160px"><span>Name</span><input type="text" maxLength={24} value={own.name} onInput={(e) => setOwn({ ...own, name: e.currentTarget.value })} /></label><label class="field" style="width:78px"><span>Short</span><input type="text" maxLength={3} value={own.short} onInput={(e) => setOwn({ ...own, short: e.currentTarget.value })} /></label><label class="field"><span>Colours</span><span class="row"><input type="color" value={own.a} onInput={(e) => setOwn({ ...own, a: e.currentTarget.value })} aria-label="First colour" /><input type="color" value={own.b} onInput={(e) => setOwn({ ...own, b: e.currentTarget.value })} aria-label="Second colour" /></span></label></div>}
            <label class="field"><span>Your name</span><input type="text" maxLength={28} placeholder="The Gaffer" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
            <button class="btn main big" disabled={busy} onClick={() => void go()}>{busy ? (ps ? `Finishing pre-season, ${ps.done} of ${ps.of}` : 'One moment') : `Take charge of ${edit && own.name ? own.name : c.name}`}</button>
          </>}
          {ps && !busy && <p class="tiny haze">Pre-season friendlies are being played while you choose ({ps.done} of {ps.of}).</p>}
        </section>
      </div>
    </main></div>
  );
}

function Pitch({ c }: { c: Club }): JSX.Element {
  const w = W(), sq = squadOf(w, c).sort((a, b) => guess(b, 'level').mid - guess(a, 'level').mid), star = sq[0]!, kid = sq.filter((p) => p.age < 21).sort((a, b) => guess(b, 'ceiling').mid - guess(a, 'ceiling').mid)[0];
  return (
    <div class="col">
      <div class="row"><Crest club={c} size={56} /><div><h2>{c.name}</h2><div class="mist small">{c.nick}, {c.ground}, {c.seats.toLocaleString('en-GB')} seats</div></div></div>
      <ul class="list">
        <li><b>{target(w, c).text}</b><div class="mist small">is what the board will judge you on.</div></li>
        <li><b>{star.first} {star.last}</b><div class="mist small">{title(star, null)}, {star.age}. The best player at the club.</div></li>
        {kid && <li><b>{kid.first} {kid.last}</b><div class="mist small">{title(kid, null)}, {kid.age}. The one the academy talks about.</div></li>}
        <li><b>{schoolOf(c).name}</b><div class="mist small">was the last man's way: a side that {schoolOf(c).say}.</div></li>
      </ul>
    </div>
  );
}
