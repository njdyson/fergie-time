/**
 * The assistant on the match just played.
 *
 * Like his advice it comes in two halves, kept apart so that something cleverer
 * could do the talking one day. `notice` reads the report and settles what is
 * worth saying: each fact has to clear a bar, and carries the figures it rests
 * on. `put` turns those facts into his words and adds nothing of its own. If
 * nothing clears the bar he says less. He never quotes the figures himself;
 * those are for a manager who wants to check him.
 *
 * Players are written {id}, so that a screen can turn them into links.
 */
import type { Habit, Side } from '../engine/types.ts';
import type { Taught } from '../world/learning.ts';
import type { Line, Report } from '../world/report.ts';
import type { Manner, Staff } from '../world/staff.ts';

/** How it went, how the chances came, who did what, and what to watch from here. */
export type Part = 'match' | 'chances' | 'men' | 'next';
export interface Fact {
  part: Part;
  /** what he noticed: a line in SAY */
  key: string;
  /** what about it, for facts that need a reason or a kind: a line in WHY, or a habit */
  why?: string;
  /** the player it is about, and the other one if there are two */
  p?: string; q?: string;
  n?: number;
  /** a heading and the figures, for the manager who wants to check */
  about: string; figure: string;
}
export interface Remark { text: string; about: string; figure: string }

// ── What there is to say ────────────────────────────────────────────────────

export type Kind = 'romp' | 'win' | 'stolen' | 'shootWin' | 'even' | 'dropped' | 'saved' | 'close' | 'clinical' | 'robbed' | 'beaten' | 'shootLoss';
/** What kind of result it was, going by the score and what the chances were worth. */
export function kindOf(r: Report, us: Side): Kind {
  const it = (1 - us) as Side, d = r.score[us] - r.score[it], x = r.xg[us] - r.xg[it];
  if (r.pens) return r.pens[us] > r.pens[it] ? 'shootWin' : 'shootLoss';
  if (d > 0) return x < -0.5 ? 'stolen' : x > 0.5 && d > 1 ? 'romp' : 'win';
  if (d === 0) return Math.abs(x) < 0.4 ? 'even' : x > 0 ? 'dropped' : 'saved';
  return x > 0.5 ? 'robbed' : d < -1 && x > -0.5 ? 'clinical' : x < -1 || d < -2 ? 'beaten' : 'close';
}
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sum = <T>(xs: T[], f: (x: T) => number): number => xs.reduce((a, x) => a + f(x), 0);
const f2 = (v: number): string => v.toFixed(2);
const count = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`;
/** Below this at the end a man is spent. About one in ten who finish a match. */
const EMPTY = 0.42;
/** How lopsided the balance of threat has to be, over a half, before anybody would call it. */
const TILT = 0.035;

/** The best thing about his match, and what shows it. */
function praise({ st: s, pos }: Line): [string, string, number?] | null {
  if (s.goals >= 3) return ['hatTrick', count(s.goals, 'goal')];
  if (s.goals && s.assists) return ['both', `${count(s.goals, 'goal')}, ${count(s.assists, 'assist')}`];
  if (s.goals === 2) return ['brace', `${count(s.goals, 'goal')} from ${count(s.shots, 'shot')}`];
  if (pos === 'GK') return s.saves >= 4 ? ['saves', count(s.saves, 'save')] : null;
  if (s.assists >= 2) return ['assists', count(s.assists, 'assist'), s.assists];
  if (s.keyPasses >= 3) return ['maker', `made ${count(s.keyPasses, 'chance')}`];
  if (s.takeOnsOk >= 4 && s.takeOnsOk > s.takeOns * 0.5) return ['runner', `went past his man ${s.takeOnsOk} times in ${s.takeOns}`];
  if (s.goals) return ['goal', `${count(s.goals, 'goal')} from ${count(s.shots, 'shot')}`];
  if (s.tacklesOk + s.interceptions >= 7) return ['winner', `won ${count(s.tacklesOk, 'tackle')}, cut out ${count(s.interceptions, 'pass').replace(/passs$/, 'passes')}`];
  if (s.assists) return ['assist', count(s.assists, 'assist')];
  if (s.passes >= 40 && s.passesOk / s.passes > 0.9) return ['tidy', `${s.passesOk} of ${s.passes} passes`];
  return null;
}
/** The same for a man who did not have his day. */
function blame({ st: s, pos, red }: Line): [string, string] | null {
  if (red) return ['off', 'sent off'];
  if (s.ownGoals) return ['ownGoal', count(s.ownGoals, 'own goal')];
  if (!s.goals && s.xg >= 0.6) return ['wasteful', `no goals from ${count(s.shots, 'shot')}, worth ${f2(s.xg)}`];
  if (pos !== 'GK' && s.passes >= 15 && s.passesOk / s.passes < 0.7) return ['sloppy', `${s.passesOk} of ${s.passes} passes`];
  if (s.takeOns >= 4 && s.takeOnsOk <= s.takeOns * 0.25) return ['stopped', `went past his man ${s.takeOnsOk} times in ${s.takeOns}`];
  if (s.lost >= 12 && s.lost / Math.max(1, s.touches) > 0.25) return ['loose', `lost it ${s.lost} times in ${s.touches} touches`];
  if (s.fouls >= 4) return ['late', count(s.fouls, 'foul')];
  return null;
}

/** Everything he would bring up, in the order he would bring it up. */
export function notice(r: Report, us: Side, taught: Taught | null): Fact[] {
  const it = (1 - us) as Side, ours = r.score[us], theirs = r.score[it], won = r.pens ? r.pens[us] > r.pens[it] : ours > theirs, lost = r.pens ? !won : ours < theirs;
  const mine = r.lines.filter((l) => l.side === us && l.mins > 0), them = r.lines.filter((l) => l.side === it && l.mins > 0);
  const shots = r.shots.filter((x) => x.side === us), against = r.shots.filter((x) => x.side === it), named = (id: string): string => `{${id}}`;

  // ── how it went
  const opening: Fact = { part: 'match', key: kindOf(r, us), about: 'The chances', figure: `worth ${f2(r.xg[us])} goals to us and ${f2(r.xg[it])} to them, from ${count(shots.length, 'shot')} and ${against.length}` };
  const story: Fact[] = [], tell = (key: string, about: string, figure: string, more: Partial<Fact> = {}): void => { story.push({ part: 'match', key, about, figure, ...more }); };
  const red = r.moments.find((m) => m.kind === 'red' && m.min <= 80);
  if (red) tell(red.side === us ? 'ourRed' : 'theirRed', 'The red card', `${red.label} minutes`, { p: red.id });
  let lead = 0, most = 0, least = 0;
  const steps = r.goals.map((g) => { const was = lead; lead += g.side === us ? 1 : -1; most = Math.max(most, lead); least = Math.min(least, lead); return { g, was, now: lead }; });
  // the goal that made it a win, a draw or a defeat, if it came late and stood
  const turn = steps.filter((x) => Math.sign(x.was) !== Math.sign(x.now)).pop();
  if (turn && turn.g.min >= 85) {
    const { g } = turn, good = g.side === us;
    tell(g.own ? (good ? 'lateGift' : 'lateOwn') : good ? (lead ? 'lateWin' : 'lateLevel') : lead ? 'lateLoss' : 'lateSlip', 'The late goal', `${g.label} minutes`, good && !g.own ? { p: g.id } : {});
  } else if (least < 0 && !lost) tell(least < -1 ? 'wayBack' : won ? 'cameBackWon' : 'cameBack', 'Behind at worst', `${-least} down`, { n: -least });
  else if (most > 0 && !won) tell(most > 1 ? 'threwAway' : 'letSlip', 'Ahead at best', `${most} up`, { n: most });
  // two in a hurry, whichever way it went, counted the way the clock shows it
  const clock = (g: { label: string }): number => g.label.split('+').reduce((x, y) => x + Number(y), 0);
  for (const side of lost ? [it] : won ? [us] : [it, us]) {
    const gs = r.goals.filter((g) => g.side === side), i = gs.findIndex((g, k) => k > 0 && g.t - gs[k - 1]!.t <= 4800);
    if (i > 0) { const a = gs[i - 1]!, b = gs[i]!; tell(side === us ? 'quickOurs' : 'quickTheirs', 'Two quick goals', `minutes ${a.label} and ${b.label}`, { n: Math.max(1, clock(b) - clock(a)) }); break; }
  }
  const mark = 45 + r.added[0], [a, b] = [r.flow.slice(0, mark), r.flow.slice(mark)].map((x) => mean(x) * (us === 0 ? 1 : -1)) as [number, number], worth = (xs: typeof shots, second: boolean): string => f2(sum(xs.filter((x) => (x.min > 45) === second), (x) => x.xg));
  const tilt = Math.min(Math.abs(a), Math.abs(b)) < TILT ? null : a > 0 ? (b > 0 ? 'onTop' : 'faded') : b > 0 ? 'grew' : 'pinned';
  if (tilt) tell(tilt, 'Before and after half-time', `chances worth ${worth(shots, false)} to ${worth(against, false)}, then ${worth(shots, true)} to ${worth(against, true)}`);

  // ── how the chances came: one thing at each end
  const how: Fact[] = [], add = (key: string, about: string, figure: string, more: Partial<Fact> = {}): void => { how.push({ part: 'chances', key, about, figure, ...more }); };
  const on = sum(mine, (l) => l.st.onTarget), far = shots.filter((x) => x.how === 'far').length, headers = sum(against.filter((x) => x.how === 'header'), (x) => x.xg), keeper = them.filter((l) => l.pos === 'GK').sort((x, y) => y.st.saves - x.st.saves)[0];
  if (shots.length >= 8 && far / shots.length >= 0.35) add('tooFar', 'Shots from outside the box', `${far} of ${shots.length}`);
  else if (shots.length >= 10 && on / shots.length < 0.25) add('offTarget', 'Our shots on target', `${on} of ${shots.length}`);
  else if (keeper && keeper.st.saves >= 6 && ours <= 2) add('theirKeeper', 'Their keeper', count(keeper.st.saves, 'save'), { p: keeper.id });
  else if (ours - r.xg[us] > 1.1) add('finishedWell', 'Our finishing', `${count(ours, 'goal')} from chances worth ${f2(r.xg[us])}`);
  else if (r.xg[us] < 0.7) add('madeLittle', 'What we made', `worth ${f2(r.xg[us])} goals`);
  if (r.xg[it] > 0.8 && headers / r.xg[it] >= 0.4) add('inTheAir', 'Their headers', `worth ${f2(headers)} of ${f2(r.xg[it])}`);
  else if (r.xg[it] < 0.7) add('gaveLittle', 'What they made', `worth ${f2(r.xg[it])} goals`);
  else if (theirs - r.xg[it] > 1.1) add('theyFinished', 'Their finishing', `${count(theirs, 'goal')} from chances worth ${f2(r.xg[it])}`);

  // ── who did what
  const men: Fact[] = [], ranked = [...mine].sort((x, y) => y.rating - x.rating), told = new Set(red ? [red.id] : []);
  const man = (key: string, l: Line, [why, figure, n]: [string, string, number?]): void => { told.add(l.id); men.push({ part: 'men', key, why, p: l.id, about: named(l.id), figure: `${figure}. Rated ${l.rating.toFixed(1)}`, ...(n ? { n } : {}) }); };
  const good = ranked.filter((l) => l.rating >= 7).flatMap((l) => { const p = praise(l); return p ? [{ l, p }] : []; }), best = good[0], also = good.find((x) => x !== best && x.l.rating >= 7.4 && x.p[0] !== best?.p[0]);
  if (best) man(best.l === ranked[0] ? 'best' : 'pleased', best.l, best.p);
  if (also) man('also', also.l, also.p);
  const bad = ranked.reverse().filter((l) => l.mins >= 40 && l.rating < 6.2 && !told.has(l.id)).flatMap((l) => { const p = blame(l); return p ? [{ l, p }] : []; })[0];
  if (bad) man(won ? 'poorButWon' : 'poor', bad.l, bad.p);
  const harm = (l: Line): number => l.st.goals * 2 + l.st.xg + l.st.xa, pest = [...them].sort((x, y) => harm(y) - harm(x))[0];
  if (pest && (pest.st.goals >= 2 || pest.st.xg + pest.st.xa >= 0.9)) men.push({ part: 'men', key: pest.st.goals >= 2 ? 'punished' : 'worry', p: pest.id, about: named(pest.id), figure: `${count(pest.st.goals, 'goal')}, ${count(pest.st.shots, 'shot')} worth ${f2(pest.st.xg)}, made ${count(pest.st.keyPasses, 'chance')}` });

  // ── from here
  const next: Fact[] = [], duel = taught?.duels.find((x) => x.hard) ?? taught?.duels[0];
  if (duel) next.push({ part: 'next', key: duel.hard ? 'hardTime' : 'measure', p: duel.id, q: duel.foe, about: named(duel.id), figure: `it will stay with him when he meets {${duel.foe}} again` });
  for (const h of taught?.habits.filter((x) => x.id !== duel?.id).slice(0, 2) ?? []) next.push({ part: 'next', key: h.more ? 'more' : 'less', why: h.habit, p: h.id, about: named(h.id), figure: `will do it a little ${h.more ? 'more' : 'less'} often from now on` });
  const spent = mine.filter((l) => !l.off && !l.red && l.legs && l.legs.e1 < EMPTY).sort((x, y) => x.legs!.e1 - y.legs!.e1).slice(0, 2);
  if (spent.length) next.push({ part: 'next', key: spent.length > 1 ? 'spentTwo' : 'spent', p: spent[0]!.id, ...(spent[1] ? { q: spent[1].id } : {}), about: 'Left in the legs', figure: spent.map((l) => `{${l.id}} ${Math.round(l.legs!.e1 * 100)}%`).join(', ') });
  return [opening, ...story.slice(0, 2), ...how, ...men, ...next];
}

// ── How he puts it ──────────────────────────────────────────────────────────

const OPEN: Record<Kind, Record<Manner, string[]>> = {
  romp: { warm: ['That was a joy to watch, gaffer. They earned every bit of it.'], blunt: ['Comfortable. It should have been, and it was.'], dry: ['I kept waiting for something to complain about.'], keen: ['What a performance! I could watch that again right now!'] },
  win: { warm: ['A good win, gaffer. The lads should be proud of that.', 'Well done, gaffer. We did what we had to do.'], blunt: ['We won it. That is the job.', 'A win is a win. Bank it and move on.'], dry: ['A win. I shall try to look pleased.', 'We won, and nobody can say we did not work for it.'], keen: ['Get in! That is what it is all about!', 'I loved that, gaffer! A proper win!'] },
  stolen: { warm: ['I will take it, gaffer, but they had the better chances and we both know it.'], blunt: ['We got away with one. They had the better chances.'], dry: ['I would leave quickly, before somebody asks for it back. They had the better chances.'], keen: ['How did we win that? They had the better chances, and who cares!'] },
  shootWin: { warm: ['My heart, gaffer. But they held their nerve when it counted.'], blunt: ['Through on penalties. It still counts.'], dry: ['Penalties. I aged about a year, but we are through.'], keen: ['Penalties! I could not look, and then I could not stop shouting!'] },
  even: { warm: ['A fair result, gaffer. There was nothing between the two of us.'], blunt: ['A draw. Neither side did enough to win it.'], dry: ['A point each, and nobody can complain. I tried.'], keen: ['So close to being ours! But a draw is fair, if I am honest.'] },
  dropped: { warm: ['I feel for them. We made enough to win that.'], blunt: ['Should have won it. We had the better chances.'], dry: ['We made enough to win and settled for not losing.'], keen: ['That was there for us, gaffer! We had the chances to win it!'] },
  saved: { warm: ['I will not turn down a point there. They made more than we did.'], blunt: ['Lucky to get anything. They had the better chances.'], dry: ['A point. I would not ask too many questions about how. They had the better chances.'], keen: ['We hung in there! They had the better chances and we still got something!'] },
  close: { warm: ['Hard to take, gaffer, but there was not much in it.'], blunt: ['We lost. Not by much, but we lost.'], dry: ['They were a little better than us, which is all it takes.'], keen: ['Ah, that hurts. It was not far off, gaffer.'] },
  clinical: { warm: ['The score is hard on them, gaffer. We made as much as they did.'], blunt: ['The chances were about even. They took theirs and we did not.'], dry: ['We matched them everywhere except the scoreboard.'], keen: ['It was never as bad as that score! We made as much as they did!'] },
  robbed: { warm: ['I do not know how we lost that, gaffer. The better chances were ours.'], blunt: ['We had the better chances and lost. That is on us.'], dry: ['We had the better chances, they had the goals. I know which I would rather have.'], keen: ['We should never lose that! We had the better chances!'] },
  beaten: { warm: ['A bad day, gaffer. They were better than us, and we have to help the lads past it.'], blunt: ['Second best all over the pitch. No excuses.'], dry: ['I have looked for the positives. I will keep looking.'], keen: ['That was hard to watch. We are better than that, I know we are.'] },
  shootLoss: { warm: ['A cruel way to go out, gaffer. I would not blame anybody for a penalty.'], blunt: ['Out on penalties. We should have settled it sooner.'], dry: ['Penalties. I have never cared for them, and now less so.'], keen: ['Penalties! I am gutted, gaffer. We were that close.'] },
};
/** What any of them might say, whatever he is like, so that he does not open the same way every week. */
const PLAIN: Record<Kind, string[]> = {
  romp: ['That is as well as we can play.', 'We were good value for that, all of us.', 'I have nothing to pick holes in, and I did look.'],
  win: ['We did enough, and enough will do.', 'That is a good day\'s work.', 'I will sleep well tonight.', 'Not always pretty, but it is a win.'],
  stolen: ['We rode our luck there. They had the better chances.', 'On another day we lose that. They made more than we did.'],
  shootWin: ['We made it hard for ourselves, but we are through.'],
  even: ['A draw was about right.', 'I do not think anybody deserved to lose that.', 'It could have gone either way, and it went neither.'],
  dropped: ['That feels like a defeat. We had the better chances.', 'We let them off. The better chances were ours.'],
  saved: ['We got more than we earned there. They made the better chances.', 'I would take that point and not look back. They made more than we did.'],
  close: ['Small things decided that, and they went against us.', 'We were in it, and we came away with nothing.', 'They had a bit more than us on the day.'],
  clinical: ['Do not read too much into the score. We made about as much as they did.', 'They finished better than we did. That was the difference.'],
  robbed: ['Play that again and we win it. The better chances were ours.', 'I cannot fault what we made, only what we did with it. We had the better chances.'],
  beaten: ['We were a long way off it.', 'They were better than us, and it was not close.', 'We will need to talk about that one.'],
  shootLoss: ['Penalties can go either way, and this time they went the wrong way.'],
};
const TAUGHT: Record<Habit, [less: string, more: string]> = {
  short: ['{p} is starting to look past the simple pass.', '{p} looked happier keeping it simple. Expect more of that.'],
  long: ['The long ball did not come off for {p}, and I think he will hit fewer of them.', '{p} liked what his long passing got us. He will look for it again.'],
  through: ['{p} forced a few passes that were not there. He will think twice now.', '{p} saw his through balls come off, and he will want to try more.'],
  switch: ['{p} got little out of switching the play, so he may leave it alone.', '{p} enjoyed spraying it across the pitch. He will do it again.'],
  cross: ['{p} is losing patience with crossing.', '{p} fancies his crossing more after that.'],
  carry: ['{p} got caught carrying the ball. He will be warier next time.', '{p} found out he can carry it past people. Let him.'],
  takeOn: ['{p} kept running into trouble when he took his man on. He may stop trying.', '{p} got past his man and he will want to do it again.'],
  shootBox: ['{p} is starting to hesitate in front of goal. Have a word with him.', '{p} has a taste for goal now.'],
  shootFar: ['{p} is learning that it does not pay to shoot from out there.', '{p} thinks he can score from anywhere now. Keep an eye on that.'],
  hold: ['{p} was punished for dwelling on it. He will move it quicker now.', '{p} grew into it once he put his foot on the ball.'],
  runBehind: ['{p} got tired of making runs that nobody found.', '{p} got joy running in behind, and he will keep doing it.'],
  dropShort: ['{p} stopped coming short for the ball.', '{p} enjoyed dropping in to get it.'],
};

/** {p} and {q} are players, {n} a small number. */
const SAY: Record<string, string[]> = {
  ourRed: ['It is a different match once {p} is sent off.', '{p} getting sent off changed everything.'], theirRed: ['{p} getting himself sent off did us no harm at all.', 'It got easier once {p} was sent off.'],
  lateGift: ['An own goal that late was a gift, and I will take it.'], lateOwn: ['An own goal that late is hard on everybody.'],
  lateWin: ['{p} won it right at the end, and you could not hear yourself think.', 'To win it that late, through {p}, is why I do this job.'], lateLevel: ['{p} got us level right at the end, and I nearly ended up on the pitch.', '{p} saved us right at the end.'],
  lateLoss: ['Losing it that late is the worst way.', 'We were minutes away from getting something.'], lateSlip: ['To let it slip that late is what will keep me up tonight.', 'We had it won, and then we did not.'],
  wayBack: ['We were {n} down and nobody put his head down. I liked that more than anything.'], cameBackWon: ['We went behind and came back to win it. That tells you something about them.', 'Going behind did not bother them, and I was glad to see it.'], cameBack: ['We went behind and found a way back, which I liked.', 'We had to come from behind, and we did.'],
  threwAway: ['We were {n} up. You cannot let that go.'], letSlip: ['We were in front and we did not look after it.', 'We had the lead and let them back in.'],
  quickOurs: ['Two goals in {n} knocked the stuffing out of them.', 'Two goals in {n} took it away from them.'], quickTheirs: ['Two goals in {n} did for us. We never got our breath back in between.', 'Two goals in {n} did the damage. We have to be calmer than that after we concede.'],
  onTop: ['We had them on the back foot for most of it.', 'Most of it was played at their end.', 'We were on top for long spells.'], pinned: ['They had us pinned back for long spells.', 'Too much of it was played at our end.'],
  faded: ['We had the better of it before half-time, and they took it off us after.', 'We started well and faded after half-time.'], grew: ['We were slow to get going, but the second half was ours.', 'We were much better after half-time.'],
  tooFar: ['Too many of our shots were from miles out. I would rather we worked it in.'], offTarget: ['We got plenty of shots away and hardly made their keeper work.', 'We had enough shots. I would like to see more of them on target.'], theirKeeper: ['{p} in their goal had one of those days.', 'We kept running into {p} in their goal.'],
  finishedWell: ['We took our chances well, and I would not count on that every week.', 'Everything we hit seemed to go in, and it will not always.'], madeLittle: ['We hardly made a thing going forward.', 'We were blunt up front. I cannot remember many chances.'],
  inTheAir: ['Most of their threat was in the air, and we need to deal with that better.', 'They kept getting their heads to it in our box.'], gaveLittle: ['At the back we gave them next to nothing.', 'The defending pleased me. They barely had a chance.'], theyFinished: ['Everything they hit seemed to go in.', 'They finished better than they will most weeks.'],
  best: ['{p} was the pick of them.', 'I thought {p} was our best man.', '{p} stood out.', 'If I had to name one, it would be {p}.'], pleased: ['I was pleased with {p}.'], also: ['{p} deserves a mention too.', 'I liked {p} as well.', '{p} did well too.'],
  poor: ['It was not {p}\'s day.', '{p} will want to forget that one.'], poorButWon: ['If I am being picky, it was not {p}\'s day.', 'The one I would have a word with is {p}.'],
  punished: ['We never got hold of {p}, and he punished us for it.'], worry: ['{p} was the one who worried me on their side.', 'Of theirs, {p} was the one I kept watching.'],
  hardTime: ['{p} had a hard time with {q}. He will not want to see him again in a hurry.', '{q} got into {p}\'s head. Think about that when we play them again.'], measure: ['{p} has the measure of {q} now. Remember that when we play them again.', '{q} will not look forward to meeting {p} again.'],
  spent: ['{p} had nothing left by the end, so think about giving him a rest.', '{p} was out on his feet by the end.'], spentTwo: ['{p} and {q} had nothing left by the end, so think about giving them a rest.', '{p} and {q} were out on their feet by the end.'],
};
/** The second half of what he says about one of ours. */
const WHY: Record<string, string[]> = {
  hatTrick: ['A hat-trick, and he can have the ball and anything else he wants.', 'You do not get many hat-tricks. Let him enjoy it.'], both: ['He scored, he set one up, and they could not live with him.', 'He was in the middle of everything good we did.'], brace: ['He got two, and he was always where you want a scorer to be.', 'Two goals, and I would back him to get more.'],
  saves: ['He kept us in it.', 'He made the saves we needed.'], assists: ['He set up {n} of them.'], maker: ['He kept finding people in good places.'], runner: ['They could not stop him when he ran at them.', 'He went past people as if they were not there.'],
  goal: ['He got his goal and he worked for it.', 'He was there when the chance came, and he put it away.', 'He got on the scoresheet, and he earned it.'], winner: ['He won the ball back again and again.', 'He read it all so well and kept winning it back.'], assist: ['He set up a goal and did his work besides.', 'He played the last pass for a goal.'], tidy: ['He hardly gave the ball away.', 'He looked after the ball all match.'],
  off: ['He let everybody down by getting sent off.'], ownGoal: ['He put through his own net, and I would leave him be about it.'], wasteful: ['He had the chances and he has to take one of them.', 'The chances came to him and he could not put one away.'], sloppy: ['His passing was all over the place.', 'He could not find a pass.'],
  stopped: ['He kept taking his man on and kept losing.'], loose: ['He gave the ball away too often.', 'He was careless with the ball.'], late: ['He was always a step late, and it cost us free kicks.', 'He gave away too many free kicks.'],
};
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const num = (n: number): string => NUM[n] ?? String(n);

/** The facts in his words, a paragraph for each part. `turn` picks between ways of saying the same thing, so that he does not repeat himself every week. */
export function put(facts: Fact[], s: Pick<Staff, 'manner'>, turn: number): Remark[][] {
  // fixtures are numbered in steps, so mix the number up before choosing by it
  const pick = (xs: string[], k: number): string => { const h = Math.imul(Math.imul(turn + 1, 374761393) ^ ((k + 1) * 668265263), 1274126177); return xs[((h ^ (h >>> 15)) >>> 0) % xs.length]!; };
  const said = facts.map((f, k) => {
    const lines = f.key in OPEN ? [...OPEN[f.key as Kind][s.manner], ...PLAIN[f.key as Kind]] : f.key === 'more' || f.key === 'less' ? [TAUGHT[f.why as Habit][f.key === 'more' ? 1 : 0]] : SAY[f.key]!;
    const n = f.key.startsWith('quick') ? (f.n === 1 ? 'a minute' : `${num(f.n!)} minutes`) : num(f.n ?? 0);
    const text = [pick(lines, k), ...(f.why && f.why in WHY ? [pick(WHY[f.why]!, k + 50)] : [])].join(' ').replace(/\{(p|q|n)\}/g, (_, x: string) => (x === 'n' ? n : `{${x === 'p' ? f.p : f.q}}`));
    return { part: f.part, text, about: f.about, figure: f.figure };
  });
  return (['match', 'chances', 'men', 'next'] as Part[]).map((p) => said.filter((x) => x.part === p).map(({ part: _, ...x }) => x)).filter((p) => p.length > 0);
}
