# How the scouts work

A scout never reads a player's ratings. He goes by what players do in matches, and by reputation when he decides who is worth a look.

1. **Notes.** Every match in both divisions runs in full. `src/world/watch.ts` adds what a man in the stand with a stopwatch would write: top speed, journeys up and back, running before and after the 65th minute. `src/world/seen.ts` keeps the totals on each player (`Player.seen`). Last season counts for a little under half. Only matches in his own kind of position count, and if he becomes known for another kind the notes start again.
2. **The brief.** With a key, the manager talks it through with the scout and an AI model fills in the brief ([TALK.md](TALK.md)). Without one, or when it does not answer, `src/world/brief.ts` finds the position, qualities and limits in plain words by pattern matching. It says what it cannot judge and what it did not follow. Either way the scout says back what he understood, and the manager changes it by saying so.
   - In the middle of the pitch a side is taken as a foot: a left sided centre half is a left footed one.
   - "Cheap" is a limit: a quarter of our money at most. "Good value" is not a limit but counts in a man's favour: what he would cost a year, fee and wages, against what men rated as highly in his position usually cost (`worths`).
   - To teach it another phrase, add it there and to the cases in `src/world/test/scouts.test.ts`.
   - "A left back or a left winger" is one brief with two positions (`Wish.also`), and so is "a left sided player". Each man is compared with others in his own position and tried there (`partsOf`). The order goes by how much better he is than the man we have, and each position gets at least two names.
3. **The list.** `src/world/scouting.ts` compares everyone who would come and can be afforded with others in their position. Few matches means a mark near the middle.
4. **Trying them.** The best six each play in our side, in the background, against the same opponents with the same luck as our own man. A scout with a better `eye` fits in more matches. A bold one leans towards talent, a careful one towards men he is sure of. This repeats after each of the next two matchdays, then the list only follows new real matches.
5. **The grades.** What he thinks is shown as a letter (`grade`): the same bands as his words, with the middle ones split, and faded with a question mark until he is half sure. The exact figures are one tap away. Grades come from what he saw, never from a true rating. A man he follows gets a report of his own (`judged`, `World.dossiers`, the last 20), on what shows in matches only, because drills are for briefs.

Trials never touch the career's own dice. Work still to do is saved with the career (`Brief.due`).

## What a scout may judge

`npm run lab:scouts` compares odd and even matches. The `settles` figures in `src/world/seen.ts` are matches needed before half of what a scout sees is the man; they come from two worlds of 14 matchdays on the engines as of PR 110 and PR 126, and were changed only where both worlds agreed that they should. Each run is noisy, so the second time a number went half way to what was measured. There are too few attacking midfielders in a world to measure them on their own, so they use the general figure. A quality is offered only for positions where the two agree. Finishing, shot stopping and crossing accuracy do not settle within a season, so matches cannot judge them. Nor do the chances a holding midfielder makes (on PR 110's engine odd and even matches did not agree at all in either world), so he is no longer judged on them.

They are tested instead (`src/world/drills.ts`, which coaching and training share). Everyone who could be asked gets the same attempts from the same spots, struck and saved by the real engine against an ordinary opponent. A scout with a better `eye` watches more of them, from about 100 to 320. `npm run lab:drills` compares that with 1,500 other attempts. Over 60 men per drill:

| Drill | Weakest, middle, best | Agreement after 100 | After 200 |
|---|---|---|---|
| Shots scored | 17%, 32%, 41% | 0.98 | 0.99 |
| Shots on target saved | 56%, 71%, 81% | 0.95 | 0.97 |
| Crosses a team-mate could reach | 43%, 64%, 96% | 0.99 | 1.00 |
| Passes on target | 44%, 67%, 83% | 0.94 | 0.99 |
| Got past his man | 18%, 37%, 48% | 0.86 | 0.92 |
| Stopped his man | 58%, 76%, 90% | 0.86 | 0.93 |

Scouts use the first three. The rest, and sprints, are for coaching: scouts judge those from matches, which show them well enough. Each attempt also carries a `quality`, which leaves the luck out and settles sooner.

In the one-against-one drills the dribbler must be clear of his man and still on the ball fourteen metres past where they met, inside nine seconds. Drawing level is too easy: on an earlier engine the middle man managed it 89% of the time and defenders could hardly be told apart. Defending follows tackling most (0.74), then pace (0.44) and positioning (0.38).

Vision now shows in matches (see `docs/ENGINE.md`), but only over a couple of hundred of them, so scouts still say they cannot judge it and point to the chances a man makes.

After an engine change, measure all of this again.

## Words and numbers

A scout talks in words only: `verdict` never quotes a number. Everything he measured is one tap away under "What he saw" (`figures`): the player at his club, pictured in our side, our own man in the same fixtures and the usual man in the position, with how many matches or attempts each comes from.

## Does he get it right?

`npm run lab:scouts -- "a brief"` plays each man in our side for about 13 more matches he has not seen. Measured in one world after 8 matchdays, one go of trials. Figures are spreads above a usual man in the position.

| Brief | His top three | Best three there were | Others he could have named | Six best rated | Agreement |
|---|---|---|---|---|---|
| Full back: up and down, quick, does not tire | 0.53 | 0.62 | -0.19 | 0.27 | 0.88 |
| Right winger: beats his man, makes chances | 0.22 | 0.36 | -0.34 | -0.02 | 0.81 |
| Tall centre half, good in the air | 0.83 | 0.95 | 0.04 | 0.32 | 0.75 |
| Holding midfielder: wins it, keeps it | 0.47 | 0.49 | -0.58 | 0.24 | 0.72 |

Holding midfielders are scarce: about 67 in a world, against 97 to 135 in the other outfield positions, and often only 5 to 15 would come and can be afforded. On PR 110's engine his top three were no better than the best rated (0.00 against -0.07, and -0.05 against -0.01 with six men to choose from). On PR 126's they were (0.47 against 0.24, and 0.46 against 0.04 in a second world, again with six). About as many central midfielders can also play there, and he does not look at them.

"Others" are a sample of the men who could be asked. Agreement is the correlation between his marks and what happened, over 10 to 19 men. It flatters him slightly, because the same real matches are used to line up the two flanks. It moves by 0.2 or more from one world or engine to the next, so do not read much into one figure. Hardest to judge are how well full backs and midfielders read the game, full backs and central midfielders in the air, which full backs make chances or win their tackles, and which central midfielders stay out of trouble: these take about 10 matches or more.

He says whether a man does what was asked. He does not say how many points the man is worth: that is far too small to see in a few matches.

## Film

A scout brings back clips of the men he is following and the names he has put forward: up to two good and two bad passages a match, with a line on what the man did. `src/world/moments.ts` chooses them from everything that happened in the match, and gives more weight to what led to a shot or a goal. A man who did nothing wrong has no bad clips.

Matches with a scout in the stand are played with a tape running (`src/match/scoutfilm.ts`), the passages are cut out and the tape is thrown away. The result is exactly the one it would have been. Each match comes to a few kilobytes per man, kept with the career's other film, not in the save. His last three matches are kept, until the end of the season unless he is still being watched or is on the shortlist.

## Good young players

A scout on talent with no assignment goes to two to four matches a round, by his eye, at clubs picked by chance (`src/world/talent.ts`). He notes everybody of 21 and under who gets a game, and the eight he likes best are on the Scouts tab: those who would come, whom we could pay for, and who he thinks could play for us one day.

How far a lad could go is a hunch, never a figure. It is as good as the scout's eye and gets surer as he sees the lad again. The grades beside it come from matches, like any other report. He writes only about a lad he calls special and has seen more than once, and once about each.

`npm run lab:talent` lets one scout look for 20 rounds at 12 clubs. Where the men on his list could really end up, beside our side:

| Scout's eye | Called special | On average | The rest of the list | Could become better than our side: special, the rest |
|---|---|---|---|---|
| 0.2 | 3.3 a club | +11 | +5 | 100%, 84% |
| 0.5 | 2.7 | +13 | +7 | 100%, 90% |
| 0.8 | 1.8 | +14 | +8 | 100%, 97% |

Everybody that young who plays regularly averages +7, so the hunch is worth having, and a better scout's more so. The list takes about five rounds to fill, and he writes about twice in the 20.

## The side we play next

The scout on the next opponent, or the better of them if both are, writes a report on the next opponent (`src/world/rivals.ts`), shown in full on Analysis > Opponent, and in short on Home and before the match. He and the assistant can also be asked about it. It has three parts: how they play, who to watch and where they can be hurt. Under each line is the figure it rests on and what is usual in their division, or for a man, in his position.

- **He goes by matches only.** He has watched their last 4 to 12, by how good his eye is, going back into last season if there are not enough. He never sees a rating, nor the orders their manager gives. A test changes both and checks that not a word moves.
- **He leaves out what he is not sure of.** Each thing he can say has a `settles`, as for players: the matches it takes before half of what shows is the side and not the day. Anything nearer than 0.7 of a spread to ordinary, after allowing for that, goes unsaid.
- **Where he says little.** What a side does settles in a few matches. What it gives away mostly does not: how many goals they let in, or which flank they let them in from, says next to nothing about the next match after sixteen of them (agreement 0.0 for goals let in, 0.1 for the flank, one world). So there is no "attack down their left". He names the man instead.
- **Men.** At most one line about each, and nothing said twice. Attackers are mentioned for what they are good at, defenders for what they are not. He adds who of ours is likely to meet him, from both shapes.
- **Who is the better side.** He compares the chances each side makes and gives away, and says so first if there is a clear gap. Against a weaker side he adds that we should not sit back. That is his only word on tactics, because it is the only one that held up (below). Against a side from the other division he says nothing about it.

How often is he right? `npm run lab:rivals -- claims <world>...` splits each side's first 16 matches into odd and even ones, lets him speak from one half and looks at the other. `settles` comes from the same run. On the engine after the opponent round, over two worlds, some habits settle as fast as ever and others now hardly at all, so he says those far less often:

| What he counts | Odd and even matches agree | Settles in, matches |
|---|---|---|
| Average pass, through balls | 0.92, 0.89 | 1 |
| Men beaten | 0.86 | 1.5 |
| Giving it away, possession | 0.70, 0.68 | 3.5 |
| Chances made, less those given away | 0.55 | 6 |
| Tackles won, winning it back | 0.56, 0.54 | 6, 6.5 |
| Attacks through the middle | 0.44 | 10 |
| Headers won | 0.42 | 11 |
| Opponents caught offside | 0.37 | 14 |
| Crosses | 0.34 | 15 |
| Opponents getting past their man | 0.29 | 19 |
| Attacks down one side | 0.49 left, 0.03 right | 20 |
| Danger from headers | 0.19 | 35 |

With these, what he would have said was still true of the side 103 times out of 114. Guessing would manage about half. On the engine before, it was 191 out of 205.

### Does it pay to change tactics for them?

Not yet, beyond one thing: do not sit back against a weaker side. It was measured on two engines.

On the engine of 1 January 2027, hardly. 7,000 matches in two worlds (`npm run lab:rivals -- orders` and `read`) gave one side random orders against an opponent playing its own way. The figures are expected goals, for moving an order from 10 to 90:

| Order | Against anybody | How much that differs from one opponent to the next |
|---|---|---|
| Mentality | +0.33 | 0.06 |
| Pressing | +0.24 | 0.11 |
| Defensive line | +0.21 | 0.15 |
| Marking | +0.18 | 0.00 |
| Compactness | +0.09 | 0.16 |
| Tempo | +0.04 | 0.12 |
| Directness, width, counter-pressing | about 0 | 0.00 |
| Attack down the left rather than the right | 0.00 | 0.00 |

Each is give or take 0.04. The last column has the luck taken out, and its true value could be anything up to about 0.1 more. So the best plan is nearly the same whoever you play: knowing an opponent perfectly and setting every order to suit would be worth a few hundredths of a goal a match. Nothing on the report says which order to change either. The best candidate, a high line against a side that gets beaten one against one, showed in the first world and not in the second. Attacking the weaker full back's side gained nothing in the world where that was tried.

**On the engine after the opponent round (2 January 2027)** more depends on who you play, but it is mostly how good they are, not how they play. 3,400 matches in two worlds, with the version that was kept:

| Order | Against anybody | How much that differs from one opponent to the next |
|---|---|---|
| Mentality | +0.22 | 0.40 |
| Marking | +0.32 | 0.18 |
| Compactness | +0.25 | 0.18 |
| Directness | +0.09 | 0.22 |
| Tempo | -0.23 | 0.16 |
| Defensive line | +0.30 | 0.09 |
| Pressing, counter-pressing, width | -0.10, +0.06, -0.09 | 0.00 |
| Attack down the left rather than the right | -0.03 | 0.00 |

Each in the first column is give or take 0.06, and the last column could be about 0.1 more.

- **How good they are matters.** Going from 10 to 90 on mentality is worth 0.27 less for every spread the opponent is above ordinary (4.9 standard errors, 2.6 and 4.5 in the two worlds), and 0.17 more for every spread we are. A higher line goes the same way, more weakly.
- **How they play hardly does.** Once their level is allowed for, no pairing of a habit with an order stood out from the 135 tried. An earlier run of 3,200 matches, with a stronger "where to attack", had pointed to a high line being worth less against sides who play long or beat their man, and to counter-pressing. Neither came back, apart from a lean towards a lower line against sides who play through balls.

**Does acting on it win points?** Not against an ordinary plan. In a third world, 900 fixtures between sides clearly apart in chances made and given away were each played three times: with the club's usual tactics, bolder or more careful to suit the gap (up to 0.25 on mentality and 0.13 on the line), and the other way round. In expected goals, over the usual tactics:

| | To suit | The opposite |
|---|---|---|
| The better side (434) | -0.06 | -0.22, and -0.24 points a match |
| The weaker side (466) | +0.03 | -0.02 |

Each is give or take 0.06 (0.08 for points). So what clubs do as a rule is already about right, and the one mistake that shows is sitting back against a weaker side. Hence the only advice he gives. `npm run lab:rivals -- act` does this again.

All of this was measured before the crowding fix of the same day (PR 119), which changes what pressing, compactness and marking are worth, so read the table of orders as a guide only. The advice itself was checked again after it, in a fourth world with 600 fixtures, and holds: for the better side, sitting back cost 0.26 expected goals (give or take 0.08) and 0.23 points a match (give or take 0.10), and playing to suit gained nothing (+0.01). In that world 57 of 64 things the scout would have said held up.

Telling our men about theirs beforehand was tried too, through what the engine already has for it: a man is wary of one who has beaten him before (`foes`, `respect`). On the engine of 1 January, 400 matches were each played with nothing said, with the scout's view of each man, with the opposite of it, wary of everybody and afraid of nobody. None moved the balance of expected goals by more than luck (give or take 0.06), not even the opposite of the truth. So film of the next opponent would be for show, and was not built.
