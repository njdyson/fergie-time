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

## Where the judgements come from

Nothing in the two files below is a rule about when to shoot, cross or press. They are what sides found out by playing each other, and every player bends them his own way.

- **What a spot is worth, and how often an idea comes off** (`src/engine/worth.data.ts`, written by `lab/learn.ts`). The lab plays matches, looks at how many goals followed from having the ball in each place, in how much room, and at how often each kind of pass or run came off next to how it had looked. Then it plays again with players who know that. The defenders' sums come from the same place (`lab/guard.ts`).
- **How a side leans** (`src/engine/ways.ts`, moved by `lab/evolve.ts`). How high the line stands, how wide the attack is, how soon a man under pressure wants rid of the ball, how much anyone fancies a cross. Sides with slightly different leanings play each other a few hundred at a time, and what goes with making the better chances is kept.
- **What a body can do** (`src/engine/body.ts`). How fast a man runs with the ball, how far off line a hurried pass goes, what it costs to turn round, how well one man shields it from another. Some are set by hand and checked against what then happens on the pitch; the rest the same lab steers until the matches look like real ones.

**One part of this is top down, and it is worth knowing.** Left entirely to themselves, sides drift towards direct, end-to-end football with the line high and everyone forward. In this engine that truly wins. So where two ways of playing come out about equal, `evolve.ts` leans towards the one real sides use. The settings a manager can order about (the line, how many go forward, how deep and wide the block is) are left out of that, and move only by winning.

After a change to what bodies can do: refit `xgFrom` (and `par` in `kick.ts`), run `lab/learn.ts` once, then `lab/evolve.ts` for about ten rounds of a minute or so each. Learning alone makes everybody too direct, because it prices one choice at a time, and waiting a moment longer always looks harmless.

```bash
node --import tsx lab/learn.ts 160 0.7                 # relearn what spots and ideas are worth
node --import tsx lab/evolve.ts 10 240 <state file>    # let leanings be settled by results
node --import tsx lab/tryout.ts 60 base goIn=.02       # what matches look like with another number in either file
node --import tsx lab/against.ts 90 '{"lineBase":5}'   # one leaning against the ordinary side; B='{"shield":0}' changes the bodies
node --import tsx lab/pays.ts cross 50                 # what an idea brings when it is tried on purpose
```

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
- **A beaten man is beaten.** For about a second he is on his heels (`beat`, `stranded` in `body.ts`) while the other one runs on to the ball he has knocked past him (`away`, `burst`). Nobody near him counts as pressure until he is back on his feet. Before this he was still at the dribbler's elbow a second later, the dribbler hurried his pass, and beating your man was worth next to nothing.
- **A man through on goal runs at it.** The man on the ball used to think six metres ahead, one short carry at a time, and had learned that short carries hardly pay. So a forward with nobody between him and the keeper slowed from 7 to 2 metres a second, waited for the defence and passed it back. Now he also sees the whole run (`drive` in `onball.ts`): could he get to a shooting position before any of them gets to him, and what is it worth there? With open grass in front of him he keeps most of his pace (`openField` in `body.ts`), and a man chasing at his shoulder slows him less than one in front.
- **Not pressing means waiting.** The pressing setting decides how high up the pitch a side takes an interest in the ball (`engage` in `offball.ts`): from about 60 metres from its own goal when told to sit off, to everywhere when told to press. Before this, a side told not to press still had 8 or 9 men in the other half while the opponents' centre backs had the ball; now it has about 4. When one man goes to the ball, the others near it shut off whoever he could give it to (`hunt` in `defend.ts`), the more so the harder they press.
- **They know who can hurt them.** Each side sizes up the other's eleven against each other (`sizeUp` in `mind.ts`), and the more a man can do the closer he is watched (`marked` in `ways.ts`). A side that stops doing it is worse off by 0.16 expected goals a match, give or take 0.16. Rushing the men who are poor on the ball was tried the same way and gained nothing, so it is not there.
- **A team-mate who has the beating of his man** is looked for a little more (`mismatch`). It is small because it was measured: over 84,000 receptions, what followed hardly depended on it except with the marker within three metres.
- **One man goes to the ball.** A second who cannot be there sooner sees nothing in it for him (`mine` in `defend.ts`), and sticking with a job counts for nothing once it is somebody else's. The man backing him up stands five to eight metres behind, and the rest hold their places up to `ROOM` (9 m) from the ball, minding the men round it. All of this fades in front of their own goal (`clear`), where it takes more than one man to shut out a shot: without that a season had 3.14 goals a game. In the version of 2 January (PR 108, and 110 after it) the learned urge to press was multiplied onto what was left of a job already taken, so two or more went 56% of the time and three of them stood round the ball for a second about 90 times a match. `npm run lab:odd` and `gather.test.ts` watch for it.
- **The size of the pitch** can be changed for small-sided games in training with `onPitch` (`src/engine/pitch.ts`). A new distance that means a share of the pitch should be multiplied by `LX` or `LY`; one that belongs to the ball or a body should not. `xgFrom` was fitted on full-size goals, so do not read much into chances in a small game. See [TRAINING.md](TRAINING.md).
- **How good a chance is** (`xgFrom` in `src/engine/pitch.ts`) was fitted to what went in over about 8,000 shots played by the engine. It depends on how much of the goal the player can see, how far off he is and how hard he is pressed. Nobody is told what a shot is worth in real football. Before that, players rated chances from beside the goal line far too highly and took about five such shots a match. Now it is about 0.4.
- **A cross has an arc** (`hang` in `pitch.ts`). It used to come in at about head height all the way, and the first defender cut out half of them in under a second. Over 2,400 crosses, attackers now get there first 50% of the time against backs who are poor in the air and 41% against good ones. From corners it is 83% and 43%, and the chances are worth nearly twice as much. In open play they are hardly better (2.5 goals per 100 crosses against 2.0, within luck), because players cross to a man who is free and only one cross in four or five ends with two men going up.
- **Nobody clears it where he cannot see** (`clearing` in `pitch.ts`). Running back at his own goal a man cannot hook the ball up the pitch. He helps it on, out for a throw or a corner.
- **Tried for more corners, and not there because it changed nothing:** full backs going to ground to block a cross, a defender in trouble choosing to put it behind, the nearest man going up with whoever a cross is for, and much closer marking in the box. Defenders on the ball near their own goal keep it 84% of the time with a man right on them, which may be the real reason there are so few.
- **First-time finishes and headers** go through the same choice as any other ball.
- **Runners try to stay onside** as well as they can judge the line, and go flat out only once the ball is on its way.
- **Nobody runs through a man.** One stood in the way slows the man on the ball, who has to pass, go round or take him on. Standing over it he can shield it from one opponent but not from two, and strength decides how well.
- **Turning round costs time.** A defender facing the ball has to get his hips round before he can chase a ball over his head. That, and through balls which a runner can meet without breaking stride, are what a high line risks.
- **Running back or boxed in by the line, he gets closed down.** A defender usually stands off for fear of being beaten. A man heading for his own goal cannot beat anybody, so that is when he gets tight.
- **Hanging on has a price** (`linger` in `ways.ts`). One more moment on the ball always looks harmless, so for each second after the first few, with somebody near, he fancies it less. Without it centre backs ran up and down the touchline for ten seconds at a time, and every average still looked like football. With nobody to pass to it does not count.
- **A man clear of the defence does not stop to look up.** With nobody near and most of the other side behind the ball he takes his time.
- **A man sees a run through.** Turning back costs him something, and the run he is already making counts for a little more than a new idea. Without that he changed his mind every second and walked in circles.
- **A marker stays on the goal side** of his man, close enough to matter and never in the same spot.
- **A man with nothing to do stands still** and looks up the pitch, not at the corner flag.

## Dead balls

`src/engine/rules.ts`

The taker decides roughly where the ball is going, stands behind it on that line, and runs in over the last second. He makes the real choice as he strikes it, from what he sees then. Throw-ins are taken from just outside the line.

For a kick-off each side stands in the formation its manager drew, folded into its own half. It used to send every man to his place in open play and stop him at the halfway line, which left nine of them on one straight line.

## Tactics

The levers do not add bonuses. Each moves men, changes what they value or how hard they run, and costs something. There is no scripted drain for pressing: hard running and sharp turns cost energy whoever does them, and tired men are worse at everything.

| Lever | Changes | Costs |
|---|---|---|
| Defensive line | Where the back line stands | Space behind it |
| Pressing, counter-press | How high up a side starts to hunt, how many go to the ball, how far and how hard they run | Legs, in this match and the next, and gaps where they left |
| Marking | How tight, and how hard a man runs to stay with his | Legs, and the place he left |
| Tempo | How long players wait, how firmly they pass | Time to find the better option |
| Directness | How much forward ground is worth | Possession |
| Mentality | How many go forward, how much losing it matters | Men behind the ball |
| Where to attack | Where men stand, and who the man on the ball looks for first (`ordered` in `ways.ts`) | They see it coming: pulled much harder than this, a side creates less |
| Width, compactness | Distances between players | Cover in one direction or the other |

How closely a player follows orders depends on his discipline. The assistant running a side keeps to the plan it started with until what he sees says the other flank is the one being won. He used to drop it after 18 minutes.

## Fergie time

The referee adds time for what actually held the game up: goals, injuries, changes, time wasting. Then he interprets it. He lets a dangerous attack finish, within reason, and how much reason depends on the referee. A full house behind a home side one goal down has been known to help. Late in a close game nerve starts to matter: some players shrink and some grow.

## Who takes the penalty

The first of the manager's choices who is on the pitch (`takers` on the team sheet), and they go first in a shoot-out. Without any, the men settle it: finishing, ego and how confident they are on the day (`claims` in `rules.ts`). Nerve decides a good many penalties but has no say in who takes them, because nobody in the game can see it. The engine used to pick with it, which gave every side its best taker for nothing.

## Same seed, same match

All randomness comes from one small generator stored inside the match state, and the state is plain data. A match can be frozen, copied and resumed and will play out identically. Three features rest on that:

- **Changes during a match.** The whole match is played ahead in a worker. When you change something, it rewinds to that moment and plays on from there. Orders take effect when the passage you are watching ends, so you cannot pause a goal and undo it.
- **Forecasts.** The assistant copies the match as it stands, plays it to the end many times with and without your change, and counts. He cannot see the real future: his copies use different luck.
- **The lab.**

## Going back to the old engine

On 2 January 2027 players started judging by what matches taught them (PR 108). The merge on `main` is titled **NEW ENGINE, 2 January 2027**, and `796a34c` is the last version before it. To undo only the engine and keep everything merged since, work on a branch:

```
git revert -m 1 $(git log origin/main --merges --grep="^NEW ENGINE, 2 January 2027" --format=%H)
```

Later engine rounds build on the new one, so undo those first, newest first. Each merge is marked in the same way:

| Title of the merge on `main` | What it was | Last version before it |
|---|---|---|
| NEW ENGINE, 2 January 2027 | Players judge by what matches taught them (PR 108) | `796a34c` |
| ENGINE, OPPONENT ROUND, 2 January 2027 | Who you play matters, a beaten man is beaten (PR 110) | the merge's first parent |
| ENGINE, CROWDING, 2 January 2027 | One man goes to the ball, kick-offs in formation (PR 119) | the merge's first parent |
| ENGINE, STUCK BALL, 2 January 2027 | A shot that runs out of pace is anybody's ball, and the referee steps in if the ball ever stays put (PR 123) | the merge's first parent |
| ENGINE, CROSSES, 2 January 2027 | Crosses with an arc, and nobody clears it where he cannot see (PR 126) | the merge's first parent |
| ENGINE, STYLES, 2 January 2027 | A man through on goal runs at it, a side that is not pressing drops off and waits (PR 132) | the merge's first parent |

**Keep the stuck ball fix whatever else is undone.** The old engine had the fault too: in about one match in 75 a weak shot rolled to a stop short of the line, still counted as a shot in flight that nobody may touch, and both sides stood over it until the whistle. `npm run lab:stuck` looks for it: none in 1,500 matches now.

Undoing the opponent round alone also brings back a fault in training, where the ball was struck the instant it arrived: keep `give` in `src/world/drills.ts` as it is now.

Careers and film are stored the same way in both: a career was played on in the new engine, then the old one, then the new one again, saved and opened each time.

## The lab

The first version had 735 passing tests and 90% of its league matches finished 0-0. The tests checked parts, and nothing checked that the whole looked like football. So there is a lab:

```bash
npm run lab -- 160           # forty-two measurements against real football
npm run lab:audit effects 600 # what is each skill, trait and setting worth, does it show, and does one plan beat them all?
npm run lab:audit dials 600  # how much of each setting is too much?
npm run lab:audit plans 600  # does a plan pay more against the side it is meant for, and who should use the bold one?
node --import tsx lab/figures.ts      # after a season's worth of matches, how well does each figure find the men with the skill?
node --import tsx lab/who.ts # who is doing what without the ball, and how fast
npm run lab:clash -- 1500 /tmp/clash.json   # which settings pay more against which kind of side? eight minutes
npm run lab:odd -- 24        # how often do players share a spot, walk in circles or turn their backs on the play?
node --import tsx lab/range.ts 300     # how often do shots go in, by distance?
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

Measured on this version unless it says otherwise; The skill effects, goals by distance, the price of each setting, matches needed to tell men apart, crowding, right plan against the right opponent, deep block, identical teenagers, styles and chasing a game are all from older versions and have not been repeated.

**Is it football?** 35 to 38 of 42 measures land in range, run to run, over 220 matches between random sides and styles. A full season played with the real engine, 511 matches, gave 2.77 goals a game (the English top flight had 2.93 in 2024/25), 49% home wins and 22% draws. Seasons on near-identical engines differ by up to 0.5 goals, so one says little on its own.

Out of range, in the last lab run:

| Measure | Here | Aim |
|---|---|---|
| Crosses | 19.3 | 22 to 42 |
| Corners | 5.9 | 8 to 12 |
| Offsides | 1.7 | 2.5 to 5.5 |
| Goals after 75 minutes | 19.7% | 20 to 31% |
| Tackles won | 34.2 | 18 to 34 |
| Passes cut out | 95.2 | 30 to 95 |
| Spells of 8 s on the ball | 15.5 | 0 to 15 |

**Averages can hide a great deal.** Every total above looked right while, about 77 times a match, somebody ran up and down the touchline with the ball for eight seconds or more. It was only seen by drawing a few passages. Two rows now watch for it: spells of eight seconds on the ball (about 14 a match, anywhere on the pitch) and the share of time on the ball within four metres of a touchline (15%; it was 24% in the version before this one). The ranges for both are guesses, not data.

**Do shots go in as often as they should, from everywhere?** (`node --import tsx lab/range.ts 190`, about 5,000 shots) In the Premier League [14.7% of shots inside the box went in and 4.2% from outside](https://theanalyst.com/articles/premier-league-2024-25-shot-data) in 2024/25, and [6.6% of direct free kicks and 75.6% of penalties](https://blogarchive.statsbomb.com/articles/soccer/premier-league-shot-benchmarks/) over an earlier five seasons. Shots from 11 to 25 metres now go in a little less often than they should.

| Shot with the foot from | Went in |
|---|---|
| 0 to 6 m | 21% |
| 6 to 11 m | 15% |
| 11 to 16 m | 7% |
| 16 to 20 m | 3% |
| 20 to 25 m | 2% |
| 25 to 30 m | 3% |
| Further | 1% |
| Header | 7% |
| Free kick at goal | 7% |
| Penalty | 87% (37 taken) |

Four things in the engine decide this. A keeper's dive only goes so far, and time beyond that used to be worth nothing to him; now he moves his feet first. From very close he has no time to spread himself. Free kicks are struck up and over the wall. And a man who shoots with his back to goal shoots wilder and softer.

**Does one star score everything?** Not any more. In the version before this one the best finisher in the world, with a very big ego, had 52 goals in 31 matches. In the last full season the top scorers had 36 (27.9 expected) and 24 (18.7). The 36 is high, but one man in real life has done it. The likely reason is that players have now learned what keeping the ball in front of goal is worth; that was not tested on its own.

**Do they move like people?** (`npm run lab:odd -- 24`) Each match, on average:

| | |
|---|---|
| Opponents in the same spot, in play | 11 s |
| Team-mates in the same spot, in play | 7 s |
| Men walking in a circle | 32 |
| Two opponents circling each other | 22 |
| Corner takers with their back to the play | 1 in 75 |
| The same at free kicks | 2.2 |
| Three defenders round the ball for a second, away from their own goal | 43 |
| Facing the crowd with the ball near a line | 49 s |

Opponents who circle each other are mostly a marker and a runner jostling. Most of the men facing the crowd are running with the ball.

The aims for goals, passes, ball in play, yellow cards, distance and sprinting were checked against published figures. **The rest are general knowledge of the game and have not been checked against data.** Treat them as a loose guide.

**What is a skill worth?** (`npm run lab:audit effects 500`, measured just before the last small change to finishing) Twenty points on the whole side, in expected goals a match, give or take 0.15: agility 0.50, pace 0.40, anticipation and technique 0.35, acceleration 0.32, concentration 0.31, tackling 0.29, passing 0.28, stamina 0.26, heading 0.22, vision 0.19, dribbling 0.18. The rest were too small to tell from luck in that run, finishing and the keeping skills among them.

**Can it be read from the figures?** (the same run) Matches needed to tell apart two men 30 points different, from one figure in their own numbers. For a midfielder: pace 4 (sprints), passing 14 (through balls), tackling 20 (tackles won), dribbling 38 (men taken on), vision 40 (through balls), stamina 62 (sprints), positioning 77 (tackles). For a winger: crossing 17, dribbling 24. For a centre half: tackling 16, heading 22. Those were measured before the figures below were added.

**Finishing and goalkeeping** (`node --import tsx lab/figures.ts`: one round of league matches, each played 30 times) How closely a figure agrees with the real quality after a season's worth of matches, where 1 is perfect and 0 is no use:

| Quality | Best figure | Next best |
|---|---|---|
| Finishing (112 men with 20 or more shots in the box) | Goals added in the box, 0.53 | Goals, 0.46 |
| The same, strikers only (34) | Goals added in the box, 0.73 | On target, 0.68 |
| Shot stopping (32 keepers) | Goals kept out, 0.75 | Share of shots on target saved, 0.50 |
| Heading at goal (34 men) | Goals added by heading, 0.38 | not compared |
| Long shots (80 men) | Goals added from range, 0.47 | not compared |

Finishing counts for more than it used to (measured two versions ago): from the same places in the box, the best quarter of finishers' shots are worth 2.2 times the worst quarter's, up from 1.7. A shot that is not caught clean loses pace as well as direction, and a good finisher more often sees which side the keeper has left. Nerve and temper are still hard to see in anybody.

**Does a one-on-one defender stand out?** (`node --import tsx lab/drills.ts none beat tackle`) The worst, middling and best of 60 defenders stop the same dribbler 68%, 81% and 93% of the time. After 100 tries the order agrees with their real quality at 0.81. Tackling decides it most, then pace. The worst, middling and best of 60 wide men get past the same defender 16%, 28% and 41% of the time, and dribbling decides that (0.90). Over a season of matches the share of tackles won agreed with tackling at 0.69 for centre backs, 0.84 for full backs and 0.78 in midfield on the version before this one; it has not been measured again.

**Do vision, nerve and temper show?** Two equal sides, one with 80 and the other with 40, over 200 matches on an older version (not measured again since):

| | Goals | Expected goals | What else |
|---|---|---|---|
| Vision | +0.58, give or take 0.25 | +0.36, give or take 0.11 | 6 more through balls, 2.5 more chances made |
| Nerve | +0.28, give or take 0.23 | +0.13, give or take 0.12 | |
| Temper | +0.24, give or take 0.24 | +0.20, give or take 0.14 | 1.6 more fouls |

That is a whole side 40 points apart. In one man, nerve and temper still take hundreds of matches to see.

**Does each setting have a price?** (`npm run lab:audit dials 200`) Expected goals against the middle setting, give or take 0.14:

| Setting | At 10 | At 30 | At 70 | At 90 |
|---|---|---|---|---|
| Mentality | -0.37 | -0.13 | +0.03 | -0.05 |
| Defensive line | -0.29 | -0.09 | -0.02 | -0.14 |
| Pressing | +0.05 | +0.03 | -0.03 | -0.07 |
| Counter-pressing | +0.05 | +0.01 | +0.02 | +0.07 |
| Width | +0.07 | +0.04 | -0.03 | -0.07 |
| Tempo | +0.14 | +0.03 | +0.04 | +0.16 |
| Directness | -0.12 | -0.03 | -0.02 | -0.10 |
| Compactness | -0.26 | -0.08 | -0.01 | -0.11 |
| Marking | -0.22 | -0.10 | +0.09 | +0.16 |

Nothing at either end is clearly better than the middle. Each is one run of 200 matches, so small differences mean little.

**What does hard pressing cost?** Pressing harder gains nothing in one match, and it takes more out of the legs. The same eleven played three matches in ten days against fresh opponents (`lab/tired.ts`, 44 runs each, two versions ago), in expected goals, give or take about 0.3:

| Pressing | First match | Second | Third | Legs at the start of the third |
|---|---|---|---|---|
| 20 | -0.15 | -0.85 | -1.47 | 72% |
| 50 | +0.16 | -0.45 | -1.70 | 66% |
| 90 | +0.21 | -1.01 | -1.88 | 61% |

The legs are certain. That the hard pressers do worse by the third match is likely but not proven: the gap was 0.41, give or take 0.47, here and 0.82, give or take 0.42, on a version just before.

**Does a crowd bother a poor touch more?** Yes. With opponents right on top of the man in his own half, a side poor on the ball loses it within a few seconds 22 to 25% of the time and a good one 11 to 13%. But pressing a poor side was not worth more than pressing a good one. They give it away to a side that sits off as well.

**Is there one best plan?** Hardly. Attack, high line, hard press and tight marking together came out +0.11 expected goals a match against the seven preset styles, give or take 0.05 (392 matches): from +0.36 against keep-ball to -0.15 against wide play, give or take 0.15 each. The styles themselves come out between -0.24 (keep-ball) and +0.20 (wide) against each other, give or take 0.09. Whether to go for it depends on who you have (`npm run lab:audit plans 300 hands`), in expected goals against playing it straight:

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

The opponent round measured three of these again, 1,000 matches each: fast forwards against a high line +0.18, give or take 0.25; going long against a high press +0.11, give or take 0.25; width against men weak in the air -0.12, give or take 0.23. The first two point the right way both times and are still not proven alone.

**Which settings pay against whom?** (`lab/clash.ts`) Both sides get random settings and random strengths, so one batch of matches answers every pairing. In expected goals a match, high against low:

| | Before (4,000 matches, give or take 0.05) | Now (1,500 matches, give or take 0.08) |
|---|---|---|
| High line, whoever you play | +0.26 | +0.06 |
| Attacking, whoever you play | +0.21 | -0.03 |
| Direct, whoever you play | +0.25 | +0.11 |
| Tight marking, whoever you play | +0.33 | +0.25 |
| Pressing, whoever you play | 0.00 | +0.27 |
| High line: extra against quick forwards | -0.08 | -0.25 |
| High line: extra against a direct side | -0.15 | -0.14 |
| Attacking: extra against quick forwards | -0.12 | -0.19 |
| Pressing: extra against defenders good on the ball | under 0.05 | -0.11 |

The marking and pressing settings were made a little gentler after that run. Head to head, 160 matches each, tight against loose marking is now worth +0.09 (give or take 0.07) and hard against light pressing +0.24 (give or take 0.06). Pressing is still the setting with the clearest right answer inside one match; what it costs in the legs comes later. With about 130 pairings measured at once, a few of the small ones will be luck.

**Does the best plan depend on who you play?** More than it did. In 3,200 league matches with random orders (`lab/rivals.ts`, see [SCOUTS.md](SCOUTS.md)), what an order is worth varies from one opponent to the next by 0.20 to 0.32 expected goals for the line, mentality, pressing and counter-pressing. On the old engine it was 0.06 to 0.15. Two more worlds with the version that was kept (3,400 matches, before the crowding fix) agree on mentality (0.40) but not on pressing and counter-pressing (0.00), and say it is mostly how good the opponent is that counts, not how he plays.

**Can one weak man be picked on?** Barely. With a full back 25 points worse at defending than the men beside him, going at him gained +0.07 expected goals over going the other way, give or take 0.09 (`node --import tsx lab/pickon.ts 750`, 1,500 matches). An attack down his side is worth roughly a tenth more, and the order moves only a few attacks a match. Pulled three times as hard, it cost any side that used it 0.1 to 0.3, whoever it played. In the league matches, where full backs differ by less, nothing shows.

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
