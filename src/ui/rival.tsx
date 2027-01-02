/** The scout's report on the side we play next, on the page. */
import { useMemo } from 'preact/hooks';
import type { JSX } from 'preact';
import { go, W } from './store.ts';
import { PlayerLink, StaffFace } from './kit.tsx';
import { Info } from './hint.tsx';
import { Words } from './words.tsx';
import { onRival } from '../talk/words.ts';
import { beside, PARTS, rivalReport, type Finding, type RivalReport } from '../world/rivals.ts';
import { scoutsOf } from '../world/staff.ts';
import type { Fixture } from '../world/types.ts';

export function useRival(f: Fixture | null): RivalReport | null { const w = W(); return useMemo(() => (f ? rivalReport(w, f) : null), [w, f?.id, w.md, w.season, w.staff?.map((s) => s.id + s.duty).join(), w.numbers?.now.games.length, w.clubs.find((c) => c.id === w.me)?.xi.join()]); }

function Said({ x }: { x: Finding }): JSX.Element { const p = x.who ? W().players[x.who] : undefined; return p ? <><PlayerLink p={p} /> {x.say}</> : <>{x.say}</>; }
const from = (r: RivalReport): string => (!r.seen ? 'He has not seen them play yet' : `From ${r.seen === 1 ? 'their last match' : `their last ${r.seen} matches`}${r.old === r.seen ? ', all last season' : r.old ? `, ${r.old} of them last season` : ''}`);

/** In full, with the figure under everything he says and all he counted underneath. */
export function RivalPanel({ f }: { f: Fixture }): JSX.Element {
  const w = W(), r = useRival(f);
  if (!r) { const any = scoutsOf(w).length > 0; return <section class="panel"><header><h2>Scout report</h2><button class="btn small" onClick={() => go('market', any ? 'scouts' : 'staff')}>{any ? 'Choose a scout for it' : 'Hire a scout'}</button></header><p class="empty">{any ? 'None of your scouts is watching the sides you play next.' : 'You have no scouts, so nobody has been to watch them.'} The figures below are still yours to read.</p></section>; }
  const men = r.found.flatMap((x) => (x.who ? [w.players[x.who]!] : []));
  return (
    <section class="panel"><div class="row top" style="gap:14px"><StaffFace s={r.scout} size={64} /><div class="grow"><h2>Scout report<Info about="this report" text={`What ${r.scout.first} has noticed, and the figure behind it.\nUsually | the average side in their division, or the average man in his position\nHe only brings up what is well away from ordinary and what he has seen enough of. He can still be wrong, so check him against the whole season below.`} /></h2><p class="small mist">{r.scout.first} {r.scout.last}. {from(r)}.</p></div></div>
      {r.found.length ? <><div class="tellings"><Words s={r.scout} x={onRival(w, r)} men={men} plain={null} /></div>
        <div class="cols three rival">{PARTS.map(([k, name]) => { const xs = r.found.filter((x) => x.part === k); return <div key={k}><h3>{name}</h3>{xs.length ? <ul class="list">{xs.map((x) => <li key={x.key}><div><Said x={x} /></div><div class="small mist num">{x.figs.map((g) => <div key={g.name}>{g.name} <b>{g.them}</b>, {beside(g)}</div>)}</div>{x.meets && <div class="small mist">Likely to meet <PlayerLink p={w.players[x.meets]!} /></div>}</li>)}</ul> : <p class="empty">Nothing that stands out.</p>}</div>; })}</div></>
        : <p class="note" style="margin-top:12px">{onRival(w, r).plain[0]}</p>}
      {r.all.length > 0 && <details class="more"><summary>Everything he counted</summary><table class="figs"><thead><tr><th>A match</th><th class="r">Them</th><th class="r">Usually</th></tr></thead><tbody>{r.all.map((t) => <tr key={t.key}><td>{t.name}</td><td class="r"><b>{t.them}</b></td><td class="r haze">{t.usual}</td></tr>)}</tbody></table></details>}
    </section>
  );
}

/** The gist, for the page before a match and the front page. */
export function RivalGist({ f, most, link, not }: { f: Fixture; most: number; link?: boolean; /** somebody the page already points out */ not?: string }): JSX.Element | null {
  const r = useRival(f);
  if (!r) return null;
  // the plainest of each kind first, then whatever else there is room for
  const all = r.found.filter((x) => !x.who || x.who !== not), first = PARTS.flatMap(([k]) => all.find((x) => x.part === k) ?? []), xs = [...first, ...all.filter((x) => !first.includes(x))].slice(0, most);
  return <div class="row top"><StaffFace s={r.scout} size={56} /><div class="grow"><span class="small mist">{r.scout.first} {r.scout.last}, your scout</span>{xs.length ? xs.map((x) => <p key={x.key}><Said x={x} /></p>) : <p>{r.seen ? 'Nothing about them stands out, good or bad.' : 'I have not seen them play yet.'}</p>}
    {link && <button class="btn small" style="margin-top:8px" onClick={() => go('room', 'study')}>{r.seen ? 'Read his report' : 'Study them'}</button>}</div></div>;
}
