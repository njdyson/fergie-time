/** What a scout has been told to look for, in plain words, and the way to send him. */
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { W } from './store.ts';
import { list, money, plural } from './kit.tsx';
import { Info } from './hint.tsx';
import { readBrief, type Limits, type Reading } from '../world/brief.ts';
import { nationName } from '../world/names.ts';
import { cheapFor, field, jobsOf, modestFor, wanted } from '../world/scouting.ts';
import { LOOKS } from '../world/seen.ts';
import { LEAGUE_NAMES } from '../world/types.ts';

export const limitWords = (l: Limits): Array<[keyof Limits, string]> => ([
  ['maxAge', l.maxAge && `${l.maxAge} or younger`], ['minAge', l.minAge && `${l.minAge} or older`], ['fee', l.fee !== undefined && `up to ${money(l.fee)}`], ['wage', l.wage !== undefined && `wants up to ${money(l.wage)} a week`],
  ['tall', l.tall && `${l.tall.toFixed(2)}m or taller`], ['small', l.small && `${l.small.toFixed(2)}m or shorter`], ['nations', l.nations?.length && `from ${l.nations.map(nationName).join(' or ')}`], ['foot', l.foot && (l.foot > 0 ? 'right footed' : 'left footed')], ['free', l.free && 'without a club'], ['sale', l.sale && 'could be available'],
  ['ends', l.ends && 'contract nearly up'], ['cheap', l.cheap && `cheap for us, up to ${money(cheapFor(W()))}`], ['modest', l.modest && `wants up to ${money(modestFor(W()))} a week, like most of our men`], ['both', l.both && 'good with both feet'],
  ['better', l.better && 'better than our man'], ['league', l.league && (l.league === 'ours' ? 'plays in our division' : `plays in the ${LEAGUE_NAMES[l.league === 'top' ? 0 : 1]}`)], ['value', l.value && 'good value'],
] as Array<[keyof Limits, string | false | undefined]>).filter((x): x is [keyof Limits, string] => !!x[1]);

/** What he is going to look for, as he would say it. */
function plainWords(r: Reading): string {
  const job = wanted(r), must = limitWords(r.limits).filter((x) => x[0] !== 'value').map((x) => x[1]);
  return `So ${/^[aeiou]/.test(job) ? 'an' : 'a'} ${job}${must.length ? `: ${list(must)}` : ''}. ${r.assumed ? 'You did not say what he should be good at, so I would judge him on' : 'I would judge him on'} ${jobsOf(r).map((j, _, all) => `${list(j.want.map((k) => LOOKS[k].noun))}${all.length > 1 ? ` as a ${wanted(j)}` : ''}`).join(', and on ')}.${r.limits.value ? ' Good value counts in his favour.' : ''}`;
}
/** The button that sends him. `told`: he has said it back himself, so it need not be spelled out again. */
export function Ready({ r, told, out = false, busy, send }: { r: Reading; told: boolean; /** he is looking already, for somebody else */ out?: boolean; busy: boolean; send: () => void }): JSX.Element {
  const n = r.group ? field(W(), r).length : 0;
  return (
    <div class="col" style="gap:10px">
      {!told && <div class="says" style="margin-top:0" role="status"><p>{r.group ? plainWords(r) : 'Which position do you mean?'}</p>{r.cannot.length > 0 && <p class="amber">I can't judge {r.cannot.join('; or ')}.</p>}{r.lost.length > 0 && <p class="amber">I did not follow {r.lost.map((x) => `"${x}"`).join(', ')}.</p>}</div>}
      {r.group && <div class="row wrap between"><span class="small mist" role="status">{n ? `${plural(n, 'player')} would come, can be afforded and could do a job at our level.` : 'Nobody we could get fits that. Ask for a little less.'}{told && <Info about="what he is looking for" text={plainWords(r)} />}</span>
        <button class="btn main small" disabled={busy || !n} onClick={send}>{out ? 'Change his search' : 'Send him looking'}</button></div>}
    </div>
  );
}

export const TRY = ['A full back who can get up and down the line quickly all game and not tire', 'A tall centre half who is good in the air, under £2m', 'A young winger who beats his man and makes chances'];
/** Without a key, or when nobody answers, he picks out the words he knows. */
export function PlainBrief({ first = '', send }: { first?: string; send: (r: Reading) => void }): JSX.Element {
  const [text, setText] = useState(first), r = text.trim().length > 2 ? readBrief(text) : null;
  return (
    <div class="col" style="gap:12px">
      <label class="field"><span>Who do we need?<Info about="telling him this way" text="He only picks out the words he knows. With a key of your own you can talk it through with him." /></span><textarea rows={3} maxLength={400} value={text} placeholder={TRY[0]} onInput={(e) => setText(e.currentTarget.value)} /></label>
      {r ? <Ready r={r} told={false} busy={false} send={() => send(r)} /> : <div class="col" style="gap:8px;align-items:flex-start">{TRY.map((t) => <button key={t} class="btn small" style="white-space:normal;text-align:left" onClick={() => setText(t)}>{t}</button>)}</div>}
    </div>
  );
}
