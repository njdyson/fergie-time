# Player faces

Every footballer in the game wears one of these portraits. They are invented people, painted once by an image model and shipped with the game as plain files, so a new career costs nothing. `src/world/faces.ts` deals them out: a face is used once in a career and never again, even after its owner retires.

## The steps

Work in a folder outside the repo (`$F` below). Python needs `numpy scipy pillow dlib-bin face_recognition_models`.

| Step | What it does |
|---|---|
| `node plan.mjs $F` | Decides how many men of each background are needed and describes each man in words (`people.mjs`). Adds to whoever is there already. |
| `node run.mjs $F 9` | Draws every sheet that is missing, 24 pictures each, about five cents a sheet, and stops at $9. Needs `OPENAI_API_KEY`. Stops cleanly if the account runs dry; run it again to carry on. |
| `python look.py $F` | Finds the face in every picture, notes faults, and measures each man with several slight changes of bone structure. |
| `python same.py $F` | Checks that each man is still himself at 25 and 33. |
| `python pick.py $F` | Chooses the bones that keep every man furthest from his nearest double. Writes `pairs.png`, the closest pairs left. Look at it. |
| `python build.py $F public/faces src/world/faces.data.ts` | Cuts the portraits out. The shirt becomes see-through, so the club colour behind it is the shirt. |

## Rules

- `library/` keeps every man's description (`plan.json`) and chosen bones (`bones.json`). The painted sheets themselves are not in the repo. To add men, start a folder with both files so `plan.mjs` knows who exists, and compare the newcomers with the finished portraits in `public/faces` as well as with each other: `pick.py` only compares men whose sheets are in the folder.
- **Only ever add to the end.** Saves remember a man by his number. Reordering or removing men changes faces in people's careers.
- The library is sized for about ten seasons, taking the most men of each kind that any of eight test careers needed. After that, players without a face get a plain silhouette until more are added.
- Men who start older only have the pictures they need: one if they start past thirty, two if they start in their prime.
