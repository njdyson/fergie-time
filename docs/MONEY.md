# The money

What clubs earn, what they spend, and what players cost. The figures are in `src/world/money.ts` and the prices in `price` (`src/world/player.ts`) and `asking` (`src/world/market.ts`). The page is `src/ui/accounts.tsx`.

It is there to be looked at, not run. The manager decides who to buy, who to sell and what to pay them, and everything else follows from results.

## What a club lives on

| | |
|---|---|
| Television | By the week, by division and the size of the club's name |
| Sponsors | By the week. Grows quickly with the club's name, which grows with where it finishes |
| League gates | The crowd, at about £17 to £29 a head. The home side keeps it |
| Cup | A prize for every round won, and half of every gate |
| League prize | In the summer, by where it finished: £108k a place in the Second Division, £351k in the First |
| Wages | Players, and our own staff. Other clubs are not charged for theirs |
| Running the club | The ground, the academy and the rest. A big ground costs far more than a small one, and the First Division adds £6m a season |

**Crowds** follow the last five results (five wins against five defeats is 22% of the ground), where the side is in the table (16% from top to bottom once the season is a third gone), who is visiting, and how far on a cup tie is.

**Going up** is worth £1m or more a season at any club, before players ask for more, and **going down** costs at least that (`money.test.ts` checks both).

## Before and after (January 2027)

The first season of a career, averages in £m, from `npm run lab:money`. Matches are decided by dice. Two worlds before, three after. "Left" is what remains of a season's income after wages and running costs, before any buying or selling.

| Clubs, by size | Left, before | Left, now | In the bank, before | In the bank, now | Asked for a starter in the division, before | Now |
|---|---|---|---|---|---|---|
| First Division, top half | 22.8 | 0.2 | 72 | 32 | 23.6 | 11.8 |
| First Division, bottom half | 11.8 | 4.3 | 45 | 18 | 17.0 | 8.7 |
| Second Division, top half | 4.4 | 0.7 | 22 | 14 | 11.2 | 4.3 |
| Second Division, bottom half | 1.5 | 1.3 | 10 | 8 | 9.0 | 3.2 |

- **Prices were out of line with income.** A Second Division starter cost about half of everything his club earned in a season. Now it is a fifth.
- **Second Division clubs did pay their way, but it did not look like it.** Sponsors and the league prize arrived together in the summer, after the page had been wiped for the new season, so every season looked like a loss. Sponsors now pay by the week, and last season's books are kept.
- **Big clubs hoarded.** The top half of the First Division went from £72m each to £158m in three seasons (one world), with nothing to spend it on. Now £32m becomes £53m (three worlds). That is still a slow climb.

## Prices

A price is what people think of a player (`docs/SKILL.md`), which has not changed. What changed is the curve from there to pounds: it starts lower and climbs faster, by about 22% for each rating point instead of 14%. So an ordinary player is cheap, a star is still dear, and **a price says exactly as much about a player as it did before**. A club asks less on top for its best men: 1.4 times the price for its six dearest, where it was 1.55.

Wages climb faster too, so First Division players are paid more than before beside Second Division ones.

## Careers under way

A career from before this is put right once, when it is opened (`oldPrices` in `src/world/market.ts`): everybody is priced again, a manager who bought this season gets the difference between the old price and the new one back, and other clubs' money is cut to match. Raise `PRICES` if prices change again.

## What it does not say

- With dice for matches nobody gets better in training, so prices drift down over the seasons in `lab:money`. Compare clubs with each other in the same season, not one season with another.
- The clubs are not charged wages in the summer, and ticket prices cannot be set.
