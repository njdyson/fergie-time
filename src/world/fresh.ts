/** Below this a man is tired, and below the second he is running on empty. */
export const TIRED = 0.7, SPENT = 0.5;
/** How fresh he is, in one scale for every energy bar in the game: fresh, tired, running on empty. */
export const fresh = (energy: number): 'good' | 'amber' | 'bad' => (energy >= TIRED ? 'good' : energy >= SPENT ? 'amber' : 'bad');
