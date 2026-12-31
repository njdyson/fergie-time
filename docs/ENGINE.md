# How the match engine works

The idea comes from the original brief: one decision model for everybody, bent by who each player is. Goals, mistakes, upsets and feuds have to come out of that. Nothing in the engine says "now there is a chance".

## One tick

The match runs at ten ticks a second for a full ninety minutes and stoppages, about 57,000 ticks. Each tick, in order:

1. The man on the ball acts, or finishes the kick he had started. Anyone close enough may challenge him.
2. If the ball is free it moves: gravity, air drag, bounce, rolling friction. Whoever it reaches may touch it.
3. The defending side shares out its jobs, about three times a second. Team-mates of the man on the ball think again, each at his own moment.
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
- **What the situation is worth** is how dangerous the spot is, how much room there would be, and how many opponents are still goalside.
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

## Without the ball

`src/engine/offball.ts`, `src/engine/defend.ts`

- **In possession** each player weighs holding his place, showing for the ball, running behind, or getting into the box. Role, tactics and discipline set where his place is; character sets how often he leaves it.
- **Out of possession** the side keeps sharing out jobs: who presses, who covers, who picks up which runner, where the line is. How well each man does his job depends on him.
- **Runners try to stay onside** as well as they can judge the line.

## Tactics

The levers do not add bonuses. Each moves something real, and costs something:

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
npm run lab:sense            # does each skill, trait and lever make a difference?
npm run lab:styles -- 40     # every style of play against every other
npm run lab:season           # play a whole season with the real engine
npm run lab:twins            # do identical players grow apart?
node --import tsx lab/chase.ts         # does going for it save matches?
node --import tsx lab/decades.ts 12    # many seasons, with dice for matches, to see if the world stays healthy
node --import tsx lab/tale.ts <seed>   # read one match as commentary
```

## What the lab says today

Measured on the engine as committed.

**Is it football?** 34 of 40 measures land in range over 300 matches between random sides and styles. Two full seasons played with the real engine, 511 matches each, gave 2.75 and 2.95 goals a game (the English top flight had 2.93 in 2024/25), home wins 47 to 48%, draws 21 to 22%, and top scorers on 23 and 30.

Still out of range, in the lab run:

| Measure | Here | Aim |
|---|---|---|
| Draws | 19.7% | 20 to 29% |
| Passes a match | 1,087 | 780 to 1,050 |
| Tackles won | 38.6 | 18 to 34 |
| Throw-ins | 53 | 30 to 48 |
| Offsides | 2.4 | 2.5 to 5.5 |
| Metres sprinted per outfielder | 563 | 150 to 450 |

The aims for goals, passes, ball in play, yellow cards, distance and sprinting were checked against published figures. **The rest are general knowledge of the game and have not been checked against data.** Treat them as a loose guide.

**Do identical teenagers become different footballers?** (`npm run lab:twins`) One 18-year-old midfielder was copied twelve times. Each copy spent 34 matches at a different club, then all twelve were put into the same side against the same opponents for 40 matches.

| Share of his actions | The twelve, after a season apart | Twelve untouched copies |
|---|---|---|
| Short passes | 61% to 84% | 70% to 74% |
| Long balls | 4% to 31% | 11% to 14% |
| Switches of play | 4% to 16% | 7% to 9% |

For those three, odd and even matches agree almost perfectly on who is who (correlation 0.98 to 1.00), so the difference is the player and not luck. For take-ons, carries and shots the twins did not separate reliably: a central midfielder does too few of them in one season for experience to tell.

**Is there one best style?** (`npm run lab:styles`) Seven styles, 110 matches for each pairing. Six average between -0.06 and +0.12 goals a match. All-out attack averaged -0.22; it was softened a little afterwards and still costs about 0.2 between equal sides. It is meant for chasing a game.

**Does chasing a game work?** (`lab/chase.ts`) From 364 positions a goal down after 70 minutes, carrying on saved the match 22% of the time, going for it 26%, shutting the door 17%. Going for it also let in more.
