# How the scouts work

A scout never reads a player's ratings, apart from the rough level any profile shows. He goes by what players do in matches.

1. **Notes.** Every match in both divisions runs in full. `src/world/watch.ts` adds what a man in the stand with a stopwatch would write: top speed, journeys up and back, running before and after the 65th minute. `src/world/seen.ts` keeps the totals on each player (`Player.seen`). Last season counts for a little under half.
2. **The brief.** `src/world/brief.ts` finds the position, qualities and limits in plain words by pattern matching. It says what it cannot judge and what it did not follow. The manager can change what it understood before anyone is sent.
3. **The list.** `src/world/scouting.ts` compares everyone who would come and can be afforded with others in their position. Few matches means a mark near the middle.
4. **Trying them.** The best six each play in our side, in the background, against the same opponents with the same luck as our own man. A scout with a better `eye` fits in more matches. A bold one leans towards talent, a careful one towards men he is sure of. This repeats after each of the next two matchdays, then the list only follows new real matches.

Trials never touch the career's own dice. Work still to do is saved with the career (`Brief.due`).

## What a scout may judge

`npm run lab:scouts` compares odd and even matches. The `settles` figures in `src/world/seen.ts` are matches needed before half of what a scout sees is the man; they come from two worlds of 14 matchdays on the engine as of PR 13. There are too few attacking midfielders in a world to measure them on their own, so they use the general figure. A quality is offered only for positions where the two agree. Finishing, shot stopping and crossing accuracy do not settle within a season, so matches cannot judge them.

They are tested instead (`src/world/drills.ts`, which coaching and training share). Everyone who could be asked gets the same attempts from the same spots, struck and saved by the real engine against an ordinary opponent. A scout with a better `eye` watches more of them, from about 100 to 320. `npm run lab:drills` compares that with 1,500 other attempts. Over 60 men per drill:

| Drill | Weakest, middle, best | Agreement after 100 | After 200 |
|---|---|---|---|
| Shots scored | 18%, 27%, 35% | 0.94 | 0.94 |
| Shots on target saved | 64%, 72%, 82% | 0.88 | 0.96 |
| Crosses a team-mate could reach | 47%, 72%, 99% | 0.99 | 0.99 |
| Passes on target | 58%, 87%, 99% | 0.97 | 0.99 |
| Got past his man | 57%, 76%, 91% | 0.95 | 0.97 |
| Stopped his man | 14%, 39%, 55% | 0.86 | 0.94 |

Scouts use the first three. The rest, and sprints, are for coaching: scouts judge those from matches, which show them well enough. Each attempt also carries a `quality`, which leaves the luck out and settles sooner.

In the one-against-one drills the dribbler must be clear of his man and still on the ball fourteen metres past where they met, inside nine seconds. When drawing level was enough, the middle man got past 89% of the time and defenders could hardly be told apart (0.59 after 100). Defending follows tackling most (0.82), then pace (0.68), and positioning only a little (0.19).

Vision now shows in matches (see `docs/ENGINE.md`), but only over a couple of hundred of them, so scouts still say they cannot judge it and point to the chances a man makes.

After an engine change, measure all of this again.

## Words and numbers

A scout talks in words only: `verdict` never quotes a number. Everything he measured is one tap away under "What he saw" (`figures`): the player at his club, pictured in our side, our own man in the same fixtures and the usual man in the position, with how many matches or attempts each comes from.

## Does he get it right?

`npm run lab:scouts -- "a brief"` plays each man in our side for about 13 more matches he has not seen. Measured in one world after 8 matchdays, one go of trials. Figures are spreads above a usual man in the position.

| Brief | His top three | Others he could have named | Six best rated | Agreement |
|---|---|---|---|---|
| Full back: up and down, quick, does not tire | 0.64 | 0.04 | 0.50 | 0.92 |
| Right winger: beats his man, makes chances | 0.54 | -0.34 | 0.02 | 0.78 |
| Tall centre half, good in the air | 0.60 | 0.04 | 0.24 | 0.35 |
| Holding midfielder: wins it, keeps it | 0.52 | -0.53 | 0.17 | 0.76 |

"Others" are a sample of the men who could be asked. Agreement is the correlation between his marks and what happened, over 12 to 19 men. It flatters him slightly, because the same real matches are used to line up the two flanks. Headers are the weakest: they need more matches than one go gives.

He says whether a man does what was asked. He does not say how many points the man is worth: that is far too small to see in a few matches.

## Film

A scout brings back clips of the men he is following and the names he has put forward: up to two good and two bad passages a match, with a line on what the man did. `src/world/moments.ts` chooses them from everything that happened in the match, and gives more weight to what led to a shot or a goal. A man who did nothing wrong has no bad clips.

Matches with a scout in the stand are played with a tape running (`src/match/scoutfilm.ts`), the passages are cut out and the tape is thrown away. The result is exactly the one it would have been. Each match comes to a few kilobytes per man, kept with the career's other film, not in the save. His last three matches are kept, until the end of the season unless he is still being watched or is on the shortlist.
