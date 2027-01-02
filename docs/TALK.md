# Talking to the staff

You can talk to the assistant, your coaches and your scouts in a drawer, opened from the speech bubble in the top bar. During a match only the assistant is there, beside the pitch. An AI model answers, using the player's own key. Without a key there is no chat and no tactical advice, but a scout still takes a typed brief and everything else works. Any screen can open the drawer on a man with `talkTo(staffId)` from `src/ui/talk.tsx`.

## Rules

- **He knows what is on show.** He reads figures, form, energy and the staff's judgement, all of which are on a screen somewhere. True ratings never go into what he reads, and a test changes everybody's ability to check that no word of it moves.
- **He never plays a match forward.** The whole match is on tape before anybody watches it, so `liveFrom` in `src/talk/now.ts` cuts everything off at the moment the manager has reached. Use nothing else to show staff a match. `Session.outcome` knows the final score.
- **If it is known, they say so at once. If not, they go and look.** The coach and scouts never run anything to answer a question. `look_at_him` (coach) and `watch_him` (scout) ask for the same work the buttons on a player's page do, which takes real sessions or matches, and a message says when the report is in. A scout on a job cannot take another.
- **They suggest, the manager decides.** `suggest_change` (assistant) and `suggest_training` (coach) draw a card with a button. The change is checked when he suggests it and again when the button is pressed, because the match has moved on.
- **No limit on questions.** During a match the clock is the price: it runs at half speed in the passages shown and six times real speed between them (`STROLL` and `SLOW` in `src/match/session.ts`), and cannot be paused while the chat is open.
- **Sliders changed before a match are for that match only** (`World.forToday`). Men and their jobs stay changed.

## Where things are

| File | What it does |
|---|---|
| `src/talk/model.ts` | What any model has to do, and which one is used |
| `src/talk/claude.ts` | Claude Haiku 5.5, called straight from the browser. Loaded only once somebody asks something |
| `src/talk/converse.ts` | One question: look things up, then answer. Seven looks at most |
| `src/talk/assistant.ts` | Who he is, what he can look up, and reading what he suggests |
| `src/talk/words.ts` | What the staff write: the facts for each piece, and what will do |
| `src/ui/words.tsx` | Showing it, and keeping it |
| `src/talk/offer.ts` | Whether a change can be made, in words, and the tactics afterwards |
| `src/talk/coach.ts` | The coach: what he can look up, and training he suggests |
| `src/talk/scout.ts` | A scout: taking a brief, what he has found, and following one player |
| `src/ui/brief.tsx` | The typed brief for a scout without a key |
| `src/ui/talk.tsx` | The chats, the drawer, and the key panel on the Settings page |

To change model, write another file like `claude.ts` and name it in `MODEL`.

## What they write

Everything the staff write is put into their own words the same way, in `src/talk/words.ts`, and shown by `<Words>` in `src/ui/words.tsx`:

- the coach on a player, on the week's training and on who takes the penalties
- the assistant's comments after a match, and his word on players who have met before
- a scout on a player he has followed, on a young player he has noticed, on each player he finds for a brief, and on the side we play next
- messages from any of them in the inbox, except those that only say a report is waiting

The game still settles what there is to say. Anybody without a key sees the built-in lines.

For players, matches and scouting, the model never sees those lines. Given finished sentences it only reworded them, in the same order, and every player sounded alike. A `Piece` has these instead (`src/talk/view.ts`):

- `facts`: short notes, including how he compares with whoever he competes with, his form, age and minutes
- `lead`: the one point to build on, chosen by the game from what matters most for this man now
- `shape`: how to build it, such as a doubt first and then a verdict

Each man also has a belief about football (`CREEDS`) and a way of talking (`TONGUE`, `HEARD`), and he cannot open a piece with the same three words as a recent one. The week's training, penalties and old scores still work from the built-in lines. The built-in lines also show if nobody answers, if he puts a figure in (those stay in the folds beside his words), or if he leaves out somebody a message names. To keep him from repeating himself, he is shown the last four things of that sort he wrote.

A player's own words on his page work the same way (`onLife`, `whoSpeaks`), from what he remembers: see [MINDS.md](MINDS.md).

What he wrote is kept on the device (the last 150 pieces, `fergie-words` in local storage), so it reads the same next time and is paid for once. It is in no save. To add another, write a function that returns a `Piece` and give it to `<Words>`.

## Telling a scout

For a brief the model only listens. It writes a brief in the background (`noteDown`), is told how many players fit, and says back what it understood. There are no boxes to tick: Nick wants it to be purely a conversation.

A few words are enough. He fills the gaps himself, goes at once (`set_off`) and says what he is looking for, because the manager can change it by saying so, also while he is out (`changeBrief`: what he has seen still counts). He may ask one short question, and only if nothing said gives him a position. "Either" is an answer: a brief can have up to three positions (`Wish.also`). The result of every look up reminds him of this, since the first version asked the same question three times. If he is following one player or on the next opponent he says what he would leave, and goes once he is told he may. Watching, drills, trials and judging are done by the game as before, so a scout is no better for having a key, only easier to talk to. Without a key, or when nobody answers, `readBrief` in `src/world/brief.ts` picks out the words it knows.

## The key

It is put in on the Settings page (the cog in the top bar), or in the chat when it is first needed. It is kept in the browser's local storage on that device (`src/ui/key.ts`). It is not part of the career, so it is in no save, download or request to our server. It goes only to the company that runs the model.

A talk is kept in memory until the next match or a refresh, and is never saved.

## Not known yet

- How well the coach and scouts do. Nobody has tried them with a real key yet, only with stand-in answers. The same goes for what they write.
- How good his advice is. The tests use stand-in answers. The season test in [SKILL.md](SKILL.md) should measure him before this is relied on: an adviser who reads every figure could be worth too much.
