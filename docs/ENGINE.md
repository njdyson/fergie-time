# How the match engine works

The idea comes from the original brief: one decision model for everybody, bent by who each player is. Goals, mistakes, upsets and feuds have to come out of that. Nothing in the engine says "now there is a chance".

## One tick

The match runs at ten ticks a second for a full ninety minutes and stoppages, about 57,000 ticks. Each tick, in order:

1. The man on the ball acts, or finishes the kick he had started. Anyone close enough may challenge him.
2. If the ball is free it moves: gravity, air drag, bounce, rolling friction. Whoever it reaches may touch it.
3. Everyone without the ball thinks again, each at his own moment. Sharp men look up more often.
4. Everyone moves. A player has a top speed, acceleration and momentum, so he cannot turn on the spot at a sprint. Players are solid: two who meet push each other apart, and the stronger gives less ground.
5. Once a second, moods settle, legs tire and the odd muscle goes. Once a minute, each manager has a look.
6. The referee checks the time.

## On the ball: one currency

`src/engine/onball.ts`

When a player has the ball he builds a list of things he could do: a pass to each team-mate he notices, a ball over the top, a cross, a run with it, taking a man on, a shot, holding it, getting rid. Every option is priced in the same currency, **how much it changes the chance of a goal**:

```
value = chance it works x what the new situation is worth x how much he fancies it
      - chance it fails x what losing it there would cost x how much he minds
```

- **Chance it works** is geometry. For a pass: can any opponent reach the line of the ball before it goes by, and how accurate is this player? He makes the estimate with noise, and weaker readers of the game are further off.
- **What the situation is worth** is how dangerous the spot is, how much room there would be, and how many opponents are still goalside. A man with poor vision misses options, and misjudges the ones he sees: the further away, the further out he is.
- **How much he fancies it** is where he stops being interchangeable. See below.

He then picks, usually but not always the best one. Composure and anticipation decide how often. Pressure makes everyone worse at it, some much more than others.

The options a player saw, with his own odds, are recorded. That is what the **Minds** button draws on the pitch: not a decoration, the actual numbers he used.

## Then he has to do it

`src/engine/kick.ts`, `src/engine/contact.ts`

Choosing a pass and hitting it are separate. The strike has error in direction and weight, from skill, pressure, tiredness, which foot it falls on, confidence, and how much the moment matters. The receiver has to control it. A heavy touch is a loose ball, and a loose ball belongs to whoever gets there. Even when he keeps it, a poor touch leaves the ball under his feet for up to most of a second, and until he has dug it out he can do nothing with it. Being crowded spoils the aim of a man with a poor touch or a hot head more than it does a cool, skilful one, and it narrows what he sees. So does having only just received it, unless he reads the game well enough to have looked already.

## What makes a player himself

| Layer | What it is | Does it change? |
|---|---|---|
| **Skills** (24) | What he can do: passing, pace, heading, reflexes. | Slowly, with age, training and minutes |
| **Mind** (12) | What he is like: risk, ego, directness, nerve, temper, work rate. | Barely |
| **Habits** (12) | What he has learned works for him: the through ball, the shot from range, the run behind. | Every match |
| **Places** | How at home he is in each position. | Every match |
| **Bonds** | How well he knows each team-mate. He sees a friend's run sooner. | Every match together |
| **Scars** | Opponents who got the better of him, or whom he got the better of. | Fades, but carries into the next meeting |

Habits are the interesting part. After an action comes off, or does not, he compares it with what he expected. A pleasant surprise makes him lean that way a little more; a nasty one, a little less. Two identical teenagers in different teams become different footballers (measured below). What everybody in his position learned that day is taken off first, so that lessons are about him and not about the game. You can see what each match taught your players on the page after it.

During a match he also carries confidence, frustration, tired legs and a running opinion of his direct opponent. A full back who has been beaten twice backs off, which gives the winger more room, which is how a good afternoon turns into a nightmare. Nothing scripts that.

Frustration builds from being robbed, fouled, flagged, denied and scored against. A short fuse means it hurts more and lasts longer, and an angry man dives in, strikes the ball worse and stops minding whether he loses it. Nerve is about moments: the last minutes of a close game, or simply a chance he ought to score.

Tired legs go first. Pace, strength, tackling and dribbling suffer more from tiredness than passing or finishing.

## Playing him somewhere else

`takeUp` in `src/engine/mind.ts`, `src/world/places.ts`

Nobody kicks the ball worse for being out of position. Each player carries a map of how at home he is in every position, and in one he does not know three things happen:

- **He reads it late.** Anticipation, positioning, marking, concentration and vision are worth up to 40% less to him. Those feed most decisions, so he sees less, judges worse and reacts later.
- **His feet remember the old job.** He drifts part of the way back to where his best position stands, less so if he is disciplined. A striker in midfield ends up too far forward.
- **On the wrong flank he goes the way he always went.** He is slow to go round the outside or to cross with the other foot, and less sure of everything he does with the ball.

A change of position during a match counts from that moment, and the minutes in each are kept.

**How he settles.** Ninety minutes somewhere teach him 3% of what he still has to learn about it, more if he is young and less if he is old. What a job shares with another (`NEAR` in `roles.ts`) comes with it. What he no longer plays fades, much more slowly, and only down to what his new job keeps alive. At 92% it becomes a position he is known for; below 86% it stops being one; and when another has reached 97% and passed his old one, it is his main position. That also changes who he is compared with. For a man of 27 playing every match:

| Move | Second position after | Main position after |
|---|---|---|
| Left midfield to left wing | 8 matches | 62 |
| Left wing to right wing | 23 | 60 |
| Central to attacking midfield | 29 | 63 |
| Left back to centre back | 55 | 90 |
| Striker to central midfield | 78 | 112 |

**What it costs** (`npm run lab:places -- 200 wingers`, the same sheets and seeds with the men settled and not). Swapped wingers cross a third less (7.1 a match between them, not 10.6) and cut inside. No cost in expected goals could be measured: 0.04 a match, give or take 0.18. Swapped full backs cost 0.25, give or take 0.21.

Other managers allow for it when they pick a side (`useIn` in `src/world/brains.ts`). Over two seasons of 32 clubs, men spent under 1% of their minutes somewhere they hardly knew and about 12% somewhere close to their own. 36 second positions were gained and 6 men changed their main one, all between neighbouring jobs. No club ran short anywhere. Training for a position counts too, at about a third of the pace: see [TRAINING.md](TRAINING.md).

## Without the ball

`src/engine/offball.ts`, `src/engine/defend.ts`

The same currency runs through everything, so nobody is told what to do.

- **In possession** each player compares spots: his place, short for the ball, a pocket nearby, the space behind, the box. Each is worth the chance of getting the ball there times the danger of having it there, less what it costs his legs and the shape. Role, tactics and discipline set where his place is; character sets how often he leaves it.
- **Out of possession** each man prices the same few jobs by how much they would take off the other side's chance of a goal: go to the ball, get behind the man who has, pick somebody up, or keep his place. He discounts what a team-mate is already doing. A unit appears when they read each other well, and a hole appears when they do not. The unit slides across with the ball, but less and less the nearer it is to its own goal.
- **The back line** is not drawn by anybody. Each defender has his own idea of how far up to stand, from the orders, the ball, whether the man on it has time to look up, and the pace of whoever might run off him. He also watches the men beside him. Good readers of the game keep it straight, and a man playing everyone onside is one who did not.
- **One against one** a good defender goes to where his man is heading and is there first; a poor one runs at him. Going in is a bet: he weighs how likely he is to win the ball against what it costs to be beaten, which is less with a team-mate behind him and more in his own box. Once his man is getting past, it is now or never. Aggression and a lost temper make him take worse bets, and a booking makes a sensible man take fewer.
- **The size of the pitch** can be changed for small-sided games in training with `onPitch` (`src/engine/pitch.ts`). A new distance that means a share of the pitch should be multiplied by `LX` or `LY`; one that belongs to the ball or a body should not. `xgFrom` was fitted on full-size goals, so do not read much into chances in a small game. See [TRAINING.md](TRAINING.md).
- **How good a chance is** (`xgFrom` in `src/engine/pitch.ts`) was fitted to what went in over 5,111 shots played by the engine. It depends mostly on how much of the goal the player can see. Before that, players rated chances from beside the goal line far too highly and took about five such shots a match. Now it is about 0.4.
- **First-time finishes and headers** go through the same choice as any other ball.
- **Runners try to stay onside** as well as they can judge the line.
- **A man sees a run through.** Turning back costs him something, and the run he is already making counts for a little more than a new idea. Without that he changed his mind every second and walked in circles.
- **A marker stays on the goal side** of his man, close enough to matter and never in the same spot.
- **A man with nothing to do stands still** and looks up the pitch, not at the corner flag.

## Dead balls

`src/engine/rules.ts`

The taker decides roughly where the ball is going, stands behind it on that line, and runs in over the last second. He makes the real choice as he strikes it, from what he sees then. Throw-ins are taken from just outside the line.

## Tactics

The levers do not add bonuses. Each moves men, changes what they value or how hard they run, and costs something. There is no scripted drain for pressing: hard running and sharp turns cost energy whoever does them, and tired men are worse at everything.

| Lever | Changes | Costs |
|---|---|---|
| Defensive line | Where the back line stands | Space behind it |
| Pressing, counter-press | How many go to the ball, how far and how hard they run | Legs, in this match and the next, and gaps where they left |
| Marking | How tight, and how hard a man runs to stay with his | Legs, and the place he left |
| Tempo | How long players wait, how firmly they pass | Time to find the better option |
| Directness | How much forward ground is worth | Possession |
| Mentality | How many go forward, how much losing it matters | Men behind the ball |
| Width, compactness | Distances between players | Cover in one direction or the other |

How closely a player follows orders depends on his discipline.

## Fergie time

The referee adds time for what actually held the game up: goals, injuries, changes, time wasting. Then he interprets it. He lets a dangerous attack finish, within reason, and how much reason depends on the referee. A full house behind a home side one goal down has been known to help. Late in a close game nerve starts to matter: some players shrink and some grow.

## Who takes the penalty

The first of the manager's choices who is on the pitch (`takers` on the team sheet), and they go first in a shoot-out. Without any, the men settle it: finishing, ego and how confident they are on the day (`claims` in `rules.ts`). Nerve decides a good many penalties but has no say in who takes them, because nobody in the game can see it. The engine used to pick with it, which gave every side its best taker for nothing.

## Same seed, same match

All randomness comes from one small generator stored inside the match state, and the state is plain data. A match can be frozen, copied and resumed and will play out identically. Three features rest on that:

- **Changes during a match.** The whole match is played ahead in a worker. When you change something, it rewinds to that moment and plays on from there. Orders take effect when the passage you are watching ends, so you cannot pause a goal and undo it.
- **Forecasts.** The assistant copies the match as it stands, plays it to the end many times with and without your change, and counts. He cannot see the real future: his copies use different luck.
- **The lab.**

## The lab

The first version had 735 passing tests and 90% of its league matches finished 0-0. The tests checked parts, and nothing checked that the whole looked like football. So there is a lab:

```bash
npm run lab -- 160           # forty measurements against real football
npm run lab:audit effects 600 # what is each skill, trait and setting worth, does it show, and does one plan beat them all?
npm run lab:audit dials 600  # how much of each setting is too much?
npm run lab:audit plans 600  # does a plan pay more against the side it is meant for, and who should use the bold one?
node --import tsx lab/figures.ts      # after a season's worth of matches, how well does each figure find the men with the skill?
node --import tsx lab/who.ts # who is doing what without the ball, and how fast
npm run lab:odd -- 24        # how often do players share a spot, walk in circles or turn their backs on the play?
npm run lab:sense            # does each skill, trait and lever make a difference?
npm run lab:styles -- 40     # every style of play against every other
node --import tsx lab/tired.ts         # what does pressing cost in the matches after?
node --import tsx lab/block.ts 100     # what a deep block gives up, by kind of chance
npm run lab:season           # play a whole season with the real engine
npm run lab:twins            # do identical players grow apart?
node --import tsx lab/chase.ts         # does going for it save matches?
node --import tsx lab/decades.ts 12    # many seasons, with dice for matches, to see if the world stays healthy
node --import tsx lab/tale.ts <seed>   # read one match as commentary
```

## What the lab says today

Measured on the engine as committed.

**Is it football?** 35 of 40 measures land in range over 300 matches between random sides and styles. A full season played with the real engine, 511 matches, gave 2.85 goals a game (the English top flight had 2.93 in 2024/25), 45% home wins and 26% draws. The same season on the version before gave 2.81, 48% and 22%. Five seasons on recent versions ran from 2.53 to 2.87, so one season says little on its own.

Out of range, in the lab run:

| Measure | Here | Aim |
|---|---|---|
| Shots on target | 10.9 | 7.5 to 10.5 |
| Headed shots | 22% | 11 to 20% |
| Take-ons that come off | 59% | 40 to 58% |
| Aerial duels | 50 | 20 to 45 |
| Corners | 7.7 | 8 to 12 |

**Two faults in shooting, older than this version and not fixed yet.** Shots from far out go in too often: 5 to 6% from 25 to 32 metres and 8% from beyond that, where `xgFrom` says about 4%. And the best strikers score too many: the top scorer had 58 (from 40.3 expected) in 35 matches, and the same man 40 (from 33.0) in 30 on the version before.

**Do they move like people?** (`npm run lab:odd -- 24`) Each match, on average:

| | Before | Now |
|---|---|---|
| Opponents in the same spot, in play | 427 s | 11 s |
| Team-mates in the same spot, in play | 145 s | 5 s |
| Men walking in a circle | 153 | 59 |
| Corner takers with their back to the play | nearly every one | 1 in 40 |
| The same at free kicks | 13.8 | 2.9 |
| Facing the crowd with the ball near a line | 102 s | 73 s |
| Two opponents circling each other | 5 | 20 |

The last row got worse: men who used to pass through each other now have to go round. Those looked at closely were a marker and a runner jostling. Most of the men still facing the crowd are running with the ball.

The aims for goals, passes, ball in play, yellow cards, distance and sprinting were checked against published figures. **The rest are general knowledge of the game and have not been checked against data.** Treat them as a loose guide.

**What is a skill worth?** (`npm run lab:audit effects 500`, measured just before the last small change to finishing) Twenty points on the whole side, in expected goals a match, give or take 0.15: agility 0.50, pace 0.40, anticipation and technique 0.35, acceleration 0.32, concentration 0.31, tackling 0.29, passing 0.28, stamina 0.26, heading 0.22, vision 0.19, dribbling 0.18. The rest were too small to tell from luck in that run, finishing and the keeping skills among them.

**Can it be read from the figures?** (the same run) Matches needed to tell apart two men 30 points different, from one figure in their own numbers. For a midfielder: pace 4 (sprints), passing 14 (through balls), tackling 20 (tackles won), dribbling 38 (men taken on), vision 40 (through balls), stamina 62 (sprints), positioning 77 (tackles). For a winger: crossing 17, dribbling 24. For a centre half: tackling 16, heading 22. Those were measured before the figures below were added.

**Finishing and goalkeeping** (`node --import tsx lab/figures.ts`: one round of league matches, each played 30 times) How closely a figure agrees with the real quality after a season's worth of matches, where 1 is perfect and 0 is no use:

| Quality | Best figure | Next best |
|---|---|---|
| Finishing (86 men with 20 or more shots in the box) | Goals added in the box, 0.57 | Goals, 0.45 |
| Shot stopping (32 keepers) | Goals kept out, 0.66 | Share of shots on target saved, 0.56 |
| Heading at goal (61 men) | Goals added by heading, 0.59 | not compared |
| Long shots (90 men) | Goals added from range, 0.32 | not compared |

Finishing counts for more than it used to (measured on the previous version): from the same places in the box, the best quarter of finishers' shots are worth 2.2 times the worst quarter's, up from 1.7. A shot that is not caught clean loses pace as well as direction, and a good finisher more often sees which side the keeper has left. Nerve and temper are still hard to see in anybody.

**Does a one-on-one defender stand out?** (`node --import tsx lab/drills.ts none beat tackle`) The worst, middling and best of 60 defenders stop the same dribbler 31%, 51% and 73% of the time. After 100 tries the order agrees with their real quality at 0.87. Tackling decides it most, then pace. In the seventh round pace had crept up on it, because a beaten man rarely tried a tackle. Now the last man does, and one with a team-mate behind him leaves it. Over a season of matches the share of tackles won agrees with tackling at 0.69 for centre backs, 0.84 for full backs and 0.78 in midfield; that was much the same before.

**Do vision, nerve and temper show?** Two equal sides, one with 80 and the other with 40, over 200 matches on the previous version (not measured again since):

| | Goals | Expected goals | What else |
|---|---|---|---|
| Vision | +0.58, give or take 0.25 | +0.36, give or take 0.11 | 6 more through balls, 2.5 more chances made |
| Nerve | +0.28, give or take 0.23 | +0.13, give or take 0.12 | |
| Temper | +0.24, give or take 0.24 | +0.20, give or take 0.14 | 1.6 more fouls |

That is a whole side 40 points apart. In one man, nerve and temper still take hundreds of matches to see.

**Does each setting have a price?** (`npm run lab:audit dials 300`) Expected goals against the middle setting, give or take 0.12:

| Setting | At 10 | At 30 | At 70 | At 90 |
|---|---|---|---|---|
| Mentality | -0.60 | -0.25 | +0.15 | +0.20 |
| Defensive line | -0.37 | -0.14 | +0.05 | 0.00 |
| Pressing | -0.63 | -0.22 | +0.04 | -0.09 |
| Marking | -0.23 | -0.10 | +0.06 | +0.09 |
| Compactness | -0.13 | -0.03 | -0.04 | -0.14 |
| Directness | -0.04 | +0.01 | -0.07 | -0.19 |

The tightest marking came out at -0.19 in a run just before some small changes to how players bump into each other, so whether it costs anything is not settled. Counter-pressing, tempo and width are close to flat. Attacking beats sitting back, and is meant to: the owner's view is that it does in real life. A very high line costs nothing that can be measured against an ordinary side. What it costs depends on who you play (below).

**What does hard pressing cost?** Hardly pressing is worse than the middle setting. Pressing harder than that gains nothing in one match, and it takes more out of the legs. The same eleven played three matches in ten days against fresh opponents (`lab/tired.ts`, 44 runs each, on the version before this one), in expected goals, give or take about 0.3:

| Pressing | First match | Second | Third | Legs at the start of the third |
|---|---|---|---|---|
| 20 | -0.15 | -0.85 | -1.47 | 72% |
| 50 | +0.16 | -0.45 | -1.70 | 66% |
| 90 | +0.21 | -1.01 | -1.88 | 61% |

The legs are certain. That the hard pressers do worse by the third match is likely but not proven: the gap was 0.41, give or take 0.47, here and 0.82, give or take 0.42, on a version just before.

**Does a crowd bother a poor touch more?** Yes. With opponents right on top of the man in his own half, a side poor on the ball loses it within a few seconds 22 to 25% of the time and a good one 11 to 13%. But pressing a poor side was not worth more than pressing a good one. They give it away to a side that sits off as well.

**Is there one best plan?** No. The plan the audit recommends (attack, high line, press, mark tight) came out between -0.46 and +0.02 expected goals against the seven preset styles, give or take about 0.3 (previous version). Whether to go for it depends on who you have (`npm run lab:audit plans 300 hands`), in expected goals against playing it straight:

| Your side | Going for it | Sitting in and countering | Give or take |
|---|---|---|---|
| An even game | +0.20 | -0.22 | 0.32 |
| Men who can run all day | +0.26 | -0.05 | 0.31 |
| Men who tire | +0.15 | -0.01 | 0.32 |
| Much the weaker side | -0.51 | -0.10 | 0.38 |

Only the last row is clear of luck: a much weaker side should not go for it.

**Does the right plan beat the right opponent?** (`npm run lab:audit plans`, on the previous version, 300 to 600 matches a question; the width row had 1,280 of its own) The extra a plan earns against the side it is meant for, in expected goals:

| Plan | Extra |
|---|---|
| Fast forwards against a high line | +0.41, give or take 0.32 |
| Pressing men who are poor on the ball | -0.09, give or take 0.35, and -0.18, give or take 0.37, while this version was being made (nothing) |
| Sitting deep against fast forwards | +0.11, give or take 0.31, and +0.43, give or take 0.32, in a second set of matches |
| Going long against a high press | +0.17, give or take 0.40 (not proven) |
| Width against a narrow side | +0.15, give or take 0.18 (not proven) |
| Width against men weak in the air | +0.05, give or take 0.47 (nothing) |

Width is plain to see in the figures even where it is not proven in goals: against a narrow side, going from narrow to wide takes crosses from 15 to 21 a match and switches from 23 to 40.

**What does a deep block do?** (`lab/block.ts`, 80 matches) It concedes more than an ordinary side, 1.69 expected goals against 1.29, mostly headers and shots from range, and creates less than half as much (0.58 against 1.40). Its reward is against pace, and for much the weaker side.

**Do identical teenagers become different footballers?** (`npm run lab:twins`, measured on the previous version of the engine) One 18-year-old midfielder was copied twelve times. Each copy spent 34 matches at a different club, then all twelve were put into the same side against the same opponents for 40 matches.

| Share of his actions | The twelve, after a season apart | Twelve untouched copies |
|---|---|---|
| Short passes | 72% to 88% | 72% to 76% |
| Long balls | 3% to 18% | 9% to 12% |
| Switches of play | 1% to 7% | 3% to 4% |

For those three, odd and even matches agree on who is who (correlation 0.90 to 0.96), so the difference is the player and not luck.

**Is there one best style?** (`npm run lab:styles -- 40`, also the previous version) Before the last adjustments, six of the seven styles averaged between -0.02 and +0.15 goals a match. Sit and spring averaged -0.34; its settings were then changed and it came out at -0.05 expected goals.

**Does chasing a game work?** (`lab/chase.ts`, also the previous version) From 135 positions a goal down after 70 minutes, carrying on saved the match 20% of the time, going for it 23%, shutting the door 12%. The gap between the first two is within luck.
