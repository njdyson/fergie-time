# How the analysis room works

The game is meant to reward the manager who reads the data best. So the room shows what was counted and how far to trust it, and never says what to do about it.

## Review last match

The reports from after the final whistle (`src/ui/postmatch.tsx`), open until the next match is played. The maps and film come from the latest match, which is kept in full (`docs/FILM.md`). That film also holds what each man on the ball weighed up: his choice and up to four others, with the pressure on him. Nothing is kept about what men off the ball were thinking.

## What is kept

Every match in both divisions is played in full. `keepNumbers` in `src/world/numbers.ts` keeps, for the season being played:

- each player's totals, 62 columns, separately for each kind of position he has played
- the same columns for both sides in every match, with the score, possession and shape
- every shot: who, when, where, how good, what came of it
- where each side received the ball, 12 squares by 8
- my own men match by match, and how my side was set up at kick-off

Last season is kept without its shots and maps. Anything older goes. One full season takes about 0.5 MB of a packed save (1.5 MB unpacked), against a server limit of 12 MB.

The columns are a saved format: add to the end only. A figure added while careers are under way needs its own count of minutes or tries (`over` or `of` in `FIGS`), or the matches before it was kept would pull it towards nothing. Figures are named and counted as on the page after a match. Which way passes went comes from `src/world/passes.ts`, used by both.

## Finishing and goalkeeping

Goals mix up four things: how good the chance was, how well it was hit, how good the keeper was, and luck. So each shot is valued twice. Expected goals says how good the chance was before he hit it. Once it is struck, the engine asks how often an ordinary keeper, stood where this one is, would let that very shot in (`armKeeper` in `src/engine/kick.ts`).

- **Finishing, in the box, from range and headers:** the value of the shot once struck, less what most men make of a chance like that, for every ten tries. The three are kept apart because they need different skills. The keeper and anybody who blocks it have no part in it.
- **Goals kept out:** what an ordinary keeper would have let in from the shots on target he faced, less what went in.

Nobody's true qualities are used, only what the shot did. What most men make of a chance was fitted to 12,000 shots by league sides, so nought is about the average man in the league. It is a figure, not a verdict: see how far to trust it, below.

## How far to trust a figure

- **Likely range.** The true figure is inside it four times out of five. It comes from how much the man varies from match to match, steadied by how much others in his position vary while he has played little. Percentages use the number of tries instead.
- **How far to trust it,** in the tooltip on each heading (`src/ui/explain.ts`). The share of the gaps between these players that is more than match to match luck would make. After a season (`npm run lab:numbers`) most passing and running figures are above 80%, expected goals about 80 to 90%, goals 0 to 60%, assists 10 to 40%, and the share of crosses found or men beaten is often near 0. Under 35% the column is shaded grey.
- It measures whether a figure is a lasting difference, not whether it is a good quality. A man in a strong side has better figures than the same man in a weak one, and working that out is left to the manager.

## Did it work?

`src/world/luck.ts` takes two sets of my league matches. Each match is first set against what that opponent usually allows and what playing at home is usually worth. Then the matches are shuffled 2,000 times to see how often a gap as big turns up by chance. Under 5 in 100 is called hard to put down to luck, under 20 a hint. Fewer than four matches on either side gets no verdict.

## Overall scores

Attacking, passing, defending and physical, out of 100, with goalkeeping for keepers (`scoresOf` in `src/world/numbers.ts`). Each is the plain average of a man's places among everybody in his kind of position, on a handful of figures (`GOES_IN`), so 50 is ordinary. The figures are ones that say how well he does a thing. How often he tackles or clears says more about his team, and averaging those in made the defending score worthless.

They come from this season once he has played 450 minutes, from last season until then, which in a new career is the one played before you arrived (`docs/PAST.md`). Careers begun before that was added had three friendlies to go on. The page says which.

## What is never shown

No rating is shown, for anybody, in any form.

Prices and wages go by what football thinks of a man, kept as `fame` (`src/world/repute.ts`). Four fifths of that is the size of his club and how last season went beside others in his position and division: goals and assists, or clean sheets for those who keep them. One fifth is how good he is, give or take a fixed 4 points. Most of it moves in the summer, and a little every four matchdays as this season takes over from the last. So a good player after a poor year goes cheap. Rival clubs shop half by what they see and half by reputation, so a man who has been lucky can be sold for more than he is worth.

"Assistant Picks", the suggested roles and the player to watch out for work from that reputation and the overall scores (`asJudged`). For our own men the staff add a rough view of their own, as people who work with them every day. They are good at it, not perfect, and nothing built on it may show a number.

Staff may still put things in words: what the coaches think of a young player's future, what a scout says stands out about a man once he knows him, and the two words under every name. Those come from rough bands (`guess` in `src/world/player.ts`) and say nothing about how good he is overall.
