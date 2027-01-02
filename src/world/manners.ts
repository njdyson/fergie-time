/**
 * How the staff are described. Three things are true of a man and have to come through: his manner, whether he is
 * careful or bold, and, once we know him, how good he is at his job. Each has plenty of ways to be said, and no two
 * who work together are given the same one.
 *
 * To add a line, put it in the list it belongs to. The first two kinds follow "he", the third is a sentence of its own.
 */
import { lot } from './player.ts';
import type { Job, Manner, Staff } from './staff.ts';

const WAYS: Record<Manner, string[]> = {
  warm: ['puts an arm round people', 'asks after your family before he asks about football', 'remembers every name at the club', 'is the one a homesick player goes to', 'always has a kind word on a bad day', 'tells you the good news first', 'would rather talk a man round than shout at him', 'makes everybody tea and forgets his own', 'thanks the groundsman after every session', 'stays behind with whoever had the worst day', 'never forgets a birthday', 'gets on with everybody, even referees', 'never lets a new player eat alone', 'picks people up when they are down'],
  blunt: ['says it straight', 'tells you what he thinks before you have asked', 'has no time for excuses', 'has fallen out with most people once', 'would rather be right than popular', 'does not dress up bad news', 'talks to the stars the same way as to everybody else', 'answers most questions with yes or no', 'never learned to flatter anybody', 'calls a bad game a bad game', 'leaves you in no doubt where you stand', 'argues his corner and has forgotten it by lunch', 'has his say and goes home', 'does not soften anything for anybody'],
  dry: ['never raises his voice', 'says little and leaves the speeches to others', 'takes a win and a defeat with the same face', 'makes his best jokes without smiling', 'thinks for a long time before he answers', 'writes everything down in a small black notebook', 'has not been seen to celebrate a goal', 'lets a silence do the work', 'treats a cup final like any other match', 'distrusts anything that sounds too clever', 'sits at the back and speaks last', 'calls a five-goal win tidy', 'sees no reason to get excited before full time', 'can end an argument with one look'],
  keen: ['lives for match day', 'is in before the lights are on', 'talks with his hands and knocks things over', 'rings you at midnight with an idea', 'cannot sit down during a match', 'watches football on his day off', 'turns every lunch into a tactics talk with the salt and pepper', 'is still talking about Saturday on Tuesday', 'hums all the way to the ground', 'wants to start on the next match before this one is over', 'has three ideas before breakfast', 'runs everywhere, even to the car park', 'gets more nervous than the players', 'treats a practice game like a final'],
};
/** Careful, neither, bold. What each says is something he does: see `bold` in brains.ts, plan.ts and scouting.ts. */
const NERVE: Record<Job, [string[], string[], string[]]> = {
  assistant: [
    ['likes things kept tight', 'would take a point away from home any day', 'worries about the goal you might let in', 'wants men behind the ball', 'never saw the harm in winning 1-0', 'would protect a lead from the first minute', 'trusts a good back line above anything', 'would sooner bring on a defender than a striker', 'counts clean sheets before goals', 'thinks most matches are lost, not won'],
    ['has no favourite way to play', 'goes by the day and the opponent', 'will change his mind if the match does', 'picks his moments to take a risk', 'can see both sides of most arguments', 'likes a plan that bends', 'does not believe in one right way to play', 'attacks when it suits and defends when it does not', 'is as happy to win ugly as to win well', 'takes each match as it comes'],
    ['would always rather attack', 'would sooner lose 4-3 than draw 0-0', 'wants another striker on when it is level', 'has never liked sitting on a lead', 'thinks the next goal is always coming', 'would send a centre back up front with ten minutes left', 'gets bored watching a side defend', 'thinks a draw is a waste of an afternoon', 'always wants one more man in the box', 'will tell you to go for it'],
  ],
  coach: [
    ['likes his players fresh', 'would rather send players home early than tired', 'plans rest as carefully as work', 'does not believe in running men into the ground', 'is always looking for tired legs', 'thinks most injuries start in training', 'saves the hard running for when it is needed', 'would call off a session before he risked a hamstring', 'thinks less is often more on a training pitch', 'wants players sharp on match day, not the day before'],
    ['likes a balanced week', 'mixes hard days with easy ones', 'goes by how the players look that morning', 'knows when to push and when to ease off', 'splits the week between work and rest', 'has no set recipe for a good week', 'believes in hard work and a proper day off', 'fits the work to the men he has', 'likes to keep the week varied', 'does a bit of everything and not too much of anything'],
    ['works his players hard', 'thinks nobody ever got better by resting', 'always wants to run through it once more', 'would train on Christmas Day if you let him', 'believes matches are won on a wet Tuesday', 'expects players to leave the pitch with nothing left', 'adds ten minutes to every session', 'has little patience with tired legs', 'wants training to be harder than the match', 'is known for his long mornings'],
  ],
  scout: [
    ['only backs players he is sure of', 'would rather miss a good player than sell you a bad one', 'likes a man who has already proved it', 'goes back for one more look before he says a word', 'will not put his name to a maybe', 'prefers steady to brilliant', 'likes to see a player on a bad day before he decides', 'asks what could go wrong first', 'is slow to fall for a player', 'wants to see it done twice before he believes it'],
    ['weighs talent against risk', 'looks at what a man is now and what he could be', 'will take a chance if it is a sensible one', 'likes promise with some proof behind it', 'makes a list for and a list against', 'listens to his gut and then checks it', 'can be talked into a gamble or out of one', 'wants a bit of flair and a bit of sense in a player', 'judges each player as he finds him', 'has no fixed idea of what a good player looks like'],
    ['likes a gamble on talent', 'falls for a player with something different', 'would take flair over a safe pair of hands', 'wants to find a player before anybody else has noticed him', 'forgives a lot for one moment of magic', 'will put a name forward on a hunch', 'would bet his own wages on a teenager', 'has no interest in steady', 'gets excited about players nobody has heard of', 'thinks the biggest risk is being second'],
  ],
};
/** Best first. The first list in each pair fits anybody, the second only his job. */
const GOOD: Array<[string[], Record<Job, string[]>]> = [
  [['Misses very little.', 'Sees things before anybody else does.', 'When he speaks, it is worth listening.', 'One of the best at what he does.', 'You could trust him with anything.', 'Other clubs would love to have him.', 'Gets the big decisions right.', 'Hardly ever wrong.'], {
    assistant: ['Knows your best side before you do.', 'Spots a tired man before the man himself does.', 'Reads a match like a book.'],
    coach: ['Players get better under him.', 'Puts right in a morning what others work on all month.', 'Can show a player what he is doing wrong in two words.'],
    scout: ['Knows a player when he sees one.', 'The men he recommends tend to turn out well.', 'Sees in ten minutes what others miss all season.'],
  }],
  [['Knows the game well.', 'Good at his job, and it shows.', 'Right a lot more often than he is wrong.', 'Does his homework.', 'You can rely on him.', 'Learned his trade properly.', 'Talks a lot of sense.', 'Seldom lets you down.'], {
    assistant: ['Reads a match well.', 'Usually has the right idea.', 'Knows what each of his players can do.'],
    coach: ['Runs a good session.', 'Players listen to him, and they learn.', 'Knows how to get a point across.'],
    scout: ['Has found a few good ones.', 'His reports are worth reading.', 'Can tell a good player from a lucky one.'],
  }],
  [['Sound, but he can be wrong.', 'Gets most things right and the odd one badly wrong.', 'Solid, if no genius.', 'Does a decent job.', 'Has his good days and his bad ones.', 'Worth hearing out, but check it.', 'Good enough, most weeks.', 'Nobody\'s fool, but no expert.'], {
    assistant: ['Sees most of what goes on, but not all of it.', 'Has a feel for a match, though it lets him down now and then.', 'A fair judge of a side, with a blind spot or two.'],
    coach: ['His sessions do the job, no more.', 'Gets through to some players and not to others.', 'A steady coach, not a special one.'],
    scout: ['Has found some good ones and some bad ones.', 'A fair judge of a player, with a blind spot or two.', 'Take his word, but have a look yourself.'],
  }],
  [['Still learning the job.', 'Has a lot to learn, and knows it.', 'Misses things he should see.', 'Means well, but gets a lot wrong.', 'Not ready to be left on his own yet.', 'Take what he says with a pinch of salt.', 'Out of his depth at times.', 'Tries hard, but it does not often come off.'], {
    assistant: ['Can lose track of a match.', 'Often sees it a minute too late.', 'Guesses more than he should.'],
    coach: ['Players do not always follow what he means.', 'His sessions tend to drift.', 'Has yet to find his own way of teaching.'],
    scout: ['Gets carried away by one good match.', 'Has been fooled by a good haircut before.', 'His reports leave a lot out.'],
  }],
];
const NEW = ['He has only just joined.', 'He is new here, so it is too soon to say how good he is.', 'He is still finding his way round the building.', 'He has barely unpacked.'];

/** His own line from a list. `tone` moves him on to others when somebody he works with has the one he would get. */
const own = (s: Staff, kind: string, xs: string[], tone = s.tone ?? 0): string => xs[Math.floor(lot(s, `${kind}${tone || ''}`) * xs.length)]!;
const nerveOf = (s: Staff): number => (s.bold < 0.38 ? 0 : s.bold > 0.62 ? 2 : 1);
const goodAt = (s: Staff): string[] => { const [all, his] = GOOD[s.eye > 0.72 ? 0 : s.eye > 0.5 ? 1 : s.eye > 0.32 ? 2 : 3]!; return [...all, ...his[s.job]]; };
const linesOf = (s: Staff, tone = s.tone ?? 0): [way: string, nerve: string, good: string] => [own(s, 'way', WAYS[s.manner], tone), own(s, 'nerve', NERVE[s.job][nerveOf(s)], tone), own(s, 'good', goodAt(s), tone)];

/** See that nothing said about him is said about one of the others too. */
export function setApart(s: Staff, others: Staff[]): void {
  const said = new Set(others.filter((x) => x !== s).flatMap((x) => linesOf(x)));
  for (let tone = s.tone ?? 0, k = 0; k < 200; tone = k++) if (!linesOf(s, tone).some((l) => said.has(l))) { if (tone) s.tone = tone; else delete s.tone; return; }
}

const big = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
/** What anybody in the game could tell you about him. */
export function manner(s: Staff): string {
  const [way, nerve] = linesOf(s), turn = lot(s, 'turn'), [a, b] = turn < 0.35 ? [nerve, way] : [way, nerve];
  return turn < 0.7 || /,| and /.test(way + nerve) ? `${big(a)}. ${big(b)}.` : `${big(a)}, and ${b}.`;
}
/** What you learn about him in a month of working together. */
export function character(s: Staff): string {
  if (s.standIn) return `${manner(s)} Helping out until you find somebody.`;
  return `${manner(s)} ${s.fresh ? own(s, 'new', NEW) : linesOf(s)[2]}`;
}
