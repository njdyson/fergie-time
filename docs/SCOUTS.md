# How the scouts work

A scout never reads a player's ratings, apart from the rough level any profile shows. He goes by what players do in matches.

1. **Notes.** Every match in both divisions runs in full. `src/world/watch.ts` adds what a man in the stand with a stopwatch would write: top speed, journeys up and back, running before and after the 65th minute. `src/world/seen.ts` keeps the totals on each player (`Player.seen`). Last season counts for a little under half.
2. **The brief.** `src/world/brief.ts` finds the position, qualities and limits in plain words by pattern matching. It says what it cannot judge and what it did not follow. The manager can change what it understood before anyone is sent.
3. **The list.** `src/world/scouting.ts` compares everyone who would come and can be afforded with others in their position. Few matches means a mark near the middle.
4. **Trying them.** The best six each play in our side, in the background, against the same opponents with the same luck as our own man. A scout with a better `eye` fits in more matches. A bold one leans towards talent, a careful one towards men he is sure of. This repeats after each of the next two matchdays, then the list only follows new real matches.

Trials never touch the career's own dice. Work still to do is saved with the career (`Brief.due`).

## What a scout may judge

`npm run lab:scouts` compares odd and even matches. A quality is offered only for positions where the two agree. Finishing, shot stopping, crossing accuracy and vision do not settle within a season, so he says he cannot judge them.

## Does he get it right?

`npm run lab:scouts -- "a brief"` plays each man in our side for about 13 more matches he has not seen. Measured in one world after 8 matchdays, one go of trials. Figures are spreads above a usual man in the position.

| Brief | His top three | Others he could have named | Six best rated | Agreement |
|---|---|---|---|---|
| Full back: up and down, quick, does not tire | 0.83 | -0.01 | 0.55 | 0.91 |
| Right winger: beats his man, makes chances | 0.36 | -0.39 | -0.03 | 0.76 |
| Tall centre half, good in the air | 0.48 | 0.10 | 0.16 | 0.53 |
| Holding midfielder: wins it, keeps it | 0.44 | -0.41 | 0.13 | 0.70 |

"Others" are a sample of the men who could be asked. Agreement is the correlation between his marks and what happened, over 12 to 19 men. It flatters him slightly, because the same real matches are used to line up the two flanks. Headers are the weakest: they need more matches than one go gives.

He says whether a man does what was asked. He does not say how many points the man is worth: that is far too small to see in a few matches.
