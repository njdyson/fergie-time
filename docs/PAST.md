# The season before, and everybody's past

A new career starts with something to read. The season before you arrive is played in full, and every player has a record going back to his late teens.

## The season before (`src/world/prologue.ts`)

Season 0 is an ordinary season with nobody in your chair. Every match is played by the engine, transfers and sackings happen, and at the end three clubs go up and three go down. Its figures become "last season" everywhere: the analysis room, the overall scores, the prices. This replaces the three friendlies a career used to begin with. `friendlies` is still there for the lab and the tests.

Two things are not the same as in a season of your own:

- Training is not acted out, because it would make the wait half as long again. Everyone gets an ordinary week's worth of practice at the skills of his position instead. Over a matchday that comes to about the same growth as real drills.
- No film or match by match figures of your own men are kept.

It plays in the background, all the while you choose a club, meet your staff (`src/ui/lobby.tsx`, `src/world/welcome.ts`). Nothing is saved until you start work, so closing the page in the lobby loses the world. In a browser on a four core machine it took 4 minutes 50 seconds with 32 clubs and 8 minutes 49 seconds with 44 (2 January 2027, one run each). On 1 January it was 2 minutes 17 seconds with 32. Part of that is the engine: a match took 1.0 seconds on one core before PR 108 and takes 1.6 now. It has not been timed on a real phone. The staff introduce themselves and say nothing about the team, so there is no need to read them twice. What they say about themselves is true of how they work (`introduces`).

What you promise the board changes the first season only: aim one step higher and there is a quarter more to spend, one step lower and there is a fifth less. They see you once the season is over, and that is the only thing they ask.

## The years before that (`src/world/past.ts`)

Worked backwards from the man he is now, in well under a second for everybody:

1. **How good he was.** His skills at each earlier age, undoing what the years do. Some grew up quickly and some slowly.
2. **Where he was.** At his present club since the day he joined it. Before that, a club whose level suited him then, for one to five seasons. Men from abroad usually start at home. Clubs abroad and below the two divisions are only names (`elsewhere.ts`).
3. **How much he played.** Minutes an appearance are learned by position. More the better he was than his team-mates, less as a boy, and now and then a season spoiled by injury.
4. **What he did.** Drawn from what the engine gives men like him, moved a little by how his played season went beyond what was expected, with as much luck as a real season has.

It is evidence, like any season's figures, and not a rating in disguise. A record has lucky and poor years in it.

Past league tables, champions and matches do not exist. If you add up everybody's goals at one club in 2019, they need not make a real team.

## What the engine gives men like him (`src/world/past.data.ts`)

Learned from played seasons by `lab/past.ts`, from skills, character, height and the club's level. **Do it again after a change to the engine that moves the figures in `docs/ENGINE.md`**:

```bash
mkdir /tmp/y
node --import tsx lab/year.ts /tmp/y ya yb yc yd t t:2      # four minutes each on four cores
node --import tsx lab/past.ts /tmp/y ya,yb,yc,yd t,t-2 write
node --import tsx lab/level.ts /tmp/y ya,yb,yc,yd t,t-2 write   # always after lab/past.ts
node --import tsx lab/careers.ts /tmp/y/t.year              # the careers that come out, beside the played season
```

How true it is, measured 2027-01-02 on a world it had not learned from, among men who played 1,200 minutes. 1 is perfect agreement with the season he really played. The first column is that same season played a second time, so it is the most anything could score. The second is what the game uses: made up from who he is, moved a little by how his played season went.

| Figure | Played again | Made up |
|---|---|---|
| Goals | 0.64 | 0.37 |
| Shots | 0.83 | 0.76 |
| Chances made | 0.62 | 0.49 |
| Passes | 0.84 | 0.79 |
| Tackles | 0.65 | 0.54 |
| Dribbles | 0.85 | 0.66 |
| Saves | 0.59 | 0.53 |
| Match rating | 0.65 | 0.59 |
| Assists | 0.20 | 0.20 |
| Clean sheets | 0.44 | 0.19 |

Goals are further from the played season than they were on the last engine (0.54), and the reason has not been looked into.

Level with played seasons too. Regulars of 23 to 31 in that unseen world, made up against played: strikers' goals 0.93, keepers' saves 0.87 and ratings within 0.06 for every position. Goals by defensive midfielders come out at half what they play to, but those are few. Two things keep it there: minutes an appearance are learned by position, because strikers are taken off and keepers are not, and `lab/level.ts` learns what is still out, keeping only what was out in every world. Still off: a striker's best years reach about 30 goals where a played season now and then reaches 35. Assists are mostly luck in the engine, so they say little in either.
