import { BODY } from './body.ts';
import { HABIT_INDEX, type Habit, type MatchState, type MP, type Pos, type Side, type SkillKey } from './types.ts';
import { active, c01, clamp, from } from './pitch.ts';
import { atHome, flankOf } from './roles.ts';

const LEGS = new Set<SkillKey>(['pace', 'accel', 'stamina', 'strength', 'jumping', 'agility', 'dribbling', 'tackling']);

/**
 * A skill as it is right now: tired legs and confidence show. Playing out of
 * position does not: he kicks a ball as well as ever. See takeUp.
 */
export function ef(p: MP, k: SkillKey): number {
  // tired legs go first; a good touch goes too, but later
  const tired = LEGS.has(k) ? 0.4 : 0.26;
  return Math.min(1, p.sk[k] * (1 - tired * (1 - p.energy)) * (1 + 0.07 * p.conf));
}

/** Knowing what is about to happen is knowledge of a place on the pitch. What his legs and feet can do comes with him. */
const READING: SkillKey[] = ['anticipation', 'positioning', 'marking', 'concentration', 'vision'];

/**
 * He takes up a position. In one he hardly knows he reads the game late, drifts
 * to where he is used to being (offball.ts) and, on the wrong flank, goes the
 * way he has always gone (wrongWay).
 */
export function takeUp(p: MP, pos: Pos): void {
  let was = 0;
  for (const k in p.spells) was += p.spells[k as Pos]!;
  p.spells[p.pos] = (p.spells[p.pos] ?? 0) + p.st.ticks - was;
  p.pos = pos;
  p.fit = atHome({ pos: [p.base], feel: p.feel }, pos);
  for (const k of READING) p.sk[k] = p.own[k] * (1 - 0.4 * (1 - p.fit));
}
/** 0..1 how much his feet still belong to the other flank. */
export const wrongWay = (p: MP): number => (flankOf(p.pos) * flankOf(p.base) < 0 ? Math.min(1, 3 * (1 - p.fit)) : 0);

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
  // everything comes at him from the side it never used to
  e *= 1 + 0.25 * wrongWay(p);
  if (p.side === 1) e *= 1 + S.crowd * 0.2 * (1.2 - p.md.nerve);
  else e *= 1 - S.crowd * 0.05;
  return Math.max(0.55, e);
}

/** A ball that has just come to him has to be got out of his feet, and his feet sorted out, before he can strike it as he would like. */
export const unset = (S: MatchState, p: MP): number => 1 + BODY.unset * (1.5 - ef(p, 'technique')) * Math.exp(-Math.max(0, S.tick - p.gotAt) / 8);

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

/** What they make of the men they are up against: who will hurt them if he is left alone? Each is measured against the men beside him. */
export function sizeUp(S: MatchState, side: Side): void {
  const sharp = S.teams[side].sharp, s = (1 - side) * 11;
  let sum = 0, n = 0;
  for (let j = 0; j < 11; j++) {
    const q = S.P[s + j]!;
    sharp[j] = 0;
    if (q.off || q.pos === 'GK') continue;
    sum += sharp[j] = 0.3 * ef(q, 'finishing') + 0.25 * ef(q, 'dribbling') + 0.25 * ef(q, 'pace') + 0.2 * ef(q, 'technique'); n++;
  }
  for (let j = 0; j < 11; j++) if (sharp[j]) sharp[j]! -= sum / n;
}

/** What a duel teaches both men about each other. */
export function learnDuel(att: MP, def: MP, attWon: boolean): void {
  const a = def.idx % 11, d = att.idx % 11;
  att.respect[a] = clamp(att.respect[a]! + (attWon ? -0.2 : 0.24), -1, 1);
  def.respect[d] = clamp(def.respect[d]! + (attWon ? 0.26 : -0.16), -1, 1);
}

/** A man plays what is in front of him. What is behind him he can only hook or flick at, unless he turns first. */
export const behindHim = (p: MP, way: number): number => 1 + BT * (0.5 - 0.5 * Math.cos(way - p.face));
const BT = 0.24;
