/** What a man's figures say, beside the others who play where he does. Nothing here comes from a rating. */
import { useMemo } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { Info } from './hint.tsx';
import { GN } from './market.tsx';
import { explain, ROUGH } from './explain.ts';
import { columnsFor, peers, placeIn, range } from './figures.tsx';
import { BROAD, FAMILY, FIGS, scoresOf, tallyOf, valueOf, type Broad, type Family, type Scores as Scored } from '../world/numbers.ts';
import { groupOf, type Group } from '../world/style.ts';
import { seasonName } from '../world/season.ts';
import type { Player } from '../world/player.ts';

const ORDER: Record<Group, Family[]> = { GK: ['keep', 'pass'], CB: ['win', 'pass', 'run'], FB: ['win', 'run', 'pass', 'ball'], DM: ['win', 'pass', 'run'], CM: ['pass', 'win', 'run', 'ball'], AM: ['pass', 'ball', 'goal'], W: ['ball', 'goal', 'pass', 'run'], ST: ['goal', 'ball', 'run'] };
const from = (s: Scored): string => `${s.pre ? 'Pre-season friendlies' : seasonName(s.season.season)}, ${s.mins.toLocaleString('en-GB')} minutes`;
const Bar = ({ at, h = 6, mid, dull }: { at: number; h?: number; mid?: boolean; /** too early to lean on */ dull?: boolean }): JSX.Element => <div style={`position:relative;height:${h}px;border-radius:4px;background:var(--seat);margin-top:5px`}><i style={{ position: 'absolute', inset: '0 auto 0 0', width: `${Math.max(2, at * 100)}%`, borderRadius: '4px', background: dull ? 'color-mix(in oklab, var(--haze) 60%, var(--seat))' : 'var(--us)' }} />{mid && <i style={{ position: 'absolute', left: '50%', top: '-2px', bottom: '-2px', width: '2px', background: 'var(--haze)' }} />}</div>;

export function Evidence({ p }: { p: Player }): JSX.Element {
  const w = W(), s = scoresOf(w, p.id), g = s?.g ?? groupOf(p.pos[0]!), t = s && tallyOf(s.season, p.id, g);
  const cols = useMemo(() => (s ? columnsFor(FIGS, peers(w, s.season, { g, div: '', mins: s.pre ? 150 : 450, age: 0, q: '' })) : []), [s, g]);
  if (!s || !t) return <section class="panel"><header><h2>His figures</h2></header><p class="empty">He has not played enough to judge by. Give him a game, or ask the staff.</p></section>;
  return (
    <section class="panel"><header><h2>His figures<Info about="his figures" text={`The number | what he did for every 90 minutes he played, unless it is a percentage or an average\nThe bar | how that compares with other ${GN[g].toLowerCase()} who have played enough. A full bar is the best of them\nA grey bar | mostly luck so far. It could easily look different by the end of the season\nRest on a figure, or tap it, for the range his usual level is probably in.`} /></h2><span class="tiny haze">{from(s)}</span></header>
      <div class="cols even" style="gap:20px 30px">{ORDER[g].map((fam) => <div key={fam}><h3 class="mist" style="margin-bottom:7px">{FAMILY[fam]}</h3>
        {cols.filter((c) => c.f.fam === fam).map((c) => {
          const v = valueOf(c.f, t.n);
          if (v === null || c.sorted.length < 5) return null;
          const r = range(c, t), rough = s.pre || (c.real !== null && c.real < ROUGH);
          const tip = [explain(c.f), `Ahead of ${Math.round(placeIn(c, v) * 100)}% of ${GN[g].toLowerCase()}.`, r && r[0] !== r[1] && `His usual level is probably between ${r[0]} and ${r[1]}.`, rough && (s.pre ? 'Three friendlies say very little.' : 'Mostly luck so far, so do not lean on it.')].filter(Boolean).join('\n');
          return <div key={c.f.key} style="padding:5px 0" data-tip={tip}>
            <div class="row between small"><span>{c.f.name}</span><b class="num nowrap">{c.f.show(v)}</b></div><Bar at={placeIn(c, v)} dull={rough} />
          </div>;
        })}</div>)}</div>
      {s.pre && <p class="tiny haze" style="margin-top:12px">Three friendlies say very little, so treat this as a first look.</p>}
    </section>
  );
}

/** The quick read: the plain average of his places on the figures that say how well he does each thing. */
export function Scores({ p }: { p: Player }): JSX.Element {
  const s = scoresOf(W(), p.id);
  if (!s) return <section class="panel"><header><h2>At a glance</h2></header><p class="empty">He has not played enough here for anybody to say.</p></section>;
  return (
    <section class="panel"><header><h2>At a glance<Info about="these scores" text={`Averages of his match figures, where 50 is ordinary for ${GN[s.g].toLowerCase()}.\nA strong side flatters him, and an average hides what he is good and bad at. That is in Figures.`} /></h2><span class="tiny haze">{from(s)}</span></header>
      <div class="cols even" style="gap:14px 30px">{(Object.keys(BROAD) as Broad[]).filter((k) => s.at[k] !== undefined).map((k) => <div key={k}><div class="row between"><span>{BROAD[k].name}</span><b class="num">{s.at[k]}</b></div><Bar at={s.at[k]! / 100} h={8} mid /></div>)}</div>
      {s.pre && <p class="tiny haze" style="margin-top:12px">Three friendlies can easily mislead.</p>}
    </section>
  );
}
