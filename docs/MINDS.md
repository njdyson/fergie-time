# Players' minds

Every player has a character, remembers what happens to him, and feels some way about it. The game decides all of that. With a key, a model puts it in his own words (see [TALK.md](TALK.md)); without one there are built-in lines. A model never decides how anybody feels.

## The parts

| Part | Where | What it is |
|---|---|---|
| Traits | `traitsOf` in `src/world/character.ts` | Two to four words, fixed for life. Temper and pride come from the mind he plays with. Patience, loyalty, ambition, warmth, leadership and curiosity come from `lot`, so they use up no random numbers and old saves have them already. |
| Memories | `Player.inner.mem` | Up to twelve things that really happened, each with how he took it, -1 to 1. Half of a memory has faded after its `half`, in matchdays. Kind men forgive sooner. |
| Feelings | `feelings` | About the manager, his part in the side and the club. Never stored: they are the sum of what is left of his memories. |
| Outlook | `outlook` in `src/world/voice.ts`, `onLife` in `src/talk/words.ts` | A sentence or two in his own voice. |

`MEANS` is the whole set of reaction rules: what each thing is about, how it lands on an ordinary man, and which traits change that. To add a happening, add a row there, a fact and a line in `voice.ts`, and call `remember` where it happens (`src/world/minds.ts`).

Only my own players have memories. Players at other clubs have traits, and go by minutes and results as before.

## Traits are hidden and learned

Nothing on screen names a trait until it has shown. How a man takes things is what shows it: `remember` adds to `inner.shown` for each trait that changed his reaction, and a little comes from simply being around him. His nickname on the player page (`title`) no longer gives away temper or pride, and neither does the list of what he is like on the ball.

His own words are written by a model that knows all his traits and is told never to name them, so listening to him is another way to find out.

## What feelings do

- **Mood.** Each happening moves `content` a little, and his mood settles higher or lower with how he feels (`settlesAt`). Minutes and results still matter most. Patience changes how hard he takes sitting out.
- **Contract.** He asks for a little less if he trusts the manager, and more if he does not.
- **Confidence.** Each happening also moves `morale`, which already sets how sure of himself he starts a match.
- **Aggression.** Something that hurt him in the last two matchdays adds up to 0.1 to his aggression on the team sheet, by his temper (`anger`). It is never kept.

Those last two are the only ways a mind reaches a match, and neither needed a change to the engine.

## Checking it

`npm run lab:minds -- 1` plays a season in charge of one club (about ten minutes) and prints moods, what happened and how it was taken.

# The staff's minds

The people who work for me have the same thing, about their jobs (`src/world/aides.ts`). Stand-ins do not.

- **Nature** (`natureOf`): two or three words out of pride, patience, loyalty, ambition, warmth and curiosity. His manner hints at it, and the rest comes out in how he takes things (`knownOf`), mostly over a season or so.
- **Memories** (`MEANT`): whether I go with what he suggests, whether it came off, players signed on his word and how they turn out, training left alone or changed every week, who is in charge of it, youngsters making their debuts, who joins and leaves the staff, and how the club is doing. An idea is settled by the next match: passing on one is nothing, passing on three in a row is not. An idea during a match is judged from the score at the time.
- **Feelings** (`feelsOn`): about me, his work and the club, never stored.

What his mood does:

- **How he talks.** It goes into every prompt (`lifeOf` in `src/talk/view.ts`), and he is told that it never changes what is true.
- **How well he works.** Up to `HEART` (0.06) is added to or taken off `eye` in teaching, in what a scout learns each week and in how the assistant picks a side (`effort`). Nothing of it goes into a match directly.
- **Whether he stays.** When he has had enough he says so. If he still feels that way in the summer he resigns, and costs nothing. Most things fade, so leaving him alone for a couple of months is often enough. One who liked working for me will come back, or follow me to another club, when others would not.

On screen it is under Market, Staff, "How he is getting on". Without a key he speaks in built-in lines.

`npm run lab:aides` runs seasons of made-up results under four kinds of manager in a few seconds. A manager who ignores everybody, loses often and changes every week of training loses about one of his five a season. An ordinary one gets a warning about one season in four and loses nobody.
