import type { Man } from './live.ts';
/** What you can see in him from the touchline, if anything. */
export const heart = (m: Man): { t: string; c: string } | null => (m.off ? { t: 'Sent off', c: 'bad' } : m.hurt > 0.4 ? { t: 'Hurt', c: 'bad' } : m.frus > 0.55 ? { t: 'Losing his head', c: 'bad' } : m.note > 0.42 ? { t: 'Being given a hard time', c: 'amber' } : m.conf > 0.4 ? { t: 'Full of belief', c: 'good' } : m.conf < -0.32 ? { t: 'Gone into his shell', c: 'amber' } : null);

/** Below this a man is tired, and below the second he is running on empty. */
export const TIRED = 0.7, SPENT = 0.5;
/** How fresh he is, in one scale for every energy bar in the game: fresh, tired, running on empty. */
export const fresh = (energy: number): 'good' | 'amber' | 'bad' => (energy >= TIRED ? 'good' : energy >= SPENT ? 'amber' : 'bad');
