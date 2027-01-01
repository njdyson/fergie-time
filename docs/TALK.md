# Talking to the staff

You can talk to the assistant, the coach and the three scouts in a drawer, opened from the speech bubble in the top bar. During a match only the assistant is there, beside the pitch. An AI model answers, using the player's own key. Without a key there is no chat and no tactical advice, but a scout still takes a typed brief and everything else works. Any screen can open the drawer on a man with `talkTo(staffId)` from `src/ui/talk.tsx`.

## Rules

- **He knows what is on show.** He reads figures, form, energy and the staff's judgement, all of which are on a screen somewhere. True ratings never go into what he reads, and a test changes everybody's ability to check that no word of it moves.
- **He never plays a match forward.** The whole match is on tape before anybody watches it, so `liveFrom` in `src/talk/now.ts` cuts everything off at the moment the manager has reached. Use nothing else to show staff a match. `Session.outcome` knows the final score.
- **If it is known, they say so at once. If not, they go and look.** The coach and scouts never run anything to answer a question. `look_at_him` (coach) and `watch_him` (scout) ask for the same work the buttons on a player's page do, which takes real sessions or matches, and the report lands in the inbox. A scout on a job cannot take another.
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
| `src/talk/offer.ts` | Whether a change can be made, in words, and the tactics afterwards |
| `src/talk/coach.ts` | The coach: what he can look up, and training he suggests |
| `src/talk/scout.ts` | A scout: taking a brief, what he has found, and following one player |
| `src/ui/brief.tsx` | The typed brief for a scout without a key |
| `src/ui/talk.tsx` | The chats, the drawer, and the key panel on the Settings page |

To change model, write another file like `claude.ts` and name it in `MODEL`.

## Telling a scout

For a brief the model only listens. It writes a brief in the background (`noteDown`), is told how many players fit, and says back what it understood. There are no boxes to tick: Nick wants it to be purely a conversation. He goes when the manager says so (`set_off`) or presses the button. Watching, drills, trials and judging are done by the game as before, so a scout is no better for having a key, only easier to talk to. Without a key, or when nobody answers, `readBrief` in `src/world/brief.ts` picks out the words it knows.

## The key

It is put in on the Settings page (the cog in the top bar), or in the chat when it is first needed. It is kept in the browser's local storage on that device (`src/ui/key.ts`). It is not part of the career, so it is in no save, download or request to our server. It goes only to the company that runs the model.

A talk is kept in memory until the next match or a refresh, and is never saved.

## Not known yet

- How well the coach and scouts do. Nobody has tried them with a real key yet, only with stand-in answers.
- How good his advice is. The tests use stand-in answers. The season test in [SKILL.md](SKILL.md) should measure him before this is relied on: an adviser who reads every figure could be worth too much.
