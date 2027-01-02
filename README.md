# Fergie Time

A football management game where nothing on the pitch is scripted. Twenty-two players look at the same ball, price the same kinds of option in the same way, and do different things because they are different people.

It runs in the browser. Matches are full length, simulated ten times a second, and shown to you as highlights.

## Run it

```bash
npm install
npm run dev        # the game on http://localhost:5173, the save server on port 3001
```

Under `npm run dev` you can play without an account. The live game cannot be reached without one: see below. Careers are saved in the browser, and can be exported to a file from the Settings page. Being signed in keeps a second copy on the server, and the career carries on from whichever device went furthest. If it was carried on separately on two, the title screen asks which to keep (`src/ui/copies.ts`).

```bash
npm run build && npm start   # what the live server runs
npm test                     # engine, match, career and server tests
```

## Who can play

An account needs an invite code, and each code makes one account. The owner makes codes, and can shut people out, under "Invite people" on the title screen. `npm run invite -- "who it is for"` makes one from the command line, which is how to get into a copy you run yourself (on the built game, or `/door.html` under `npm run dev`).

`server/gate.ts` stands in front of everything that is built. Somebody who is not signed in gets `door.html` and the files listed in `dist/door.json`, which the build works out; any other file is refused, portraits included. So whatever goes into `dist` is only for people who are signed in. The sign-in page (`src/door.tsx`) must not import the game, and the build stops if it does. None of this hides what is in the repository itself.

The first signed-in account to open the game with the owner's link becomes the owner. Only a fingerprint of the code in that link is kept (`server/routes/invites.ts`).

## On a phone

The game can be added to the home screen and then opens without a connection. `public/manifest.webmanifest` describes the app, `src/sw.js` keeps one version of the game's files for when there is no server, and `src/ui/install.tsx` offers it on the title screen. The page itself always comes from the server when it can, so the home screen game updates like any other. It only runs in a build, not under `npm run dev`. On iPhones the home screen game cannot see careers kept in the browser, or the other way round.

On a small screen the pages are behind one menu button (`src/ui/menu.tsx`), and during a match the pitch stands on end with a single row of buttons under it. Turned on its side, the pitch takes the full height with the score and buttons down the right; film in 3D fills the whole screen, and its buttons go away while it runs until the picture is tapped. Patterns, Did it work?, setting players side by side and the long tables about an opponent need more width than an upright phone has, so they appear when it is turned on its side or on a bigger screen. `src/ui/screen.ts` says how much room there is.

The icon is `public/icon.svg`. `tools/icon/app.svg` is the same picture running to the edges, for phones that cut their own shape; the files in `public/icons` are exported from the two. `tools/body` makes the footballer used in the 3D view, and `tools/moves` the recorded movement he uses.

## Where things are

| Folder | What it does | May import |
|---|---|---|
| `src/engine` | One match. Knows nothing about seasons, money or screens. | nothing else |
| `src/world` | The career: clubs, players, staff, market, training, seasons, the cup, the board. | `engine` |
| `src/match` | Match day: runs the engine in workers, records it, works out the assistant's comments afterwards, picks highlights, writes commentary, draws the pitch, and shows clips in 3D. | `engine`, `world` |
| `src/talk` | Talking to the staff: what the assistant is told, what he can look up, what he can suggest, and the one file that knows which AI model answers. | `engine`, `world`, `match` |
| `src/ui` | Screens (Preact and signals). | all of the above |
| `server` | Accounts and saved careers. It stores the files and never looks inside a career. | none of the above |
| `lab` | Plays large numbers of matches and reports what came out. | `engine`, `world`, `match` |

A match is a pure function of its two team sheets and a seed. The same input gives the same match, to the tick. (Tested in Node and Chromium on one machine; other browsers may round some maths differently.) That is what makes rewinding and testing possible.

## How big the leagues are

A new career has 32 clubs (16 and 16) or 44 (20 in the First Division and 24 in the Second). It is chosen on the page where you take a job, and cannot change afterwards. Nothing stores the size: a division is however many clubs have that `div`, so count them and never write 16. `SMALL`, `FULL` and the calendar for each are in `src/world/season.ts`.

With 44, everybody plays at 38 weekends and the Second Division plays eight more rounds in midweek, so the same matchday can be a different round in each division: ask `roundOn`. The cup has a preliminary round for the Second Division only. Its number is -1, because 4 is always the final. The matches are played by the same engine, and a 32 club career comes out exactly as it did before there was a choice.

## Read next

- [How the match engine works](docs/ENGINE.md)
- [How the scouts work](docs/SCOUTS.md)
- [How the coach works](docs/COACHING.md)
- [How training works](docs/TRAINING.md)
- [How the analysis room works](docs/ANALYSIS.md)
- [The money, and what players cost](docs/MONEY.md)
- [The staff market](docs/STAFF.md)
- [The academy](docs/ACADEMY.md)
- [Talking to the staff](docs/TALK.md)
- [Players' and staff's minds](docs/MINDS.md)
- [Does good analysis win?](docs/SKILL.md)
- [The season before, and everybody's past](docs/PAST.md)
- [How film is kept](docs/FILM.md)
- [Real teams, and the private file they come from](docs/REAL.md)
- [The original design brief](docs/match-engine-design-brief.docx)
- [The plan for version two](.planning/V2-OVERHAUL.md)
