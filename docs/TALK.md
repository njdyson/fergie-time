# Talking to the staff

You can talk to the assistant: in a drawer, opened from the Staff menu in the top bar or before a match, and beside the pitch while one is on. An AI model answers, using the player's own key. Without a key there is no chat and no tactical advice, but everything else works. You also tell a scout who you need, in Market, Scouts. The coach is not in it yet.

## Rules

- **He knows what is on show.** He reads figures, form, energy and the staff's judgement, all of which are on a screen somewhere. True ratings never go into what he reads, and a test changes everybody's ability to check that no word of it moves.
- **He never plays a match forward.** The whole match is on tape before anybody watches it, so `liveFrom` in `src/talk/now.ts` cuts everything off at the moment the manager has reached. Use nothing else to show staff a match. `Session.outcome` knows the final score.
- **He suggests, the manager decides.** `suggest_change` draws a card with a button. The change is checked when he suggests it and again when the button is pressed, because the match has moved on.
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
| `src/talk/scout.ts` | Taking a brief: who the scout is, and turning what he writes down into a `Reading` |
| `src/ui/tell.tsx` | The talk with a scout |
| `src/ui/talk.tsx` | The chat, the drawer, and the key panel on the Settings page |

To change model, write another file like `claude.ts` and name it in `MODEL`.

## Telling a scout

The model only listens. It writes a brief in the background (`noteDown`), is told how many players fit, and says back what it understood. There are no boxes to tick: Nick wants it to be purely a conversation. He goes when the manager says so (`set_off`) or presses the button. Watching, drills, trials and judging are done by the game as before, so a scout is no better for having a key, only easier to talk to. Without a key, or when nobody answers, `readBrief` in `src/world/brief.ts` picks out the words it knows.

## The key

It is put in on the Settings page (the cog in the top bar), or in the chat when it is first needed. It is kept in the browser's local storage on that device (`src/ui/key.ts`). It is not part of the career, so it is in no save, download or request to our server. It goes only to the company that runs the model.

A talk is kept in memory until the next match or a refresh, and is never saved.

## Not known yet

- How well scouts take a brief. Nobody has tried it with a real key yet, only with stand-in answers.
- How good his advice is. The tests use stand-in answers. The season test in [SKILL.md](SKILL.md) should measure him before this is relied on: an adviser who reads every figure could be worth too much.
