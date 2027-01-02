# Real teams

A new career can be with invented clubs, or with the real ones of 2026/27. The names, ratings and portraits are all in one packed file, `real/real.teams`. The repository is public, so anybody can download it: the owner knows that and chose it. Keep names to that file all the same, and out of code, tests, commit messages and pull requests.

## For the owner

There is nothing to do: when the server starts with a `real/real.teams` it has not seen before, it puts the teams in `data/real`, and New career then offers Real beside Teams. On the site only people with an account can read them (`server/routes/real.ts`). "Change the file" puts another `.teams` file in their place, and "Take them away" deletes them. Either lasts until `real/real.teams` itself changes. A career carries its own copy of every player, so only the portraits are missed if it goes.

## What is in the file

The whole world on the day such a career begins, packed like a save, and the portraits. There is no season to wait for, because last season is already known. `src/world/real.ts` opens it: each career gets its own fixtures and its own luck, and how far each young man can go is settled afresh, since nobody knows that.

What makes it different from an invented world:

| | |
| --- | --- |
| `World.called` | the names of the leagues, the cup, and the clubs outside the two divisions. Use `leagues(w)` and `cupName(w)` for anything on screen |
| `Player.mug` | where his own portrait is. A man without one is dealt an invented face like anybody else |
| `Nation` | countries nobody is invented from (`FURTHER` in `names.ts`) |

Everything after the first day is the same game. New youngsters are invented, so the world grows less familiar as the seasons pass.

## Making the file

The scripts in `lab/real` know nobody by name. They read `pack.json`, which is private and is described by the types in `lab/real/pack.ts`.

```
node --import tsx lab/real/play.ts pack.json seed first            # about 12 minutes
node --import tsx lab/real/play.ts pack.json seed second first     # puts right what was still out
node --import tsx lab/real/check.ts pack.json second               # how close it came
node --import tsx lab/real/finish.ts pack.json second portraits real.teams
```

1. **Skills** (`seat.ts`). What sets a man apart from others as good in his position, in published ratings, sets him apart here by as much. He is as good overall as his rating says.
2. **How he plays** (`fit.ts`). Ratings do not say who shoots on sight or who never stops tackling. His real figures do, so his nature is changed, and his skills a little, until the game would have him differ from men like him by as much as he does in life.
3. **A season** is played, only to see how everybody turns out and to fill the columns nobody publishes.
4. **The day it begins** (`finish.ts`). Everybody goes back to where he really is. Last season's table, his league seasons and his figures are the real ones. Expected goals, take-ons and average ratings are not published, so they are worked out from what the game gives men like him.

## How close it comes

Two seasons played with the 2026/27 file, the second after one correction. For 724 men with 1,200 minutes in both, how well what they do every 90 minutes agrees with life (1 is perfect):

| | Agreement | In life | In here |
| --- | --- | --- | --- |
| Shots | 0.81 | 1.35 | 1.18 |
| Chances made | 0.67 | 0.99 | 0.88 |
| Goals | 0.66 | 0.14 | 0.12 |
| Tackles | 0.54 | 1.56 | 1.88 |
| Assists | 0.33 | 0.10 | 0.08 |
| Yellow cards | 0.17 | 0.19 | 0.15 |

Passes agree within a position (0.70) but not across them: centre backs pass about half as often here as in life, and strikers two or three times as often. That is the engine, not the ratings.

One season's table agrees with how strong the clubs are at about 0.4 to 0.65, because the second division's sides are so close together in the ratings.
