# The staff market

`src/world/staff.ts` (who they are and what they are worth), `src/world/records.ts` (their past and their price), `src/world/backroom.ts` (hiring and letting go), `src/ui/hiring.tsx` (the Staff tab on the Market page)

A club may have one assistant, three coaches and three scouts (`LIMIT` in `staff.ts`, the one place to change it). You start with one assistant, one coach and three scouts. Staff can come and go at any time of the year.

## Reading a man

How good somebody is (`eye`) is never shown and is not in any word on the market page. There are two things to go by:

- **His record**, season by season. A coach: how many of his players improved. A scout: how many signings made on his word worked out. An assistant: matches won when he stood in for the manager. Each season is drawn from how good he is, with an honest share of luck, so one season says little and ten say a lot. Past records are written this way, not played out.
- **His wage**, which goes by what people think of him: his last two seasons, the size of his club, and how long he has been about.

The two disagree often enough to be worth reading. Over eight new careers, ability agreed with a coach's whole record at 0.90 and with his reputation at 0.81. For assistants and scouts, who are judged on only a few things a season, the two were level (0.65 and 0.64), so only the long records there are worth more than the price.

After four matchdays with us he is described in words, as the others are.

## What each does

| Job | What a better one changes |
|---|---|
| Assistant | The side he picks goes more by what he sees in training and less by a player's name (`trustOf`). His nerve decides how bold his substitutions are |
| Coach | How quickly players learn (`teaching`), and how much he sees when he looks at a player. The one in charge plans the week |
| Scout | How much he learns from a match, and how many attempts he watches. Each does one job at a time |

Each coach knows one side of the game: defending, attacking, fitness or goalkeeping. For each skill whoever is best at it does the teaching, and every extra coach adds a little for everybody. An extra coach also adds half his own attempts to a look at a player.

What that is worth to our players of 23 and under, in six weeks of the same training and no matches (two squads):

| Coaches | Gain against one ordinary coach |
|---|---|
| One poor (0.2) | 0.82 |
| One ordinary (0.5) | 1.00 |
| One good (0.8) | 1.18 |
| Three ordinary, each knowing something different | 1.15 |
| Three good, each knowing something different | 1.32 |

## Money

Wages are about £1k to £20k a week and come out of our money with the players'. A usual staff of five is 3 to 6% of the wage bill. A man at another club costs 40 weeks of his wage on top, and 12 weeks' pay ends a job with us. Other clubs are not charged for their staff.

## The rest

- About 35 people are on the market at once. Some find clubs or lose them as the season goes on, and about a quarter change each summer. They have dice of their own, so the career's do not move.
- A coach who leaves a club for us, or joins one, moves that club's own coaching a little (`VOICE`).
- Nobody is ever without an assistant or a coach. If you let the last one go, somebody from the youth side helps out, badly, until you hire.
- A scout who leaves hands his work to one who is free. If nobody is, it ends.
- If you change clubs your staff stay behind, and may be hired from there.
- There are 95 pictures. Nobody on the market or on our staff shares one, and after some seasons the one seen longest ago comes round again.
- Other clubs do not try to hire our staff.
