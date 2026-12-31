# How film is kept

Everything you watch is on a tape: where all 22 men and the ball were, ten times a second. After a match some of it is kept so that you can watch it again.

| What | Kept until | Size, zipped |
|---|---|---|
| Every goal, for and against | for good | about 3 KB each |
| The best chances, for and against | the season ends | about 3 KB each |
| Your latest match in full | your next match | under 1 MB |

Only your own matches are kept. A season comes to roughly a quarter of a megabyte of goals.

## Why positions and not the seed

A match can be played again from its team sheets, its seed and your orders, but only until the engine next changes. Film holds what happened, so it still shows the same goal after any engine update. It does depend on the layout of the tape: see `VERSION` in `src/match/film.ts`.

## Where it lives

Film sits beside the career, not inside it (`src/ui/cupboard.ts`). The career is written after every change you make, and carrying film each time would slow that down. It has its own browser database, so a fault there cannot harm a career.

- **Signed in:** film follows the career to the server, and other devices fetch a reel when you press it.
- **Download a copy:** the file takes the film on this device with it. Film that is only on the server is not included.
- **Deleting a career** deletes its film.

## The pieces

- `src/match/film.ts` cuts passages out of a tape, packs them and opens them again. It needs no screen, so it works in a worker.
- `src/match/hisday.ts` reads one man's match off the film: where he was, how he ran and what he passed. Every pass is kept beside the positions of the latest match, because the film alone does not say who meant what. The team maps after a match (`src/ui/matchteam.tsx`) add those readings together for a side.
- `src/ui/film.tsx` is the viewer. It plays any list of passages, from one match or several.
- `server/routes/film.ts` keeps the server's copy.
- A reel marked `scouted` is about one player and is never tidied away by the rules above.
