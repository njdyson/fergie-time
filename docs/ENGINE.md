# How the match engine works

The idea comes from the original brief: one decision model for everybody, bent by who each player is. Goals, mistakes, upsets and feuds have to come out of that. Nothing in the engine says "now there is a chance".

## One tick

The match runs at ten ticks a second for a full ninety minutes and stoppages, about 57,000 ticks. Each tick, in order:

1. The man on the ball acts, or finishes the kick he had started. Anyone close enough may challenge him.
2. If the ball is free it moves: gravity, air drag, bounce, rolling friction. Whoever it reaches may touch it.
3. Everyone without the ball thinks again, each at his own moment. Sharp men look up more often.
4. Everyone moves. A player has a top speed, acceleration and momentum, so he cannot turn on the spot at a sprint.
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

Choosing a pass and hitting it are separate. The strike has error in direction and weight, from skill, pressure, tiredness, which foot it falls on, confidence, and how much the moment matters. The receiver has to control it. A heavy touch is a loose ball, and a loose ball belongs to whoever gets there.

## What makes a player himself

| Layer | What it is | Does it change? |
|---|---|---|
| **Skills** (24) | What he can do: passing, pace, heading, reflexes. | Slowly, with age, training and minutes |
| **Mind** (12) | What he is like: risk, ego, directness, nerve, temper, work rate. | Barely |
| **Habits** (12) | What he has learned works for him: the through ball, the shot from range, the run behind. | Every match |
| **Bonds** | How well he knows each team-mate. He sees a friend's run sooner. | Every match together |
| **Scars** | Opponents who got the better of him, or whom he got the better of. | Fades, but carries into the next meeting |

Habits are the interesting part. After an action comes off, or does not, he compares it with what he expected. A pleasant surprise makes him lean that way a little more; a nasty one, a little less. Two identical teenagers in different teams become different footballers (measured below). What everybody in his position learned that day is taken off first, so that lessons are about him and not about the game. You can see what each match taught your players on the page after it.

During a match he also carries confidence, frustration, tired legs and a running opinion of his direct opponent. A full back who has been beaten twice backs off, which gives the winger more room, which is how a good afternoon turns into a nightmare. Nothing scripts that.

Frustration builds from being robbed, fouled, flagged, denied and scored against. A short fuse means it hurts more and lasts longer, and an angry man dives in, strikes the ball worse and stops minding whether he loses it. Nerve is about moments: the last minutes of a close game, or simply a chance he ought to score.

Tired legs go first. Pace, strength, tackling and dribbling suffer more from tiredness than passing or finishing.

## Without the ball

`src/engine/offball.ts`, `src/engine/defend.ts`

The same currency runs through everything, so nobody is told what to do.

- **In possession** each player compares spots: his place, short for the ball, a pocket nearby, the space behind, the box. Each is worth the chance of getting the ball there times the danger of having it there, less what it costs his legs and the shape. Role, tactics and discipline set where his place is; character sets how often he leaves it.
- **Out of possession** each man prices the same few jobs by how much they would take off the other side's chance of a goal: go to the ball, get behind the man who has, pick somebody up, or keep his place. He discounts what a team-mate is already doing. A unit appears when they read each other well, and a hole appears when they do not. Only the height of the back line is set for the whole side. The unit slides across with the ball, but less and less the nearer it is to its own goal.
- **One against one** the defender stays on his feet while his man is in front of him and goes in when he is getting past, less eagerly with a team-mate behind him, in his own box or on a booking.
- **First-time finishes and headers** go through the same choice as any other ball.
- **Runners try to stay onside** as well as they can judge the line.

## Tactics

The levers do not add bonuses. Each moves men or changes what they value, and costs something. There is no scripted drain for pressing: hard running and sharp turns cost energy whoever does them, and tired men are worse at everything.

| Lever | Changes | Costs |
|---|---|---|
| Defensive line | Where the back line stands | Space behind it |
| Pressing, counter-press | How many go to the ball, and how far | Legs, and gaps where they left |
| Tempo | How long players wait, how firmly they pass | Time to find the better option |
| Directness | How much forward ground is worth | Possession |
| Mentality | How many go forward, how much losing it matters | Men behind the ball |
| Width, compactness | Distances between players | Cover in one direction or the other |

How closely a player follows orders depends on his discipline.

## Fergie time

The referee adds time for what actually held the game up: goals, injuries, changes, time wasting. Then he interprets it. He lets a dangerous attack finish, within reason, and how much reason depends on the referee. A full house behind a home side one goal down has been known to help. Late in a close game nerve starts to matter: some players shrink and some grow.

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
node --import tsx lab/who.ts # who is doing what without the ball, and how fast
npm run lab:sense            # does each skill, trait and lever make a difference?
npm run lab:styles -- 40     # every style of play against every other
node --import tsx lab/block.ts 100     # what a deep block gives up, by kind of chance
npm run lab:season           # play a whole season with the real engine
npm run lab:twins            # do identical players grow apart?
node --import tsx lab/chase.ts         # does going for it save matches?
node --import tsx lab/decades.ts 12    # many seasons, with dice for matches, to see if the world stays healthy
node --import tsx lab/tale.ts <seed>   # read one match as commentary
```

## What the lab says today

Measured on the engine as committed.

**Is it football?** 36 of 40 measures land in range over 300 matches between random sides and styles. The sides in this run are now as good, and as unevenly matched, as the ones that meet in a season; they used to be further apart, which made for more goals and fewer draws than the league had. A full season played with the real engine, 511 matches, gave 2.78 goals a game (the English top flight had 2.93 in 2024/25), 47% home wins and 23% draws.

Still out of range, in the lab run:

| Measure | Here | Aim |
|---|---|---|
| Home wins (47% in the season) | 50% | 39 to 48% |
| Tackles won | 34.4 | 18 to 34 |
| Aerial duels | 46.9 | 20 to 45 |
| Goals after 75 minutes | 18.9% | 20 to 31% |

The aims for goals, passes, ball in play, yellow cards, distance and sprinting were checked against published figures. **The rest are general knowledge of the game and have not been checked against data.** Treat them as a loose guide.

**What is a skill worth?** (`npm run lab:audit effects 500`, measured just before the last change to tiredness) Twenty points on the whole side, in expected goals a match, give or take 0.14: pace 0.62, stamina and dribbling 0.38, concentration 0.37, marking and technique 0.32, agility and acceleration 0.29, anticipation 0.28, passing and tackling 0.23, strength 0.20, jumping 0.19. Finishing shows in goals (0.26) and not in chances, as it should. Positioning, vision, crossing, heading, long shots and the keeping skills were too small to tell from luck in that run. In a man's own numbers, pace shows in 3 to 5 matches, passing in about 20, tackling and dribbling in about 20 to 30, a midfielder's vision in about 40.

**Do vision, nerve and temper show?** Two equal sides, one with 80 and the other with 40, over 200 matches on the previous version (100 matches on this one agree about vision; nerve and temper were within luck):

| | Goals | Expected goals | What else |
|---|---|---|---|
| Vision | +0.58, give or take 0.25 | +0.36, give or take 0.11 | 6 more through balls, 2.5 more chances made |
| Nerve | +0.28, give or take 0.23 | +0.13, give or take 0.12 | |
| Temper | +0.24, give or take 0.24 | +0.20, give or take 0.14 | 1.6 more fouls |

That is a whole side 40 points apart. In one man, nerve and temper still take hundreds of matches to see.

**Does each setting have a price?** (`npm run lab:audit dials 300`) Expected goals against the middle setting, give or take 0.14:

| Setting | At 10 | At 30 | At 70 | At 90 |
|---|---|---|---|---|
| Mentality | -0.33 | -0.12 | +0.02 | -0.06 |
| Defensive line | -0.46 | -0.11 | -0.13 | -0.49 |
| Pressing | -0.33 | -0.12 | +0.04 | -0.01 |
| Compactness | -0.13 | -0.07 | +0.09 | +0.20 |
| Tempo | +0.08 | +0.01 | +0.05 | +0.17 |
| Directness | -0.03 | +0.01 | -0.07 | -0.21 |

Counter-pressing, width and marking are within luck of flat. Attacking and pressing beat sitting back, and are meant to: the owner's view is that attacking does in real life. Past the middle they stop paying.

**Is there one best plan?** Not for everybody. The plan the audit recommends is attack, press, stay compact, mark tight and play quickly. Between equal sides it gained 0.33 expected goals on average against the preset styles (measured on the previous version). Whether to use it depends on who you have (`npm run lab:audit plans 360 hands`), in expected goals against playing it straight:

| Your side | Going for it | Sitting in and countering | Give or take |
|---|---|---|---|
| An even game | +0.38 | +0.13 | 0.31 |
| Men who can run all day | +0.32 | -0.23 | 0.32 |
| Men who tire | +0.10 | +0.10 | 0.33 |
| Much the weaker side | -0.39 | +0.44 | 0.36 |

**Does the right plan beat the right opponent?** (`npm run lab:audit plans 300`, on the previous version) The extra a plan earns against the side it is meant for, in expected goals:

| Plan | Extra |
|---|---|
| Fast forwards against a high line | +0.72, give or take 0.50 |
| Sitting deep against fast forwards | +0.60, give or take 0.45 |
| Pressing men who are poor on the ball | +0.45, give or take 0.47 (not proven) |
| Going long against a high press | +0.26, give or take 0.45 (not proven) |
| Width against men weak in the air | +0.08, give or take 0.43 (nothing) |
| Width against a narrow side | -0.12, give or take 0.43 (nothing) |

**What does a deep block do?** (`lab/block.ts`, 80 matches) It faces about 20 shots instead of 14, more of them headers and shots from range, and each is worth about a third less (0.067 against 0.099 expected goals). In total it concedes about the same as an ordinary side, and it creates less than half as much. Its reward is against pace, and for much the weaker side.

**Do identical teenagers become different footballers?** (`npm run lab:twins`, measured on the previous version of the engine) One 18-year-old midfielder was copied twelve times. Each copy spent 34 matches at a different club, then all twelve were put into the same side against the same opponents for 40 matches.

| Share of his actions | The twelve, after a season apart | Twelve untouched copies |
|---|---|---|
| Short passes | 72% to 88% | 72% to 76% |
| Long balls | 3% to 18% | 9% to 12% |
| Switches of play | 1% to 7% | 3% to 4% |

For those three, odd and even matches agree on who is who (correlation 0.90 to 0.96), so the difference is the player and not luck.

**Is there one best style?** (`npm run lab:styles -- 40`, also the previous version) Before the last adjustments, six of the seven styles averaged between -0.02 and +0.15 goals a match. Sit and spring averaged -0.34; its settings were then changed and it came out at -0.05 expected goals.

**Does chasing a game work?** (`lab/chase.ts`, also the previous version) From 135 positions a goal down after 70 minutes, carrying on saved the match 20% of the time, going for it 23%, shutting the door 12%. The gap between the first two is within luck.
