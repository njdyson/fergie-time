import type { CornerPlan, Focus } from '../engine/types.ts';
import type { Dial } from './numbers.ts';

/** What can be asked of a side, whoever is in it, and the words for it. */
export const LEVERS: Array<{ k: Dial; name: string; lo: string; hi: string; say: (v: number) => string }> = [
  { k: 'mentality', name: 'Mentality', lo: 'Protect what we have', hi: 'Go for it', say: (v) => (v < 0.35 ? 'Few men forward. Hard to break down, slow to threaten.' : v > 0.65 ? 'Bodies in the box, and gaps behind them.' : 'Men go forward when it is on.') },
  { k: 'line', name: 'Defensive line', lo: 'Deep', hi: 'High', say: (v) => (v < 0.35 ? 'Nothing to run in behind, but they get the ball in your half.' : v > 0.65 ? 'Squeezes the pitch. One good pass and they are through.' : 'Holds a middle line.') },
  { k: 'press', name: 'Pressing', lo: 'Stand off', hi: 'Hunt the ball', say: (v) => (v < 0.35 ? 'Saves legs and keeps the shape.' : v > 0.65 ? 'Wins it high. Costs legs: expect tired players late on.' : 'Presses when the ball is there to be won.') },
  { k: 'counterPress', name: 'When we lose it', lo: 'Get back', hi: 'Win it back at once', say: (v) => (v < 0.35 ? 'Everybody drops into shape.' : v > 0.65 ? 'The nearest men swarm the ball for a few seconds.' : 'The nearest man goes, the rest recover.') },
  { k: 'compact', name: 'Distance between players', lo: 'Spread', hi: 'Tight', say: (v) => (v < 0.35 ? 'Covers the whole width. Gaps open between the lines.' : v > 0.65 ? 'No room inside. The far side is free.' : 'A sensible block.') },
  { k: 'marking', name: 'Marking', lo: 'Zones', hi: 'Man for man', say: (v) => (v < 0.35 ? 'They guard spaces and pass men on.' : v > 0.65 ? 'They follow their man, and a clever run can drag them anywhere.' : 'Zones, picking men up near goal.') },
  { k: 'tempo', name: 'Tempo', lo: 'Slow it down', hi: 'Play it quick', say: (v) => (v < 0.35 ? 'Waits for the opening. Lets them get set.' : v > 0.65 ? 'Fewer touches, more mistakes, less time for them.' : 'Reads the moment.') },
  { k: 'direct', name: 'Passing', lo: 'Through the thirds', hi: 'Long and early', say: (v) => (v < 0.35 ? 'Short and patient. Needs men who can pass.' : v > 0.65 ? 'Forward early. Needs someone to win it.' : 'Mixes it.') },
  { k: 'width', name: 'Width with the ball', lo: 'Narrow', hi: 'Touchline to touchline', say: (v) => (v < 0.35 ? 'Close together for quick passes in the middle.' : v > 0.65 ? 'Stretches them, but longer passes are easier to cut out.' : 'Uses the pitch without stretching.') },
];
export const FOCUS: Array<[Focus, string]> = [['mixed', 'Anywhere'], ['left', 'Left'], ['centre', 'Middle'], ['right', 'Right']];
export const CORNERS: Array<[CornerPlan, string]> = [['near', 'Near post'], ['far', 'Far post'], ['crowd', 'Crowd the keeper'], ['short', 'Short']];
