import type { JSX } from 'preact';
import { theNorms, W } from './store.ts';
import { BROAD_NOTE, BroadCells, Crest, Face, Glance, money, Num, Pips, PlayerLink, PosTag, status } from './kit.tsx';
import { Info } from './hint.tsx';
import { Result } from './league.tsx';
import { clubOf, schoolOf, squadOf } from '../world/brains.ts';
import { ordinal } from '../world/week.ts';
import { place, seasonName } from '../world/season.ts';
import { ROLES } from '../engine/roles.ts';
import { title } from '../world/style.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

export function ClubSheet({ id }: { id: string }): JSX.Element {
  const w = W(), c = clubOf(w, id), t = c.tactic, nm = theNorms(), sq = squadOf(w, c).sort((a, b) => b.value - a.value);
  const traits: string[] = [], add = (v: number, hi: string, lo: string): void => { if (v > 0.62) traits.push(hi); else if (v < 0.38) traits.push(lo); };
  add(t.press, 'They hunt the ball high up the pitch', 'They stand off and let you have it'); add(t.line, 'Their back line is high, with grass behind it', 'They defend deep'); add(t.direct, 'The ball goes forward early', 'They build patiently from the back'); add(t.width, 'They use the full width', 'They play through the middle'); add(t.tempo, 'They play at speed', 'They slow the game down'); add(t.marking, 'They follow runners man for man', 'They pass runners on');
  const games = w.fixtures.filter((f) => f.score && (f.home === id || f.away === id)).slice(-6).reverse(), seen = games.length > 1;
  return (
    <div class="stack">
      <div class="row" style="gap:18px;margin-top:10px"><Crest club={c} size={84} /><div><h1 style="font-size:1.75rem">{c.name}</h1><p class="mist">{ordinal(place(w, id))} in the {LEAGUE_NAMES[c.div]}. {c.ground}, {c.seats.toLocaleString('en-GB')} seats.</p><div style="margin-top:8px"><Pips form={c.form} /></div></div></div>
      {id !== w.me && <section class="panel lit"><header><h2>{c.boss.name}</h2><span class="small mist">{c.boss.since === w.season ? 'Appointed this season' : `In charge since ${seasonName(c.boss.since)}`}</span></header>
        <p class="note">{schoolOf(c).name}: a side that {schoolOf(c).say}. Usually {t.name}. {c.boss.stubborn > 0.65 ? 'He rarely changes his mind.' : c.boss.stubborn < 0.35 ? 'He will change it if it is not working.' : ''} {c.boss.sly > 0.65 ? 'He does his homework on opponents.' : ''} {c.boss.bold > 0.7 ? 'Expect him to gamble late on.' : ''}</p>
        {seen && traits.length > 0 && <ul class="list" style="margin-top:8px">{traits.map((x) => <li key={x}>{x}</li>)}</ul>}</section>}
      <section class="panel flush"><header><h2>Squad<Info about="this table" text={`Pos | filled in for the side he picked last\n${BROAD_NOTE}`} /></h2></header><div class="scroll"><table><thead><tr><th class="hide-s">No.</th><th>Pos</th><th>Name</th><th class="r">Age</th><th class="r hide-s">Att</th><th class="r hide-s">Pas</th><th class="r hide-s">Def</th><th class="r hide-s">Phy</th><th class="r">Value</th></tr></thead><tbody>{sq.map((p) => { const i = c.xi.indexOf(p.id), s = status(p); return <tr key={p.id}><td class="hide-s"><Num p={p} /></td><td><div class="hide-l" style="width:31px;text-align:center"><Num p={p} /></div><PosTag pos={p.pos[0]!} off={i < 0} /></td><td><span class="row"><Face p={p} size={40} /><span><PlayerLink p={p} full /><div class="tiny haze">{title(p, nm)}{seen && i >= 0 ? `, ${ROLES[t.slots[i]!.role].name.toLowerCase()}` : ''}{s?.tone === 'bad' ? <span class="bad">, {s.text.toLowerCase()}</span> : ''}</div><Glance p={p} cls="hide-l" /></span></span></td><td class="r">{p.age}</td><BroadCells p={p} /><td class="r">{money(p.value)}</td></tr>; })}</tbody></table></div></section>
      {games.length > 0 && <section class="panel"><header><h2>Recent results</h2></header>{games.map((f) => <Result key={f.id} f={f} />)}</section>}
      {(c.history.length > 0 || c.honours.length > 0) && <section class="panel"><header><h2>History</h2></header>{c.honours.length > 0 && <p style="margin-bottom:8px"><b>{c.honours.join(', ')}</b></p>}<ul class="list small">{[...c.history].reverse().slice(0, 10).map((h) => <li key={h.season} class="row between"><span class="mist">{seasonName(h.season)}</span><span>{ordinal(h.pos)}, {LEAGUE_NAMES[h.div]}</span></li>)}</ul></section>}
    </div>
  );
}
