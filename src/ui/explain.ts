/** What each figure in the analysis room is, in a line. Read wherever a figure is named. Keyed as in `FIGS`. */
import { FIGS, type Fig } from '../world/numbers.ts';

const finishing = (what: string): string => `How well he strikes it. Expected goals is how good the chance was before he hit it. This is how good the shot was once he had, less that, for every ten ${what}. A poor chance put in the corner counts for him even if the keeper saves it. Nought is ordinary, and +0.50 is worth half a goal more.`;
export const EXPLAIN: Record<string, string> = {
  'rating/apps': 'His average mark out of ten after a match.',
  goals: 'Goals scored.', xg: 'The goals an ordinary finisher would expect from the chances he had.', shots: 'Every shot and header at goal.', onTarget: 'Shots that were going in or had to be saved.', 'onTarget/shots': 'How many of his shots were on target.',
  'close/closed': finishing('shots by foot in the box'), 'range/ranged': finishing('shots by foot from outside the box'), 'head/headed': finishing('headers at goal'),
  'xg/shots': 'How good his average chance was. 0.10 is a chance that goes in one time in ten.', farShots: 'Shots from outside the box.', assists: 'Passes that led straight to a goal.', xa: 'The goals to expect from the chances he made for others.', keyPasses: 'Passes that led straight to a shot.',
  threat: 'How much closer to a goal his passes and his runs with the ball took the side.', offsides: 'Times he was caught offside.',
  passes: 'Passes tried.', 'passesOk/passes': 'Passes that reached a team-mate.', 'len/kept': 'How far his passes went, counting only the ones that reached a team-mate.', fwd: 'Passes that went at least five metres towards their goal.', progressive: 'Passes that reached a team-mate and took the ball ten metres or more upfield.', far: 'Passes of thirty metres or more.',
  through: 'Passes played in behind for somebody to run on to.', switches: 'Long passes from one side of the pitch to the other.', crosses: 'Crosses tried.', 'crossesOk/crosses': 'Crosses that reached a team-mate.', firstTime: 'Passes hit without a touch to control it.',
  touches: 'Times he played the ball.', carryDist: 'Metres he moved with the ball at his feet.', takeOns: 'Times he tried to dribble past somebody.', 'takeOnsOk/takeOns': 'How often that came off, counting the times he was fouled.', fouled: 'Free kicks and penalties he won.', lost: 'Times he gave the ball away, by a pass or in a tackle.', 'touches/lost': 'How many touches he has for each time he gives it away.',
  tackles: 'Tackles tried.', 'tacklesOk/tackles': 'Tackles that won the ball.', interceptions: 'Passes by the other side that he cut out.', won: 'Times he got the ball for his side when the other side had it.', blocks: 'Shots he got in the way of.', clearances: 'Times he got it away from danger without looking for a pass.', aerials: 'Balls in the air he went up for against somebody.', 'aerialsOk/aerials': 'How many of those he won.', fouls: 'Fouls he gave away.',
  dist: 'How far he ran and walked.', sprint: 'Metres covered at more than 25km/h.', 'top/topN': 'His fastest in each match, averaged. Matches where he played under half an hour are left out.', up: 'Times he got from his own half to the last third.', back: 'Times he got from the last third back to his own half.', drop: 'How much of his energy went.',
  saves: 'Shots he saved.', 'stopped/tested': 'How many of the shots on target he saved.', faced: 'The goals an ordinary keeper would let in from the shots on target he faced.', goalsKept: 'How many fewer went in than an ordinary keeper would let in from the same shots. Under nothing means more went in.', claims: 'Crosses and high balls he came for and caught.', conceded: 'Goals let in while he was on the pitch.',
};
/** What a figure is, and how it is counted. */
export const explain = (f: Fig): string => `${EXPLAIN[f.key]}${f.of ? '' : ' For every 90 minutes.'}`;

/** The same figures after one match, by the name they go by there. */
const ONCE: Record<string, string> = {
  ...Object.fromEntries(FIGS.map((f) => [f.name, EXPLAIN[f.key]!])),
  ...Object.fromEntries([['Finishing in the box', 'shots by foot in the box'], ['Finishing from range', 'shots by foot from outside the box'], ['Finishing headers', 'headers at goal']].map(([k, what]) => [k, `How well the ${what} were struck. Expected goals is how good the chances were before he hit them. This is how good the shots were once he had, less that. Nought is ordinary, and +0.50 is worth half a goal more.`])),
  'Metres a minute': 'How far he went for each minute he was on.', Fastest: 'The quickest he was seen to run.',
};
export const explainOnce = (name: string): string | undefined => ONCE[name];

/** Below this, a figure says more about luck than about the men. It is drawn grey. */
export const ROUGH = 0.35;
/** How much of the gap between the men is theirs and not luck, in words. Nothing where nobody can say. */
export function trust(real: number | null): string {
  if (real === null) return '';
  const n = `${Math.round(real * 100)}%`;
  return real < ROUGH ? `Shaded grey | the gaps between these players are mostly luck so far (${real < 0.05 ? 'next to nothing' : `only ${n}`} is down to them), so do not lean on the order.`
    : real < 0.7 ? `How far to trust it | part of the gap between these players is real (${n}), and the rest is luck.` : `How far to trust it | most of the gap between these players is real (${n}), not luck.`;
}
