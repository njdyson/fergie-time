/** The club's money: how we stand, where it comes from and goes, and what results are worth. To look at, not to run. */
import type { ComponentChildren, JSX } from 'preact';
import { me, W } from './store.ts';
import { ClubLink, money } from './kit.tsx';
import { useTip } from './charts.tsx';
import { Info } from './hint.tsx';
import { clubOf, squadOf } from '../world/brains.ts';
import { crowdAt, cupLeft, cupPrize, earned, homeOf, leaguePrize, outlook, playerWages, pullOf, result, seasonPay, spent, takeFrom, ticket, type Outlook } from '../world/money.ts';
import { ordinal } from '../world/week.ts';
import { FULL } from '../world/boardroom.ts';
import { cupRound, dateOf, early, FINAL, sizeOf, weeksIn } from '../world/season.ts';
import { staffWages } from '../world/staff.ts';
import { LEAGUE_NAMES, type Books, type Club, type Fixture, type World } from '../world/types.ts';

const n0 = (v: number): string => Math.round(v).toLocaleString('en-GB');
const signed = (v: number): string => (Math.abs(v) < 0.5 ? '£0' : `${v > 0 ? '+' : ''}${money(v)}`);
/** What the board put up with before they hold it against the manager: see `boardMood` in week.ts. */
const LIMIT = -3000;

/** One plain sentence on whether we can go on like this. */
export function verdict(o: Outlook): { text: string; tone: 'good' | 'amber' | 'bad' } {
  const r = result(o.books), share = r / Math.max(1, earned(o.books));
  if (o.cash < LIMIT) return { tone: 'bad', text: `We are on course to be ${money(-o.cash)} overdrawn. The board will not put up with more than ${money(-LIMIT)}.` };
  if (o.cash < 0) return { tone: 'bad', text: 'We are on course to run out of money before the season is over.' };
  if (share > 0.03) return { tone: 'good', text: `We live within our means, with about ${money(r)} a season to spare.` };
  if (share > -0.03) return { tone: 'good', text: 'We just about pay our way. Money for players has to come from sales, prizes and what is in the bank.' };
  return { tone: 'amber', text: `We spend about ${money(-r)} a season more than we earn. ${o.cash > -2 * r ? 'The bank can take it for now.' : 'The bank cannot take that for long.'}` };
}

export function MoneyPanel({ more }: { more: () => void }): JSX.Element {
  const w = W(), c = me(), b = c.books, o = outlook(w), v = verdict(o), most = Math.max(1, earned(b), spent(b), b.bought, b.sold);
  const rows: Array<[string, number]> = [['Earned', earned(b)], ['Spent on running', -spent(b)], ['Players sold', b.sold], ['Players bought', -b.bought]];
  return (
    <section class="panel"><header><h2>Money this season</h2><b class="num">{money(c.cash)} in the bank</b></header>
      <div class="col" style="gap:8px">{rows.map(([n, x]) => <div key={n} style="display:grid;grid-template-columns:132px 1fr 76px;gap:12px;align-items:center" class="num"><span class="mist">{n}</span><span style="height:10px;position:relative"><i style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: '0 4px 4px 0', width: `${(100 * Math.abs(x)) / most}%`, background: x >= 0 ? 'var(--us)' : 'var(--them)' }} /></span><b style="text-align:right">{money(x)}</b></div>)}</div>
      <p class="small" style="margin-top:12px">{v.text}</p>
      <div class="row between wrap" style="margin-top:12px"><span class="small mist">About {money(o.cash)} in the bank by the summer. Wages are {money(playerWages(w, c) + staffWages(w))} a week.</span><button class="btn small" onClick={more}>See the accounts</button></div>
    </section>
  );
}

export function Accounts(): JSX.Element {
  const w = W(), c = me(), o = outlook(w), v = verdict(o), r = result(o.books), pence = (b: Books): number => (100 * (b.wages + b.staff)) / Math.max(1, earned(b));
  const others = w.clubs.filter((x) => x.div === c.div && x.id !== c.id && earned(x.books) > 0), usual = others.length && w.md >= 4 ? others.reduce((s, x) => s + pence(x.books), 0) / others.length : null;
  const squad = squadOf(w, c).reduce((s, p) => s + p.value, 0);
  return (
    <>
      <section class="panel lit"><header><h2>How we stand</h2></header>
        <p style={{ maxWidth: '68ch', color: v.tone === 'good' ? undefined : v.tone === 'amber' ? 'var(--amber)' : 'var(--bad)' }}>{v.text}</p>
        <div class="tiles" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
          <Tile n={money(c.cash)} l="In the bank" />
          <Tile n={money(o.cash)} l="By the summer" tip={`If nobody else comes or goes, we win no more cup ties, and we finish ${o.asked ? `where the board asked, ${ordinal(o.at)}` : `where we are now, ${ordinal(o.at)}`}.`} />
          <Tile n={signed(r)} l="Profit or loss this season" tip="What we should earn over the whole season, less what it costs to run the club. Buying and selling players is left out." />
          <Tile n={`${Math.round(pence(o.books))}p`} l="Of every £1 goes on wages" tip={`Players and staff, over the whole season. They cost ${money(playerWages(w, c) + staffWages(w))} a week at the moment.${usual ? ` So far the other clubs in the ${LEAGUE_NAMES[c.div]} are spending ${Math.round(usual)}p, before prize money.` : ''}`} />
        </div>
      </section>
      <div class="cols two">
        <div class="stack"><Ledger o={o} /></div>
        <div class="stack"><Balance o={o} /><Worth squad={squad} /></div>
      </div>
      <div class="cols even"><Crowds /><Stakes /></div>
    </>
  );
}
const Tile = ({ n, l, tip }: { n: string; l: string; tip?: string }): JSX.Element => <div class="tile"><b class="num" style="display:block;font-size:1.55rem;line-height:1.2">{n}</b><span class="small mist">{l}{tip && <Info about={l.toLowerCase()} text={tip} />}</span></div>;

// ── Profit and loss ─────────────────────────────────────────────────────────

function Ledger({ o }: { o: Outlook }): JSX.Element {
  const c = me(), all: Books[] = [c.books, o.books, ...(c.lastBooks ? [c.lastBooks] : [])];
  const row = (l: string, f: (b: Books) => number, tip?: string): JSX.Element => <tr key={l}><td class="mist">{l}{tip && <Info about={l.toLowerCase()} text={tip} />}</td>{all.map((b, i) => { const x = f(b); return <td key={i} class="r num">{Math.abs(x) < 0.5 ? <span class="haze">-</span> : money(x)}</td>; })}</tr>;
  const sum = (l: string, f: (b: Books) => number, colour = false): JSX.Element => <tr key={l} class="sum"><td><b>{l}</b></td>{all.map((b, i) => { const x = f(b); return <td key={i} class="r num"><b style={{ color: !colour || Math.abs(x) < 0.5 ? undefined : x > 0 ? 'var(--good)' : 'var(--bad)' }}>{colour ? signed(x) : money(x)}</b></td>; })}</tr>;
  return (
    <section class="panel flush ledger"><header><h2>Profit and loss<Info about="profit and loss" text={`So far | what has come in and gone out since the first match\nFull season | so far, and what should follow if nobody else comes or goes, we win no more cup ties and we finish ${ordinal(o.at)}${c.lastBooks ? '\nLast season | the whole of it' : ''}`} /></h2></header>
      <div class="scroll"><table><thead><tr><th>In</th><th class="r">So far</th><th class="r">Full season</th>{c.lastBooks && <th class="r">Last season</th>}</tr></thead><tbody>
        {row('League gates', (b) => b.gate)}{row('Television', (b) => b.tv, 'Paid by the week. First division clubs get more, and so do bigger names.')}{row('Sponsors', (b) => b.sponsors, 'Shirts, boards and hospitality. It grows with the name of the club, and that grows with where you finish.')}
        {row('Cup', (b) => b.prize + b.cupGate, 'Prize money, and half the gate from every tie, home or away.')}{row('League prize', (b) => b.league, 'Paid in the summer, by where we finish.')}{sum('Earned', earned)}
      </tbody><thead><tr><th colSpan={all.length + 1}>Out</th></tr></thead><tbody>
        {row('Player wages', (b) => -b.wages)}{row('Staff wages', (b) => -b.staff)}{row('Running the club', (b) => -b.upkeep, 'The ground, the academy, travel, and everybody who is not a player or a coach. A big ground costs far more than a small one, and the First Division asks for more of everything.')}{row('Fees and pay-offs', (b) => b.other, 'What it cost to bring in staff, and to end contracts early.')}{sum('Spent', (b) => -spent(b))}
      </tbody><tbody>{sum('Profit or loss', result, true)}</tbody><thead><tr><th colSpan={all.length + 1}>Players</th></tr></thead><tbody>
        {row('Sold', (b) => b.sold)}{row('Bought', (b) => -b.bought)}{sum('Change in the bank', (b) => result(b) + b.sold - b.bought, true)}
      </tbody></table></div>
    </section>
  );
}

// ── The bank, and what else we have ─────────────────────────────────────────

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
function Balance({ o }: { o: Outlook }): JSX.Element {
  const w = W(), c = me(), { tip, show, hide, box } = useTip(), n = w.calendar.length, end = w.calendar[n - 1]!.day + 7, day = (md: number): number => w.calendar[md]?.day ?? end;
  const been = [...(w.balance ?? []).filter((x) => x.md < w.md).map((x) => ({ d: day(x.md), cash: x.cash })), { d: day(w.md), cash: c.cash }], last = been[been.length - 1]!, ahead = w.md < n;
  const all = [...been.map((x) => x.cash), ...(ahead ? [o.cash] : []), 0], lo = Math.min(...all), hi = Math.max(...all, lo + 1), X = (d: number): number => (100 * d) / end, Y = (v: number): number => 94 - (88 * (v - lo)) / (hi - lo);
  const line = been.map((p, i) => `${i ? 'L' : 'M'}${X(p.d)} ${Y(p.cash)}`).join('');
  return (
    <section class="panel"><header><h2>In the bank<Info about="this chart" text="What we have had after each match. The dashed line is where we are heading." /></h2><b class="num">{money(c.cash)}</b></header>
      <div ref={box} style="position:relative;height:230px">
        <svg viewBox="0 0 100 100" width="100%" height="230" preserveAspectRatio="none" role="img" aria-label={`From ${money(been[0]!.cash)} to ${money(c.cash)}${ahead ? `, heading for ${money(o.cash)}` : ''}`} style="overflow:visible">
          <path d={`M0 ${Y(0)}H100`} stroke="var(--seat-2)" stroke-width="1" vector-effect="non-scaling-stroke" />
          <path d={`${line}L${X(last.d)} ${Y(0)}L${X(been[0]!.d)} ${Y(0)}Z`} fill="var(--us)" opacity="0.14" />
          <path d={line} fill="none" stroke="var(--us)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          {ahead && <path d={`M${X(last.d)} ${Y(last.cash)}L100 ${Y(o.cash)}`} fill="none" stroke="var(--us)" stroke-width="2" stroke-dasharray="4 5" vector-effect="non-scaling-stroke" />}
          {been.map((p, i) => { const a = i ? (X(been[i - 1]!.d) + X(p.d)) / 2 : X(p.d) - 1, b = i < been.length - 1 ? (X(p.d) + X(been[i + 1]!.d)) / 2 : X(p.d) + 1, say = `${DAY.format(dateOf(w.season, p.d))}: ${money(p.cash)}`; return <rect key={i} x={a} y="0" width={b - a} height="100" fill="transparent" onMouseMove={(e) => show(e, say)} onMouseLeave={hide} />; })}
        </svg>
        <Dot x={X(last.d)} y={Y(last.cash)} />{ahead && <Dot x={100} y={Y(o.cash)} open />}
        {tip}
      </div>
      <div class="row between small mist" style="margin-top:8px"><span>{DAY.format(dateOf(w.season, 0))}</span><span>{ahead ? `About ${money(o.cash)} by the summer` : 'The summer'}</span></div>
    </section>
  );
}
const Dot = ({ x, y, open }: { x: number; y: number; open?: boolean }): JSX.Element => <i style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: '10px', height: '10px', margin: '-5px 0 0 -5px', borderRadius: '50%', background: open ? 'var(--stand)' : 'var(--us)', border: `2px solid ${open ? 'var(--us)' : 'var(--stand)'}`, pointerEvents: 'none' }} />;

function Worth({ squad }: { squad: number }): JSX.Element {
  const w = W(), c = me(), worth = (x: Club): number => squadOf(w, x).reduce((s, p) => s + p.value, 0), at = w.clubs.filter((x) => x.div === c.div && x.id !== c.id && worth(x) > squad).length + 1;
  const going = squadOf(w, c).filter((p) => p.contract <= 1).sort((a, b) => b.value - a.value), top = [...squadOf(w, c)].sort((a, b) => b.value - a.value).slice(0, 3);
  return (
    <section class="panel"><header><h2>What the club has<Info about="what the club has" text="What the players would fetch on an ordinary day, and the money in the bank. The ground is not for sale." /></h2><b class="num">{money(c.cash + squad)}</b></header>
      <ul class="list"><Line l="In the bank" v={money(c.cash)} /><Line l="The squad" s={`${ordinal(at)} most valuable in the ${LEAGUE_NAMES[c.div]}`} v={money(squad)} /><Line l="Our three dearest players" s={top.map((p) => p.last).join(', ')} v={money(top.reduce((s, p) => s + p.value, 0))} />{going.length > 0 && <Line l="Could leave for nothing this summer" s={`${going.slice(0, 4).map((p) => p.last).join(', ')}${going.length > 4 ? ` and ${going.length - 4} more` : ''}`} v={money(going.reduce((s, p) => s + p.value, 0))} />}</ul>
    </section>
  );
}
const Line = ({ l, s, v }: { l: ComponentChildren; s?: string | null; v: string }): JSX.Element => <li class="row between" style="gap:14px"><span><span>{l}</span>{s && <div class="small mist">{s}</div>}</span><b class="num nowrap">{v}</b></li>;

// ── Crowds ──────────────────────────────────────────────────────────────────

function Crowds(): JSX.Element {
  const w = W(), c = me(), { tip, show, hide, box } = useTip(), home = w.fixtures.filter((f) => f.home === c.id && !(f.comp === 'cup' && f.round === FINAL)).sort((a, b) => a.md - b.md), been = home.filter((f) => f.score), next = home.find((f) => !f.score);
  const mean = been.reduce((s, f) => s + f.gate, 0) / Math.max(1, been.length);
  return (
    <section class="panel"><header><h2>Crowds<Info about="crowds" text={'Recent results | the last five count, and it is the quickest way to fill the ground\nWhere we are in the table | counts for more as the season goes on\nThe visitors | big clubs bring people in\nThe cup | early rounds draw fewer, late ones more\nTicket prices | when they go up, a few people stay away'} /></h2></header>
      {been.length ? <>
        <p><b class="num">{n0(mean)}</b> <span class="mist">on average, {Math.round((100 * mean) / c.seats)}% full. A usual gate brings in {money(takeFrom(c, mean))}.</span></p>
        <div ref={box} style="position:relative;margin-top:14px"><div style="display:flex;gap:2px;align-items:flex-end;height:96px;border-bottom:1px solid var(--seat-2)" role="list" aria-label="Every home crowd this season">
          {been.map((f) => { const o = clubOf(w, f.away), say = `${o.name}, ${f.score![0]}-${f.score![1]}: ${n0(f.gate)} came`; return <span key={f.id} role="listitem" tabIndex={0} aria-label={say} onMouseMove={(e) => show(e, say)} onFocus={(e) => show(e, say)} onMouseLeave={hide} onBlur={hide} style="flex:1 1 0;max-width:34px;height:100%;display:flex;align-items:flex-end"><i style={{ display: 'block', width: '100%', height: `${(100 * f.gate) / c.seats}%`, borderRadius: '4px 4px 0 0', background: 'var(--us)' }} /></span>; })}
        </div>{tip}</div>
      </> : <p class="mist">Nobody has been through the gates yet this season.</p>}
      {next && <Next w={w} c={c} f={next} />}
      <Ground w={w} c={c} />
    </section>
  );
}
function Next({ w, c, f }: { w: World; c: Club; f: Fixture }): JSX.Element {
  const p = pullOf(w, f), fans = homeOf(c).fans, bits = ([['Recent results', p.form], ['Our place in the table', p.table], ['Who is visiting', p.visitors], ['The cup', p.cup], ['Dearer tickets', -0.3 * (homeOf(c).price - 1)]] as Array<[string, number]>).filter(([, v]) => Math.abs(v * fans) >= 50);
  return <div style="margin-top:16px"><p>Next at home: <ClubLink c={clubOf(w, f.away)} />. <span class="mist">About <b class="num" style="color:var(--ink)">{n0(Math.round(crowdAt(w, f) / 100) * 100)}</b> should come.</span></p>
    <ul class="list" style="margin-top:4px">{bits.map(([l, v]) => <Line key={l} l={<span class="mist">{l}</span>} v={`${v > 0 ? '+' : '-'}${n0(Math.round(Math.abs(v * fans) / 50) * 50)}`} />)}</ul></div>;
}
/** What the board have done with the ground. He hears about it, and has no say. */
const GROUND = `The board decide these in the summer\nMore seats | when a season of league matches is ${Math.round(100 * FULL)}% full or more and the crowds are growing, though not two summers running. They pay for it themselves\nTicket prices | go up with promotion, and after a good season in front of big crowds. They come down after relegation, or when too many seats are empty`;
const POUNDS = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
function Ground({ w, c }: { w: World; c: Club }): JSX.Element {
  const h = homeOf(c), now = ticket(c);
  return <div style="margin-top:16px"><h3>The ground<Info about="the ground and ticket prices" text={GROUND} /></h3><ul class="list" style="margin-top:4px">
    <Line l="Seats" s={h.built === w.season ? `${n0(h.last!)} added in the summer` : h.built !== undefined ? `${n0(h.added)} added over the years` : undefined} v={n0(c.seats)} />
    <Line l="Average ticket" s={h.moved === w.season && h.was ? `${now > h.was ? 'Up' : 'Down'} from ${POUNDS.format(h.was * 1000)} last season` : undefined} v={POUNDS.format(now * 1000)} />
  </ul></div>;
}

// ── What results are worth ──────────────────────────────────────────────────

function Stakes(): JSX.Element {
  const w = W(), c = me(), o = outlook(w), still = w.cupIn.includes(c.id) ? w.calendar.slice(w.md).find((d) => d.kind === 'cup' && (d.round >= 0 || early(w.clubs).includes(c.id))) : undefined, left = still ? cupLeft(still.round) : 0, cup = c.books.prize + c.books.cupGate;
  // up, and safe with a place to spare; or down, and straight back among the front runners
  const other = (1 - c.div) as 0 | 1, size = sizeOf(w.clubs), n = size[c.div], then = other ? 3 : size[0] - 3, weeks = weeksIn(w.calendar), move = seasonPay(other, c.rep + (c.div ? 0.04 : -0.04), c.seats, homeOf(c).added, weeks) + leaguePrize(other, then, size[other]) - seasonPay(c.div, c.rep, c.seats, homeOf(c).added, weeks) - leaguePrize(c.div, o.at, n), full = takeFrom(c, c.seats);
  return (
    <section class="panel"><header><h2>What results are worth</h2></header>
      <ul class="list">
        <Line l="Each place in the table" s={`${ordinal(o.at)} pays ${money(leaguePrize(c.div, o.at, n))}, and 1st pays ${money(leaguePrize(c.div, 1, n))}`} v={money(leaguePrize(c.div, 1, n) - leaguePrize(c.div, 2, n))} />
        {still ? <Line l="Winning the next cup tie" s={`${cupRound(still.round)}. Win the cup from here and it is ${money(left)}, plus half of every gate`} v={money(cupPrize(still.round))} /> : <Line l="The cup" s="We are out of it. This is what the run brought in" v={money(cup)} />}
        <Line l="A full house" s="Every seat sold, for one match" v={money(full)} />
        <Line l="Winning five in a row" s="More through the gate at each home match than after five defeats" v={money(takeFrom(c, 0.16 * 1.4 * homeOf(c).fans))} />
        <Line l={c.div ? 'Going up' : 'Going down'} s={c.div ? `A season in the First Division from television, sponsors and prizes, even finishing ${ordinal(then)}, after the higher running costs` : 'A season in the Second Division from television, sponsors and prizes, even finishing 3rd, after the lower running costs'} v={signed(move)} />
      </ul>
    </section>
  );
}
