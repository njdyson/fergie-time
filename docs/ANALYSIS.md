# How the analysis room works

The game is meant to reward the manager who reads the data best. So the room shows what was counted and how far to trust it, and never says what to do about it.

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

- **Goals added, in the box, from range and by heading:** the value of the shot once struck, less what most men make of a chance like that, for every ten tries. The three are kept apart because they need different skills. The keeper and anybody who blocks it have no part in it.
- **Goals kept out:** what an ordinary keeper would have let in from the shots on target he faced, less what went in.

Nobody's true qualities are used, only what the shot did. What most men make of a chance was fitted to 11,000 shots by league sides, so nought is about the average man in the league. It is a figure, not a verdict: see how far to trust it, below.

## How far to trust a figure

- **Likely range.** The true figure is inside it four times out of five. It comes from how much the man varies from match to match, steadied by how much others in his position vary while he has played little. Percentages use the number of tries instead.
- **Down to the men, not luck.** The share of the gaps between these players that is more than match to match luck would make. After a season (`npm run lab:numbers`) most passing and running figures are above 80%, expected goals about 80 to 90%, goals 0 to 60%, assists 10 to 40%, and the share of crosses found or men beaten is often near 0.
- It measures whether a figure is a lasting difference, not whether it is a good quality. A man in a strong side has better figures than the same man in a weak one, and working that out is left to the manager.

## Did it work?

`src/world/luck.ts` takes two sets of my league matches. Each match is first set against what that opponent usually allows and what playing at home is usually worth. Then the matches are shuffled 2,000 times to see how often a gap as big turns up by chance. Under 5 in 100 is called hard to put down to luck, under 20 a hint. Fewer than four matches on either side gets no verdict.

## What is never shown

A rating is a band. It narrows as we get to know a man, down to 8 points for a skill and 5 for his level, and stops there, for our own players too. The truth is inside the band but as likely to be near an end as in the middle, and the band narrows on to its final place and not on to the truth, so watching it shrink gives nothing away (`guess` in `src/world/player.ts`).

Prices and wages follow what football thinks of a man, which is up to 4 points out either way, for good (`talk`). Otherwise his price could be worked back to his exact level. It also means there are bargains to be found.

"Pick for me", the suggested roles and the player to watch out for work from the middle of the bands, because that is all our own people have.
