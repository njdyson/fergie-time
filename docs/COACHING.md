# How the coach works

`src/world/coaching.ts`, `src/world/drills.ts`, `src/ui/coach.tsx`

Open one of your own players and ask the coach to look at him. The coach puts the whole squad through the same drills, played by the real engine in the background, and compares the man with his team-mates. He never looks at a rating, and nothing about the player changes.

- **One session between matches.** Each adds to the last, so he grows surer. After five he has seen enough. After fourteen matchdays, or a new season, it is out of date and he starts again.
- **A better coach sees more.** His `eye` sets how many attempts he gets through in a session, from about 20 to 60. The youth coach takes no part. A further first-team coach, which only careers from before there were youth coaches can have, adds half of what he would see alone (`goesNow`). No false error is added.
- **He says when he does not know.** Each drill has a `settles` number: the attempts after which half of what you see is the man and not the luck. Until he is 60% sure he will not place a man, and says so if it matters in that position.
- **He talks like a coach.** No drill counts or timings in what he says. "What he saw" under his report has every number he went on, with the squad's average and best, and the figures from real matches.
- **Match evidence** comes from the same notes the scouts keep (`seen.ts`).

`npm run lab:coach` measures how soon each drill ranks the outfield players of one squad correctly, against 600 other attempts:

| Drill | 30 attempts | 60 | 120 | 240 |
|---|---|---|---|---|
| Passing | 1.00 | 0.99 | 0.99 | 1.00 |
| Crossing | 1.00 | 1.00 | 1.00 | 1.00 |
| Finishing | 0.95 | 0.95 | 0.97 | 0.98 |
| Gets past his man | 0.84 | 0.90 | 0.93 | 0.95 |
| Stops his man | 0.50 | 0.60 | 0.75 | 0.82 |

Measured on the engine after PR 36, the two one on ones over ten squads and against 360 other attempts. Defending takes the longest: about 105 attempts before he will judge a man, which is two or three sessions for a good coach and five or more for a poor one. The real differences within a squad are 6.1 in every hundred attempts. They fell to 4.9 after the seventh round (PR 31), and PR 36 brought them back. Measure again when the engine changes how shots or one on ones go.

Shot stopping is not in that table, because a club has only two or three keepers. Across all 64 keepers it agrees 0.99 after 30 attempts: it goes by how well he dealt with each shot, not by whether it went in. The coach says which of ours is better and no more.

Speed and stamina come from forty sprints with four seconds between them, and need no repeats. Stamina falls into two groups, those who fade and those who do not, because of how the engine lets a man get his breath back. The coach does not rank men who are level.

He does not judge vision, positioning, marking or heading. No drill shows them yet.
