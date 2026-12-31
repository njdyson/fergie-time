# Fergie Time

A football management game where nothing on the pitch is scripted. Twenty-two players look at the same ball, price the same kinds of option in the same way, and do different things because they are different people.

It runs in the browser. Matches are full length, simulated ten times a second, and shown to you as highlights.

## Run it

```bash
npm install
npm run dev        # the game on http://localhost:5173, the save server on port 3001
```

You do not need the server to play. Careers are saved in the browser, and can be exported to a file from the Club page. Signing in keeps a second copy on the server.

```bash
npm run build && npm start   # what the live server runs
npm test                     # engine, match, career and server tests
```

## Where things are

| Folder | What it does | May import |
|---|---|---|
| `src/engine` | One match. Knows nothing about seasons, money or screens. | nothing else |
| `src/world` | The career: clubs, players, staff, market, training, seasons, the cup, the board. | `engine` |
| `src/match` | Match day: runs the engine in workers, records it, works out the assistant's advice and his comments afterwards, picks highlights, writes commentary, draws the pitch. | `engine`, `world` |
| `src/ui` | Screens (Preact and signals). | all of the above |
| `server` | Accounts and saved careers. It stores the files and never looks inside a career. | none of the above |
| `lab` | Plays large numbers of matches and reports what came out. | `engine`, `world`, `match` |

A match is a pure function of its two team sheets and a seed. The same input gives the same match, to the tick. (Tested in Node and Chromium on one machine; other browsers may round some maths differently.) That is what makes rewinding, forecasting and testing possible.

## Read next

- [How the match engine works](docs/ENGINE.md)
- [How the scouts work](docs/SCOUTS.md)
- [How the coach works](docs/COACHING.md)
- [How training works](docs/TRAINING.md)
- [How the analysis room works](docs/ANALYSIS.md)
- [How film is kept](docs/FILM.md)
- [The original design brief](docs/match-engine-design-brief.docx)
- [The plan for version two](.planning/V2-OVERHAUL.md)
