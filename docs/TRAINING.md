# The training ground

Between matches every club, ours and the other 31, does real drills and plays a practice match, all in the match engine. What players do there, and what they did in the match before, is what they learn from. There is no formula that says a passing session improves passing: a passing session holds more passing, and the learning follows.

The code is in `src/world/ground.ts` (the drills) and `src/world/growing.ts` (what each squad does, and what sinks in).

## The drills

| Drill | What happens |
|---|---|
| One on one | A winger runs at a defender |
| Finishing | A shot from inside the box, with only the keeper to beat |
| Long shots | 18 to 30 metres out. It counts as good if it is on target |
| Penalties | From the spot. Everyone but the keepers takes them, centre backs included |
| Passing | In pairs, 12 to 30 metres |
| Crossing | From wide, for a team-mate to meet |
| Sprints | Thirty metres, in fours, timed at ten and thirty |
| 5 km run | Five kilometres against the watch, in laps of the pitch |
| Squats, box jumps, long throws | Going up a step at a time until he cannot: five kilos, five centimetres, a metre |
| Small-sided | Seven a side with keepers on 55 by 36 metres, goals five metres wide |
| Corners and free kicks | Eleven against eleven, the sides taking turns to attack |
| Practice match | Eleven against eleven on a full pitch |

### Sessions are made of drills

`SESSION` in `src/world/plan.ts` holds the coach's own drills for each session (a `Recipe`: goes at each). I can change them on the Training page for one day, for one part of the squad (`drills` and `parts` on a `Day`), or for good (`recipes` on the world, which the coach then uses whenever he picks that session). `recipeIn` says what a day really holds. Groups with the same drills train together, whatever their session is called.

The Sessions tab changes the coach's sessions for good, and keeps sessions of my own (`sessions` on the world, and `as` on a day that uses one). A day only holds drills of its own where I changed them on the day, so it follows its session when that changes (`lean`). The coach never picks one of mine himself.

The page shows minutes, because one go in a drill stands for a few on a real training ground. `MINS` says how long one go takes and `LONGEST` that there are 90 minutes. The coach's own sessions nearly fill it, apart from the 5 km run, sprints and penalties. That matters: when his left a third of the time free, filling it with cheap drills gave a young squad 25 to 30% more growth for no more energy. Now, over eight weeks of training alone:

| Every session | Growth, under 26 | Energy on match day |
|---|---|---|
| The coach's own | +0.32 | 92% |
| The coach's, filled to 90 minutes | +0.32 | 92% |
| One mixture of eight drills, always | +0.34 | 93% |
| Nothing but passing | +0.14 | 93% |

So changing the drills is about what they learn, not how much.

### Measuring speed, endurance and strength

Sprints, the 5 km run and the gym each leave a figure for every man (`src/world/marks.ts`), and the Results tab on the Training page shows his last twelve and averages the last six. A whole season of them is kept, so the Training tab on a player's own page can give his season's best beside his last effort. That page also shows how his goes in each drill came off, week by week (`goes` on the player, put down by `keepGoes`). Top sprint speed there is the last twenty of the thirty metres. How well those averages agree with the real thing inside one squad, over five squads (`node --import tsx lab/marks.ts`):

| Figure | Slowest or least, middle, most | What it finds | After 1, 3 and 6 sessions |
|---|---|---|---|
| Ten metres | 2.07, 1.92, 1.81 seconds | Acceleration | 0.90, 0.90, 0.90 (pace 0.77) |
| Thirty metres | 4.86, 4.45, 4.22 seconds | Pace | 0.96, 0.97, 0.97 |
| 5 km | 17:15, 18:48, 20:36 | Stamina | 0.98, 0.99, 1.00 |
| Squat | 78, 141, 182 kilos | Strength | 0.95, 0.98, 0.99 |
| Box jump | 75, 88, 102 centimetres | Jumping | 0.83, 0.93, 0.97 |
| Long throw | 14, 20, 25 metres | Strength | 0.91, 0.97, 0.98 |
| Hardest shot | 90, 101, 112 km/h | Long shots | 0.56, 0.64, 0.71 (strength 0.52) |

The sprints are the engine's own legs (`move` in `move.ts`). In the 5 km run the engine moves the men and tires them, but how fast a man can go for that long is worked out from his stamina (`cruise` in `ground.ts`), because the engine only knows pace as a share of his top speed, and a time run that way showed who was quick and not who was fit. The hardest shot is the speed of the ball in the long shots drill. The gym is the one place the engine does not play out, because there is nothing to lift in it: what a man can squat is worked out from his strength and how he feels that day. The box he can jump onto is how high the engine lets him get in the air and 47 centimetres for pulling his feet up, and his long throw how far it lets him throw the ball in (`BARS` in `ground.ts`). A shuttle run with turns was tried as a test of agility and left out: it agreed with acceleration at 0.93 and with agility at 0.35, so it said nothing that ten metres does not.

Practice matches and small-sided games are kept too (`games` on the player, `PLAYED` in `marks.ts`): minutes, goals, shots, passes, tackles and men beaten.

Six sessions of each, for men under 24, out of 100: sprints put 0.4 on pace and 0.3 on acceleration, 5 km runs 0.6 on stamina, and the gym 0.6 on strength. A 5 km run takes about 12% of a man's energy, more than any other session. Every club's coach plans 5 km runs when the squad is short of stamina, and the gym when it is short of strength. Each comes to about 6% of days.

### Finding a penalty taker

Penalties are for finding out who can take one, not for getting better at them (Nick's rule). `src/world/pens.ts` keeps the count, and the Results tab on the Training page shows it and lets me name three takers.

What goes in depends on finishing and on nerve, and nobody can see nerve. With finishing at 45, a man with nerve of 15 scores 55 in 100 and one with 85 scores 76. So the best taker is often not the best finisher. In a trial squad of 20 (one squad, each man's true rate measured over 1,500 kicks):

| Sessions | Kicks each | What the top three in the table truly score |
|---|---|---|
| 1 | 20 | 78, 70, 56 |
| 2 | 40 | 82, 78, 74 |
| 3 | 60 | 82, 78, 74 |
| 12 | 240 | 82, 82, 78 |

The squad's average was 67 and its worst 53. The man who would have put himself forward scored 74. The coach gives no opinion on anyone with fewer than 50 kicks.

Twelve sessions put 0.3 on nerve and 0.2 on finishing, out of 100. A penalty counts as a twentieth of a real chance (`PEN` in `ground.ts`), and `STEADIES` in `growing.ts` sets what it does for nerve.

### The engine on a small pitch

Small-sided games are the match engine, not a copy of it. `onPitch` in `src/engine/pitch.ts` changes the size of the pitch and goals while something is played, then puts them back. Where players want to stand scales with the pitch (`LX` and `LY`, both 1 in a match). What belongs to the ball or a body stays in metres: reach, tackles, shooting range. There is no offside on a small pitch, and a new ball comes in quickly. Full matches come out exactly as they did before.

`npm run lab:small`, eight games of twenty minutes, all with ordinary players:

| Each man, in ten minutes | 11 a side | 7 a side | 5 a side |
|---|---|---|---|
| Passes | 5.6 | 13.5 | 15.0 |
| Average pass that found a man | 9.8 m | 7.4 m | 7.2 m |
| Passes that find a man | 84% | 79% | 73% |
| Tackles | 0.5 | 1.2 | 1.2 |
| Shots | 0.1 | 1.4 | 5.1 |
| Distance | 1.30 km | 1.57 km | 1.44 km |

Five a side works too, but nobody is ever out of shooting range, so it is mostly shots. That is why training uses seven.

## What teaches a player

- **Trying things.** `repsOf` counts what he attempted in a match or practice match, skill by skill, and each drill adds its own attempts.
- **Things he can only just do.** An attempt teaches most when it is as likely to fail as to come off (`stretch`). Going past a man who never stops you teaches little.
- **A limit each week.** The tenth attempt is worth more than the hundredth (`dose`).
- **Watching a better man.** In each drill he looks to the team-mate he knows best, or his training partner. If that man did it clearly better, he picks up some of the skill and a little of the habit.
- **Habits and partnerships.** These are the engine's own learning, as in a match. As after a match, what everyone in his position learned that week is taken off.
- **Who he is.** Age, how much is left in him, how hard he works, and his coaches set how fast any of it sinks in. Young bodies also fill out, and old ones slow down, whatever they do.

Older players still pass on character to young ones they are close to (`rubOff` in `week.ts`), and a habit you ask a player to work on is still nudged directly. Those two are not played out.

## Learning a position

`trainThere` in `src/world/places.ts`. "Trains as", on the Players tab of the Training page, asks one of my men to train for another position. The player page only shows how settled he is. He then does the drills as if he played there (a striker learning centre back defends in the one on ones) and gets the nearest place in practice matches, which line up 4-4-2, so a winger learns from wide midfield.

A minute of a practice match counts as a minute of a real one, and a day of other drills as five. Sprints, 5 km runs, the gym and penalties count for nothing, and no week is worth more than 40 minutes. On my coach's own plans that came to about a third of a match each matchday (`npm run lab:learning -- 30`). For a man of 27 playing every match:

| Move | Second position, playing there | playing and training there | Main position, playing there | playing and training there |
|---|---|---|---|---|
| Left wing to right wing | 23 matches | 17 | 60 | 46 |
| Left back to centre back | 55 | 42 | 90 | 68 |
| Striker to central midfield | 78 | 59 | 112 | 85 |

Training alone, while he goes on playing his old position, is slow: 95 matchdays from left wing to right wing, and a striker never becomes a midfielder that way. Other clubs' coaches do not ask anyone to do this.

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

Our own last session is kept in the save as the squad was that day, so any drill can be watched again exactly as it went. `reelOf` in `src/match/reel.ts` takes every turn at a drill that day and cuts them together, one go each before anyone goes again, and stands the others in line. The line is only for show: nobody in it was there when the go was played.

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

Long runs and the gym then joined what every coach can choose, which left fewer days for everything else. Two things were changed to make up for it: there is a little of each drill after the gym, and strength comes a bit less readily for each attempt (`USUAL`). Ten matchdays in one world, just before and after:

| Age | Before | After |
|---|---|---|
| 16 to 18 | +1.12 | +1.05 |
| 19 to 20 | +1.07 | +1.04 |
| 21 to 22 | +0.82 | +0.81 |
| 23 to 24 | +0.55 | +0.54 |
| 25 to 28 | +0.16 | +0.16 |
| 29 to 32 | -0.08 | -0.08 |
| 33 and over | -0.67 | -0.66 |

For men under 25, stamina went from +0.68 to +0.80, strength from +0.79 to +0.81 and pace from +0.74 to +0.69. Nothing else moved by more than 0.05. The likely eleven still had 88% of their energy on the day of the match.

When box jumps and long throws joined the gym and sessions were fitted to 90 minutes, jumping was made to come a little less readily (`USUAL`). Ten matchdays before and after agreed to within 0.01 at every age, and to within 0.03 for every skill.

When the long run became a timed 5 km, the gym session became squats, box jumps and small-sided games, with no single goes at six other drills, and long throws moved to set pieces. Ten matchdays gave the same growth to within 0.02 at every age. Long shots came on slightly less (+0.30 against +0.36) and vision slightly more (+0.68 against +0.59).

With small-sided games, long shots and set pieces added, and the passing drill put right (every receiver past halfway had been given offside), ten matchdays gave the same growth to within 0.03 at every age.

After the engine learned its own judgements (PRs 108 and 110), how readily passing, technique, dribbling and heading come was set again (`USUAL`). Heading had slowed by 30% and the other three had sped up by 10 to 25%. Ten matchdays now give the same growth as before to within 0.04 at every age and skill, apart from jumping (0.09 slower).

Over two whole seasons the average first division side went from 68.9 to 70.4 and the second from 63.7 to 64.9. Under the old formula both ended within 0.3 of that. Habits stayed as varied as they were.

`npm run lab:growth` shows what people try and how long training takes. When the engine changes how often things come off, check this table again.

## Who he trains against

On the engine after PR 110, 15 attackers from five clubs got past their club's best tackler 38% of the time and its weakest 57%, and learned about as much dribbling from six goes against either (2% less from the best one). Men learn most from what comes off about half the time, and the two are now on either side of that. So the partner to choose is one he beats about as often as not. After PR 36 it was 59%, 83% and about 15% more from the best one.
