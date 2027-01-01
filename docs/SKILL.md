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

| Manager | Points more than "Pick for me" | Give or take |
|---|---|---|
| Analyst: figures and bands to buy and pick, a plan for each opponent * | +5.6 | 0.7 |
| Sorts the market by level, buys from the top, pressing at 95 * | +5.2 | 0.7 |
| Knows every true level, buys and picks by it | +3.3 | 0.9 |
| Sorts the market by level, nothing else * | +3.3 | 0.6 |
| "Pick for me", pressing at 95 * | +2.3 | 0.5 |
| Plan for each opponent, nothing else | +2.2 | 0.7 |
| Buys by figures and bands, nothing else | +2.1 | 1.0 |
| Signs the first name from his scouts | +1.0 | 0.9 |
| Picks the side by figures, nothing else | -0.9 | 0.8 |

"Pick for me" averages 44 points. **Doing something beats doing nothing, but the analyst is level with somebody who sorts one column and pushes one slider** (+0.4 between them, give or take 0.7).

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

## What it does not say

- One summer and one season. Advantages may add up over a career, and selling, contracts, youth, training choices and changes during a match were not tried.
- The analyst is one idea of an analyst, written before the results were seen. A cleverer one may do better.
- The true level is a summary. What wins in the engine is not quite the same thing (they agree at 0.72 in one world), and a manager who finds that out should gain. Buying by a rough engine-based value gained 4.2, give or take 0.9.
