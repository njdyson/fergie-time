# Player faces

Every footballer in the game wears one of these portraits. They are invented people, painted once by an image model and shipped with the game as plain files, so a new career costs nothing. `src/world/faces.ts` deals them out: a face is used once in a career and never again, even after its owner retires.

## Adding more

The men already in the game are never drawn, changed or renumbered. Raise the numbers in `NEED` in `plan.mjs`, then run these from this folder on a new, empty folder outside the repo (`$F`). Python needs `numpy scipy pillow dlib-bin face_recognition_models`.

| Step | What it does |
|---|---|
| `node plan.mjs $F` | Describes in words each extra man needed (`people.mjs`). |
| `node run.mjs $F 9` | Draws the new sheets, 24 pictures each, about five cents a sheet, and stops at $9. Needs `OPENAI_API_KEY`. Stops cleanly if the account runs dry; run it again to carry on. |
| `python look.py $F` | Finds the face in every picture, notes faults, and measures each man with several slight changes of bone structure. |
| `python same.py $F` | Checks that each man is still himself at 25 and 33. |
| `python pick.py $F` | Chooses the bones that keep every new man furthest from his nearest double, among the new men and those in the game. Writes `pairs.png`, the closest pairs left. |
| `python build.py $F ../../public/faces ../../src/world/faces.data.ts` | Cuts the new portraits out and adds them to the end. The shirt becomes see-through, so the club colour behind it is the shirt. Updates `library/`. |

Look at every sheet and at `pairs.png` before building. Some sheets come back with the wrong number of men: delete those and draw them again. The checks do not catch everything.

## The manager's staff

`node staff.mjs $F 0.5` draws 96 older men, 35 to 70, for assistants, coaches and scouts: four sheets of 24, one picture a man, about twenty cents in all. Add `words` to the end to see the first request without spending anything. Behind a proxy, Node needs `NODE_USE_ENV_PROXY=1`. `python staff.py $F ../../public/staff ../../src/world/stafffaces.data.ts` then cut them out and wrote down how old each man looks. This has been done: 95 are in the game (one was too like another), and players never wear them.

## Good to know

- `library/` holds what the next batch needs: every man's description (`plan.json`), his bones (`bones.json`) and the measurements of his finished face (`measured.npz`). The painted sheets themselves are not kept.
- Saves remember a man by his number, so men are only ever added to the end.
- The library is sized for about ten seasons of a career with 32 clubs, taking the most men of each kind that any of eight test careers needed, and then about 700 more for the men who come on to the market from outside the leagues. After that, players without a face get a plain silhouette until more are added.
- Men who start older only have the pictures they need: one if they start past thirty, two if they start in their prime.
