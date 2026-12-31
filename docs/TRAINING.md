# The training ground

Between matches every club, ours and the other 31, does real drills and plays a practice match, all in the match engine. What players do there, and what they did in the match before, is what they learn from. There is no formula that says a passing session improves passing: a passing session holds more passing, and the learning follows.

The code is in `src/world/ground.ts` (the drills) and `src/world/growing.ts` (what each squad does, and what sinks in).

## What teaches a player

- **Trying things.** `repsOf` counts what he attempted in a match or practice match, skill by skill, and each drill adds its own attempts.
- **Things he can only just do.** An attempt teaches most when it is as likely to fail as to come off (`stretch`). Going past a man who never stops you teaches little.
- **A limit each week.** The tenth attempt is worth more than the hundredth (`dose`).
- **Watching a better man.** In each drill he looks to the team-mate he knows best, or his training partner. If that man did it clearly better, he picks up some of the skill and a little of the habit.
- **Habits and partnerships.** These are the engine's own learning, as in a match. As after a match, what everyone in his position learned that week is taken off.
- **Who he is.** Age, how much is left in him, how hard he works, and his coaches set how fast any of it sinks in. Young bodies also fill out, and old ones slow down, whatever they do.

Older players still pass on character to young ones they are close to (`rubOff` in `week.ts`), and a habit you ask a player to work on is still nudged directly. Those two are not played out.

## What does not teach a player

Being judged. The coach's assessments, the scouts' drills and imagined matches, and the assistant's thinking all work on copies and hand back only what was seen. `src/world/test/ground.test.ts` checks all three. Keep it that way: only `landGround` and `applyReport` may teach.

## The week, and who plans it

`src/world/plan.ts`. After a match the days until the next one are planned, one session a day. Every club has a coach who does it. Mine uses my coach (`eye` and `bold` in `staff.ts`), the others go by how good their coaching is.

- **What to work on** comes from what the squad is short of next to its own division. A poor coach often picks the wrong thing.
- **How hard** comes from how tired the likely eleven will be on the day of the match. He eases off, then leaves out the tired ones, then calls sessions off. A poor coach misreads their legs.
- **I can change anything:** a day's session and how hard it is, something different for keepers, defenders, midfielders or attackers, what he should work on most, how hard to push, and who misses a session. He plans the other days around mine. A plan can be kept for every week of the same length.

## Tiredness

`energy` is what a player starts the next match with. A match uses it, days bring it back (`mend`, by stamina and age), and training uses some.

What training uses is not set by hand. The engine counts what each man's legs spent in his drills, as in a match, and `HEAVY` scales it, because one go stands for a few. `TIRES` holds the averages, so the plan can say beforehand roughly what a session will cost. The chance of being hurt in training follows what he spent and how tired he was.

Until my squad has trained, `energy` holds what each player should have on the day of the match and `now` what he has today (`refit`). Everything that picks a side can go on reading `energy`.

## When it happens

`closeMatchday` sets `world.ground`. The other 31 squads train in the background straight after the matches (`landGround` with `them`). Mine trains when I press the button on the Training page, or when I go to the match (`us`). If nobody has done it, `openMatchday` does it on the spot. Tests and labs that use dice for matches call `landGround(w, [])`, so nobody trains.

Our own last session is kept in the save as the squad was that day, so any drill can be watched again exactly as it went (`src/match/reel.ts`).

## How fast it goes

`USUAL` holds an ordinary week's attempts at each skill and how readily it comes. It was set so that the two divisions grow about as fast as they did under the old formula. Over ten matchdays in one world, in rating points out of 100:

| Age | Old formula | Training ground |
|---|---|---|
| 16 to 18 | +1.12 | +1.02 |
| 19 to 20 | +0.99 | +1.02 |
| 21 to 22 | +0.88 | +0.85 |
| 23 to 24 | +0.63 | +0.59 |
| 25 to 28 | +0.18 | +0.17 |
| 29 to 32 | -0.07 | -0.08 |
| 33 and over | -0.66 | -0.65 |

Over two whole seasons the average first division side went from 68.9 to 70.4 and the second from 63.7 to 64.9. Under the old formula both ended within 0.3 of that. Habits stayed as varied as they were.

`npm run lab:growth` shows what people try and how long training takes. When the engine changes how often things come off, check this table again.

## Known weak spot

In one on ones a lone defender is beaten far too often. After the engine's third round (PR 13), 15 attackers from five clubs got past their club's best defender 84% of the time and its weakest 87%, and learned about 6% more dribbling from a week against the best one. So a good defender is not yet a much better training partner than a poor one. That should widen when the engine gives lone defenders a better chance.
