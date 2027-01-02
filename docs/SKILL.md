# Does good analysis win?

The game is meant to reward the manager who reads the data best. This measures whether it does.

## The test

`lab/skill-world.ts` plays two whole seasons of a world. `lab/skill.ts` then hands a club to one manager after another at the start of the second season, with the whole first season to read. Each plays the same fixtures against the same rivals. Everybody shops once, in the summer, by the same rules: up to five men, none for more than two fifths of the money, nobody sold. Only the way of judging differs (`lab/managers.ts`). Only his own matches are played again; the others are taken from the first run. As a check, a club left alone gets the same season back exactly.

```bash
npm run lab:skill-world -- skill-a /tmp/skill     # ten minutes, one world
npm run lab:skill -- /tmp/skill out.jsonl skill-a 2,10,18,26 auto,level,levelPress,analyst
npm run lab:bands -- /tmp/skill/skill-a.world     # seconds: how much the rating bands give away
```

## What it says (January 2027, engine as of PR 26)

24 clubs in 3 worlds. The points are what the chances in each match were worth, which is steadier than the results. "Give or take" is one standard error, over clubs. Rows marked * were played twice with different luck.

| Manager | Points more than "Assistant Picks" | Give or take |
|---|---|---|
| Analyst: figures and bands to buy and pick, a plan for each opponent * | +5.6 | 0.7 |
| Sorts the market by level, buys from the top, pressing at 95 * | +5.2 | 0.7 |
| Knows every true level, buys and picks by it | +3.3 | 0.9 |
| Sorts the market by level, nothing else * | +3.3 | 0.6 |
| "Assistant Picks", pressing at 95 * | +2.3 | 0.5 |
| Plan for each opponent, nothing else | +2.2 | 0.7 |
| Buys by figures and bands, nothing else | +2.1 | 1.0 |
| Signs the first name from his scouts | +1.0 | 0.9 |
| Picks the side by figures, nothing else | -0.9 | 0.8 |

"Assistant Picks" averages 44 points. **Doing something beats doing nothing, but the analyst is level with somebody who sorts one column and pushes one slider** (+0.4 between them, give or take 0.7).

## Where the skill goes

1. **The level band gives the answer away.** Within a position it agrees with the true level at 0.93. Knowing the exact level is worth only 0.7 points more, give or take 0.9, than sorting by the band. Figures can add almost nothing (0.93 to 0.94).
2. **Hard pressing is right every week,** against everybody, so there is nothing to work out.

If the band were vaguer, figures would matter. `lab/bands.ts`, average of four worlds, agreement with the true level within a position:

| Error in the band | Band alone | Band and figures together |
|---|---|---|
| As now | 0.93 | 0.94 |
| Twice | 0.77 | 0.82 |
| Three times | 0.63 | 0.71 |
| Four times | 0.52 | 0.62 |

The skill bands and the price would have to become vaguer too: the price alone agrees at about 0.92 over all positions (one world).

## Taking the assistant's advice

This was measured on the old advice button, which tried four fixed ideas by playing the match forward. The button is gone from the game, and you talk to him instead ([TALK.md](TALK.md)). The old code is kept in `lab/advice.ts` so these figures can be repeated. What his advice is worth in a talk has not been measured.

Before the fix (engine as of PR 26), a manager who signed whoever the scouts put first, and then did what the assistant said before every match, played a season at four of the 24 clubs. He earned 9.8 points fewer than one who signed the same way and ignored the assistant, and was behind at all four. Four clubs is a small sample: going by how much such gaps vary over the 24 clubs, give or take about 2.3.

Two causes were found, by trying tactics in fresh matches:

- **His changes piled up.** Each was made on top of the last, and nothing took it back. With changes like the ones he made added one after another, a side lost 0.06 points a match after four, 0.16 after eight and 0.14 after twelve (24 fixtures, give or take 0.04). He made about twelve a season, so this comes to three or four points.
- **He was fooled by luck.** He picked the best of four ideas after six imagined matches, then counted those same six when he made up his mind. His changes were worth 0.01 points a match.

The other six points or so are not explained. They may be partly luck.

Since then a plan he suggests lasts for one match, and only the matches imagined after he settled on an idea count for it. Trying every idea 60 times at 18 fixtures on the engine as of PR 30:

| Idea | Points a match against our own tactics | Give or take |
|---|---|---|
| Sit in and break | -0.32 | 0.03 |
| Go and hunt them | +0.02 | 0.03 |
| Keep the ball | -0.06 | 0.02 |
| Go through the middle | +0.02 | 0.02 |

What an idea is worth hardly changes from one opponent to the next, so there is little for him to find, however long he thinks. By the rule he now uses he would suggest a change before about a quarter of matches, worth about 0.05 points each time, or under half a point a season. Following him should no longer hurt, but he needs better ideas to be a real help.

The same four clubs, with the fix, on the engine as of PR 30 but against the rivals' results from the older one: following him earned 1.3 points fewer than ignoring him, give or take 2.7. So the large loss is gone, and whatever is left is too small for four clubs to show.

## Hiding the ratings (January 2027)

Nick's ideas: show no ratings at all, and let prices follow reputation, age and last season's goals, assists and clean sheets. The game now does this (`src/world/repute.ts`). The numbers in this section come from the prototype it was built from, on an older engine.

In the prototype, a price is 80% what people think (the club's reputation, then last season's goals, assists and clean sheets against others in the same kind of position and division) and 20% ability, then shaped by age, position and contract as now. Within a kind of position, agreement with the true level, averaged over four worlds, for players with 900 minutes or more:

| | Price alone, allowing for age, position and contract | Average match rating | Figures, price and club together |
|---|---|---|---|
| Goalkeepers | 0.61 | 0.44 | 0.76 |
| Centre backs | 0.65 | 0.51 | 0.80 |
| Full backs | 0.67 | 0.55 | 0.88 |
| Holding midfielders | 0.58 | 0.32 | 0.79 |
| Central midfielders | 0.60 | 0.27 | 0.83 |
| Attacking midfielders | 0.43 | 0.23 | 0.77 |
| Wide men | 0.65 | 0.43 | 0.81 |
| Strikers | 0.70 | 0.61 | 0.80 |

The last column uses weights learned in the other three worlds, against true levels a player of the game would never see. It is what a very good analyst might reach, not what a beginner would.

On paper, five managers picked a side and did the summer's shopping at 40 clubs (ten in each world), with no ratings. Points of level their best eleven ended up short of a manager who knows the truth, with one standard error:

| Manager | Short by | Give or take |
|---|---|---|
| Expert: the weights above | 1.2 | 0.1 |
| Rough analyst: club, figures and price, weighed by hand | 2.2 | 0.2 |
| Price, allowing for age, position and contract | 2.5 | 0.2 |
| Average match rating | 2.6 | 0.2 |
| The dearest man he can get | 4.0 | 0.3 |

Then full seasons, as in the first test: 24 clubs, one summer and one season each, everybody on the same tactics. Points are what the chances were worth, and the last column is one standard error on the gap to the dearest-man manager.

| Manager | Points a season | More than buying the dearest | Give or take |
|---|---|---|---|
| Knows the truth | 50.0 | +5.5 | 0.9 |
| Expert | 48.8 | +4.3 | 0.8 |
| Price, allowing for age, position and contract | 48.0 | +3.5 | 0.9 |
| Average match rating | 45.9 | +1.5 | 1.1 |
| The dearest man he can get | 44.5 | | |

The expert beats the dearest-man manager at 21 clubs of 24, and average rating by 2.9 (give or take 1.0). He is not proven better than somebody who reads prices shrewdly: +0.8, give or take 1.0. Knowing the truth is itself worth only 2.1 more than that, so one summer leaves little room to show it.

Prices that lean more on last season, or half as much on the club, made little difference on paper: the expert stayed 1.2 to 1.4 short of the truth and the shrewd price reader 2.5 to 2.7.

### The same on the finished build

Three fresh worlds and 24 clubs on the version in the game (engine as of PR 31), played the same way. Commands as above, with `npm run lab:skill-weights -- <folder> weights.json skill-a,skill-b,skill-c` first and `WEIGHTS=weights.json` set for the expert.

| Manager | Points a season | More than "Assistant Picks" | Give or take | Rating points added to the best eleven |
|---|---|---|---|---|
| Knows the truth | 51.1 | +5.0 | 1.1 | 2.6 |
| Expert: figures, price and club, weighed by what worked in other worlds | 49.2 | +3.1 | 1.1 | 1.9 |
| Price, allowing for age, position and contract | 49.1 | +3.0 | 1.1 | 1.1 |
| Average match rating | 47.9 | +1.8 | 1.0 | 0.8 |
| The dearest man he can get | 46.6 | +0.5 | 0.9 | 0.4 |
| Overall score for the job | 46.6 | +0.5 | 0.9 | 0.8 |
| "Assistant Picks", buys nobody | 46.1 | | | |

- **The easy ways no longer work.** Sorting by price or by an overall score earned about the same as doing nothing. The expert beat the scores by 2.5 (give or take 0.8) and the dearest man by 2.6 (1.2).
- **The expert is not ahead of a shrewd price reader** in points: +0.1, give or take 0.9. He did build the stronger side (by 0.8 rating points, give or take 0.1), but it did not show in the points. That price reader undoes the age, position and contract parts of a price with the game's own formula, which a person could only do roughly.
- The expert's lead over average match rating, +1.3, give or take 1.2, is not proven either.

Agreement with the true level within a position, players with 900 minutes or more, three worlds: expert 0.81, overall score and price together 0.72, price allowing for age and the rest 0.69, price alone 0.58, overall score for the job 0.51, average match rating 0.47.

### Over four seasons

One summer could not separate the expert from the shrewd price reader, so `lab/skill-career.ts` lets them build for four seasons. Sixteen clubs in one world are run by the two of them, eight each, and the other sixteen by rivals as in the game. Every match is played, and everybody shops each summer. Then the same four seasons are played again with the sixteen clubs swapped over, so every club has had both. Three worlds, 48 clubs, engine as of PR 36.

```bash
WEIGHTS=weights.json npm run lab:skill-career -- <folder> careers.jsonl skill-a 4 expert,cost 0   # 21 minutes, then again with 1
```

The expert less the price reader at the same club, with one standard error:

| Season | Rating points in the best eleven | Points the chances were worth | League points |
|---|---|---|---|
| 1 | +0.5 (0.1) | +2.5 (0.9) | 0.0 (1.6) |
| 2 | +0.9 (0.2) | +2.7 (1.5) | +3.8 (2.2) |
| 3 | +1.0 (0.3) | +4.5 (1.6) | +3.1 (2.5) |
| 4 | +1.2 (0.3) | +3.8 (1.4) | +6.3 (2.2) |
| All four | +0.9 (0.1) | +3.4 (0.7) | +3.3 (1.2) |

- **The expert wins over a career.** Counting chances he was ahead at 41 of 48 clubs over the four seasons, and in all three worlds.
- **His side keeps pulling away,** by another 0.7 rating points from the first season to the fourth (give or take 0.3). That his lead in points grows too is likely, but counting chances it is not proven (+1.4, give or take 1.6).
- The two kinds of manager play each other, and one's gain is partly the other's loss, so the gap is bigger than it would be for one good analyst in a league of ordinary rivals. It also means the clubs are not fully separate samples, and the real margins of error are somewhat wider.
- These clubs turned down every offer and bought only in summer, so selling well was not tested.

### Selling

`lab/skill-sell.ts` plays one summer at 124 clubs in four worlds (every club but the smallest), with the same squad and money each time. The club is the player's own, so offers reach it as they do in the game. The manager shops, the window runs its weeks, and he sells when his side, as he sees it, comes out better with the money spent. No matches are played, so this is about strength and money, not points. Measured with PRs 43, 44, 45 and 48 in; the four worlds were made just before them.

```bash
npm run lab:skill-start -- skill-d worlds            # three minutes a world: a career's first day, with everybody's record
npm run lab:skill-weights -- worlds weights.json skill-a,skill-b,skill-c,skill-d
WEIGHTS=weights.json npm run lab:skill-sell -- worlds sell.jsonl skill-a,skill-b,skill-c,skill-d veteran:hold,veteran:list,cost:hold,cost:list
```

Selling (putting men up for sale and taking good offers) less turning every offer down, with one standard error:

| | Money left | Best eleven, rating points |
|---|---|---|
| Figures expert, For sale button as it was | +£6.7m (1.0) | 0.0 (0.0) |
| Price reader, as it was | +£6.2m (1.0) | 0.0 (0.0) |
| Figures expert, button mended | +£12.5m (1.8) | +0.1 (0.1) |
| Price reader, button mended | +£10.1m (1.4) | 0.0 (0.1) |

- **Selling pays, but it takes no analysis.** Clubs pay well over the going rate for a man in the side, so taking a good offer and buying somebody as good for less works for anybody. The expert gained no more from it than the price reader: £0.5m (1.3) as it was, and £2.4m (1.9) with the button mended.
- **The For sale button did next to nothing.** With everybody outside the side for sale, a club had 0.35 offers a summer for them, against 0.29 with nobody for sale. Rivals looked at 130 men picked at random and a man for sale was no likelier to be among them, only cheaper. So nobody could choose when to sell. Now every club looking for a man in that position hears about him, and it is 2.5 offers against 0.7. Rivals do a little more business with each other too: 22 moves a summer instead of 18.
- **Money is worth less than it looks.** Nine million more to spend made the best eleven 0.2 rating points better, because squads were nearly full (30 at most) and the test allows five signings on the first trip.

### Reading past seasons

The `veteran` is the expert who also reads the table of past seasons on a man's page. His five signings left a side 0.3 rating points stronger than the expert's (68.6 against 68.3; knowing every true rating gives 69.1).

### Is the player's club favoured? And rivals who use the window

Asked in January 2027 by a manager top of the Second Division after little effort. On the engine as of PR 119, 48 Second Division clubs in three worlds were run by their own manager and by a person who does very little, in the same nine fixtures. Somebody who leaves the side to the assistant did as well as the club's own manager (1.3 points a season better, give or take 1.1), with or without team talks. So a match does not favour him. One shopping trip by price, age and contract was worth 6.2 points a season (give or take 0.9), because rivals hardly used the window: each looked only at the position furthest below his own average, at 130 men picked at random, and mostly found nobody.

Rivals now look for the signing that would improve their side most, in any of their four weakest positions, up to twice a week, and do three weeks of business in the summer before the player can (`marketWeek`, `summerWindow`). They still believe half of what they see and half of what they hear. `lab/skill-favour.ts` then played 48 clubs through eight fixtures each way, 3,072 matches:

| | Before | After |
|---|---|---|
| Moves in the opening window, all 32 clubs | 23 | 53, and the summer's |
| Spent by a Second Division club | £4.0m | £11.5m |
| Price reader's eleven over the club's own manager's, rating points | +1.3 (0.15) | +0.4 (0.14) |
| Figures and past seasons, the same | +1.9 (0.16) | +0.9 (0.17) |
| Price reader, points a season over buying nobody | +6.8 (1.1) | +4.5 (1.1) |
| Figures and past seasons, the same | +6.4 (1.0) | +3.1 (1.1) |

The give or take is in brackets. Points are those the chances deserved.

- The player's lead in the strength of his side is cut by half or more. The lead in points fell as well, by 2 to 3 a season, but each of those falls could be out by about 1.7.
- On paper, reading the figures is worth half a rating point over reading prices, as before. The points do not show it in one season (1.5 fewer, give or take 1.2); the four season test above did, against the old rivals, and has not been run again.
- Over four seasons with matches decided by dice, no group of clubs ran out of money, and prices did not run away (`npm run lab:money`).
- The player gets more offers for his own men, about 5 in the opening window where there were 2.

### With cheaper players

In January 2027 prices came down and the curve was made steeper ([MONEY.md](MONEY.md)). What a price says about a player did not change, but a club can now buy more, so the one summer test was run again at 62 clubs in two fresh worlds, no matches played. `expert` here is the weights learned in other worlds.

| Manager | Rating points added to the best eleven | Expert ahead by | Give or take |
|---|---|---|---|
| Expert | 1.3 | | |
| Price, allowing for age, position and contract | 0.7 | +0.5 | 0.1 |
| Average match rating | 0.5 | +0.8 | 0.1 |
| The dearest man he can get | 0.5 | +0.8 | 0.1 |

- **The expert is as far ahead of the price reader after one summer as he was before** (+0.5 in the four season test above).
- **He still wins matches by it.** In the four season test, cut to two seasons and one world (16 clubs, each run by both), he earned 4.1 more points a season than the price reader by the chances made (give or take 1.9), with a best eleven 0.9 rating points stronger (0.2). One world is a small sample, but both agree with the larger test.
- **Selling is less of a gift.** Putting men up for sale and taking good offers left £3.5m more in the bank, where it had been £10m to £12m.

### Overall scores

Nick's idea: a few broad scores (attacking, passing, defending, physical; goalkeeping for keepers) for a quick read, with the detail left to dig for. Each is the plain average of a player's places, among men in his position, on a handful of recorded figures. None is worked out from a hidden rating.

Averaging every related figure made the defending score for centre backs worthless (0.06 agreement with their real defending), because how often a man tackles and clears says more about his team than about him. So the scores use figures that say how well rather than how often: for defending, tackles won, passes cut out, balls won back and headers won. Agreement with the skills behind each score, average of four worlds:

| | Attacking | Passing | Defending | Physical |
|---|---|---|---|---|
| Centre backs | 0.30 | 0.53 | 0.24 | 0.52 |
| Full backs | 0.24 | 0.64 | 0.55 | 0.53 |
| Holding midfielders | 0.36 | 0.69 | 0.56 | 0.69 |
| Central midfielders | 0.41 | 0.66 | 0.59 | 0.70 |
| Attacking midfielders | 0.32 | 0.72 | 0.41 | 0.29 |
| Wide men | 0.49 | 0.60 | 0.71 | 0.52 |
| Strikers | 0.37 | 0.64 | 0.41 | 0.52 |

Goalkeepers: goalkeeping 0.51, passing 0.35. The figures were chosen after looking at these same four worlds, so expect slightly less from a new one. Centre backs are still poorly served.

Sorting by the scores that matter for the job earned 47.0 points a season in the same 24 clubs: 2.5 more than buying the dearest (give or take 1.0), and 1.8 fewer than the expert (give or take 1.1). Mixing all the scores with a shrewd reading of price earned 47.8, no better than the price alone. The rough analyst earned 46.5. So the scores help, and are not a shortcut past the analysis, though one season at 24 clubs does not prove the expert's lead over them.

### Vaguer bands instead

Making the bands vaguer instead was tried on paper first and did little: knowing the truth then beat sorting by level by at most about half a point, and figures gained almost none of it.

## What it does not say

- Whether selling pays over several seasons, contracts, youth, training choices and changes during a match were not tried, and apart from the four season test above it is one summer and one season.
- The analyst is one idea of an analyst, written before the results were seen. A cleverer one may do better.
- The true level is a summary. What wins in the engine is not quite the same thing (they agree at 0.72 in one world), and a manager who finds that out should gain. Buying by a rough engine-based value gained 4.2, give or take 0.9.
