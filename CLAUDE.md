# Fergie Time: notes for whoever works on it next

A browser football management game. Start with [README.md](README.md), then [docs/ENGINE.md](docs/ENGINE.md) for how matches work and which realism measures are still off.

## What matters most

- The engine comes first: play should emerge from 22 different people making choices, never from scripted results. Players should be recognisably unique, on the pitch and off it.
- The original design brief in `docs/` still stands. Version 1 was a sketch and is gone. In `.planning/`, only `V2-OVERHAUL.md` describes the current game; the rest is version 1 history.
- The look is a neon stadium at night, with painted portraits.

## Working on it

- `npm run dev` runs the game, `npm test` runs every test (about a minute), `npx tsc --noEmit` checks types. Run the engine tests alone if the machine is busy: vitest can report a timeout that is not a real failure.
- After changing the engine, run `npm run lab` and compare with the tables in `docs/ENGINE.md`. Passing tests do not prove it still looks like football. If the figures players get have moved, learn players' past seasons again too (`docs/PAST.md`).
- Imports only go one way: `engine` knows nothing of `world`, and `world` nothing of `match`, `talk` or `ui`. The table is in the README.
- A match must give the same result from the same team sheets and seed. Use the seeded generator in `src/engine/rng.ts`, never `Math.random`, in `engine` and `world`.
- Saves belong to people with careers under way. Give new fields a default when an old save is opened (`unpack` in `src/ui/saves.ts`).
- A career has 32 clubs or 44. Count the clubs in a division, never assume 16, and try a screen at both (`README.md`, "How big the leagues are").
- Film of goals is stored as positions, so the tape layout (`POS` and `META` in `src/match/live.ts`, `Act` in the engine) is a saved format. If it has to change, raise `VERSION` in `src/match/film.ts` and keep reading the old one.
- Explanations go in a tooltip, not in text on the page: `<Info about text>` beside the heading, or `data-tip` on anything else, never `title` (`src/ui/hint.tsx`). What stays on the page is what is true now, what staff say, what a choice does, warnings, and what to do when a screen is empty.
- What the staff can say in a talk comes only from what is already on a screen: never a true rating, never the rest of a match that is on tape (`docs/TALK.md`).
- Words on screen belong to football. Nothing about seasons being replayed, matches being simulated, or the engine: this is meant to be a football world, not a program.
- A phone held upright gets less on a page, not the same page squeezed: one thing to do first, the rest behind a button, and what needs width (`phone` in `src/ui/screen.ts`) left to a bigger screen. Every page is behind the menu button, and a match never scrolls. Check a match both ways up: on its side a phone has width but hardly any height (`sideways`).
- Look at screens in a real browser, at desktop and phone size, before calling them finished.

## Going live

Pushing to `main` deploys to the live site within a couple of minutes (`.github/workflows/deploy.yml`). Work on a branch and get the owner's go-ahead first.

Anyone with the game open is told a new version is out, between matches only (`src/ui/version.tsx`). Until they refresh they are still running the old one, which is why a build leaves the previous files in `dist`.

Nobody gets the live game without an account, and accounts need an invite code (README, "Who can play"). The server refuses every built file to strangers, so keep `src/door.tsx`, `src/ui/signin.tsx` and `src/ui/account.ts` free of anything from the game. The repository is public: nothing private belongs in it, whatever the gate does. The one exception the owner chose is the packed `real/real.teams`; no real club or player is named in code, tests, commits or pull requests (`docs/REAL.md`).

## Player faces

2,500 invented men, enough for about ten seasons of a career with 32 clubs and six with 44. Nobody's face is used twice in one career, except that of a man from outside the leagues whom nobody signed, which comes back after a whole season, and players get a silhouette once the faces run out. The manager's staff have 95 pictures of their own, aged 35 to 70, in `public/staff`. Adding more is described in [tools/faces/README.md](tools/faces/README.md); it costs money on an image account, about half a cent a man, so ask first. Never reorder or remove men: saves remember them by number.
