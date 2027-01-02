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

**The board** look at the ground every summer (`src/world/boardroom.ts`), at every club and by the same rules. The manager has no say: he gets a message, and the Money page shows the seats and the average ticket.

- **Who follows the club** (`fans`) grows when the ground was fuller than most in its division, and after promotion. It shrinks the other way. It is measured in seats, so a club can have more followers than room.
- **More seats** when league matches were 92% full or more over the season and the following has outgrown the ground, never two summers running: 8 to 20% more, up to 80,000. The board pay. New seats cost £60 a season each to look after.
- **Ticket prices** go up 8% with promotion, and 5% after a good season (top three, the cup, or four places better than the club's name) if the ground was 87% full, at most every other summer. Relegation takes the 8% off again, and a ground under 68% full takes off 5%. Never below what a club of that name usually charges, nor more than 40% above. A price 10% higher keeps about 3% of the seats empty.

Over seven seasons in three worlds (dice for matches) 41 stands went up. Each brought in £0.3m to £2.5m in its first season, two to five times what it cost to look after. By the seventh season the First Division's gates were 8 to 15% higher than without any of this, and the richest club had less in the bank in two worlds and more in the third.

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

## Clubs outside the two divisions

Rivals only buy a man who would improve their side, so the spare men of a Second Division club drew no bids at all: six listed at each of ten clubs, none wanted in a season. So clubs abroad and below us, which are only names (`src/world/elsewhere.ts`), deal with ours as well (`src/world/outsiders.ts`).

- **They buy.** While the window is open, each of the player's men who is for sale has a one in four chance a week of a bid from outside, at 85% to 115% of the asking price. They leave alone anybody who joined this season, so a man signed for nothing cannot be sold on for a profit. Rivals sell them men too.
- **They sell.** About six men a week come up for sale in the window and two a week while everybody waits for the next one, each with seasons behind him and a price made the same way as anybody's. They go when the window shuts. Half are of a standing to suit the player's club. Rivals can buy them.
- **Two men a week are out of contract** and wait eight matchdays. They can be signed at any time of year.

Over four seasons with matches decided by dice, in three worlds, no group of clubs ran short of money and squads came down from about 26 men to 24, so clubs save about 2% more of what they earn. The biggest clubs hold somewhat more cash than before.

## Careers under way

A career from before this is put right once, when it is opened (`oldPrices` in `src/world/market.ts`): everybody is priced again, a manager who bought this season gets the difference between the old price and the new one back, and other clubs' money is cut to match. Raise `PRICES` if prices change again.

## What it does not say

- With dice for matches nobody gets better in training, so prices drift down over the seasons in `lab:money`. Compare clubs with each other in the same season, not one season with another.
- With 44 clubs a season is 42 weeks instead of 34, so everything paid by the week comes to more. What is left over stayed about the same in two worlds over two seasons (`npm run lab:money -- full 2 m1 m2`), so nothing was changed for it.
- The clubs are not charged wages in the summer, and the manager cannot set ticket prices or ask for a stand.
