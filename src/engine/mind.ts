import { HABIT_INDEX, type Habit, type MatchState, type MP, type Side, type SkillKey } from './types.ts';
import { active, c01, clamp, from } from './pitch.ts';

const LEGS = new Set<SkillKey>(['pace', 'accel', 'stamina', 'strength', 'jumping', 'agility', 'dribbling', 'tackling']);

/**
 * A skill as it is right now: tired legs, confidence, playing out of position
 * and the size of the moment all show.
 */
export function ef(p: MP, k: SkillKey): number {
  // tired legs go first; a good touch goes too, but later
  const tired = LEGS.has(k) ? 0.4 : 0.26;
  return Math.min(1, p.sk[k] * (1 - tired * (1 - p.energy)) * (0.72 + 0.28 * p.fit) * (1 + 0.07 * p.conf));
}

/** How much the occasion weighs, 0 an ordinary moment .. 1 last minute, one goal in it. */
export function occasion(S: MatchState): number {
  const m = (S.half === 2 ? 45 : 0) + S.clock / 60;
  const gap = Math.abs(S.score[0] - S.score[1]);
  const late = c01((m - 62) / 30);
  return late * (gap === 0 ? 0.9 : gap === 1 ? 1 : gap === 2 ? 0.35 : 0.05);
}

/**
 * Multiplier on execution error. Nerve decides whether the moment shrinks or grows him,
 * and a moment can be the last minute or simply a chance he ought to score.
 */
export function steadiness(S: MatchState, p: MP, press: number, moment = 0): number {
  const heat = 1 - (1 - occasion(S)) * (1 - moment);
  // with a man on top of you it takes a cool head and a good touch to do what you meant
  let e = 1 + press * (1.28 - 0.6 * p.md.composure - 0.6 * ef(p, 'technique'));
  e *= 1 + heat * (0.5 - p.md.nerve) * 1.5;
  e *= 1 - 0.16 * p.conf + 0.3 * p.frus;
  e *= 1 + (1 - p.energy) * 0.25;
  if (p.side === 1) e *= 1 + S.crowd * 0.2 * (1.2 - p.md.nerve);
  else e *= 1 - S.crowd * 0.05;
  return Math.max(0.55, e);
}

/** A poor touch leaves it under his feet. Until he has dug it out he can do nothing with it but lose it. */
export function digging(S: MatchState, p: MP): boolean {
  return S.ball.hands === 0 && S.tick - p.gotAt <= 9 * (1 - ef(p, 'technique'));
}

export function lift(p: MP, by: number): void {
  p.conf = clamp(p.conf + by * (by > 0 ? 1.1 - 0.5 * p.conf : 0.6 + 0.8 * (1 - p.md.nerve)), -1, 1);
}
/** Everybody gets kicked, robbed and flagged offside. A short fuse is that it hurts more, and that he is still thinking about it ten minutes on. */
export function annoy(p: MP, by: number): void {
  p.frus = c01(p.frus + by * (0.3 + 3.4 * p.md.temper * p.md.temper));
}

export function teamLift(S: MatchState, side: Side, by: number, but = -1): void {
  for (let i = from(side), e = i + 11; i < e; i++) {
    const p = S.P[i]!;
    if (active(p) && i !== but) lift(p, by);
  }
}

/** Slow return to a player's normal self. Runs once a second. */
export function settle(p: MP): void {
  p.conf += (p.morale * 0.35 - p.conf) * 0.0035;
  p.frus *= 1 - 0.0042 * (1.25 - p.md.temper);
  for (let i = 0; i < 11; i++) p.respect[i]! *= 0.9996;
}

/**
 * Learning. A player remembers what came off relative to what he expected, and
 * leans that way next time. Small steps, but thousands of them per season.
 */
export function learn(p: MP, h: Habit, worked: boolean, expected: number, weight = 1): void {
  const i = HABIT_INDEX[h];
  const surprise = (worked ? 1 : 0) - expected;
  const room = surprise > 0 ? 1 - p.hab[i]! : 1 + p.hab[i]!;
  p.hab[i] = clamp(p.hab[i]! + 0.018 * weight * surprise * room, -1, 1);
}

/** What a duel teaches both men about each other. */
export function learnDuel(att: MP, def: MP, attWon: boolean): void {
  const a = def.idx % 11, d = att.idx % 11;
  att.respect[a] = clamp(att.respect[a]! + (attWon ? -0.2 : 0.24), -1, 1);
  def.respect[d] = clamp(def.respect[d]! + (attWon ? 0.26 : -0.16), -1, 1);
}
