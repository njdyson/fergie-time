# Real teams

A new career can be with invented clubs, or with the real ones of 2026/27. **Nobody real is named in this repository, because it is public.** The names, ratings and portraits are in one private file, which the owner puts on the server from the game. Keep it that way: no names in code, tests, commit messages or pull requests.

## For the owner

On the title screen choose New career, then Real beside Teams, and choose the `.teams` file. It is kept beside the database on the server (`data/real`), so new versions of the game leave it alone. Only people with an account can read it (`server/routes/real.ts`). Choosing a newer file replaces it; "Take them away" deletes it. A career carries its own copy of every player, so only the portraits are missed if it goes.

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
