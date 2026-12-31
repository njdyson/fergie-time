# Fergie Time V2: Overhaul Plan

Written 2026-12-30 against commit `236e343`, before any of it was built.

> **Status, 2026-12-31:** built on branch `claude/practical-mayer-laiffk`. This is kept as the record of what was planned. For what exists now, read [README](../README.md) and [How the match engine works](../docs/ENGINE.md).

## 1. Summary

The original design brief is still the right design. The code does not deliver it yet. Players do not really weigh up options, most tactical controls are not connected, and personality barely shows on the pitch.

So V2 is not a new idea. It builds the engine the brief describes, then a match day and a UI worth putting around it.

Two problems come before any of that:

1. **Progress is lost.** The save after matchday 1 is rejected by the server and the player is never told.
2. **The league hardly scores.** 90% of simulated league matches finish 0-0.

## 2. What I measured

I ran the real code headlessly and played one full matchday in a browser.

| Measure | Now | V2 gate |
|---|---|---|
| Goals per match (90 real AI fixtures) | 0.11 | 2.4 to 3.1 |
| Matches ending 0-0 | 90% | 5 to 10% |
| Shots per match | 1.2 | 20 to 30 |
| Pass completion | 48% | 75 to 88% |
| Time the ball is loose in live play | 58% | under 25% |
| Share of on-ball time choosing a safe pass | 0% | visible, and highest for "metronome" players |
| Strong passers v weak passers (0.95 v 0.25), goal difference | -0.31 (± 0.13) | clearly positive |
| Strong v weak in the air, goal difference | 0.04 (± 0.10), no effect | clearly positive |
| Strong v weak tacklers, goal difference | +1.85 (± 0.32) | positive, but not dominant |

The gate figures are approximate top-flight norms from memory. Check them against a real data source before they go into a test. The attribute rows are 26 matches each, so trust the direction more than the exact size.

735 of 735 tests pass while all this is true. The tests check parts, and nothing checks that the result looks like football.

### Why matches stall

1. **Deciding and aiming are separate.** A player picks "pass" using their passing attribute and how near the closest teammate is. Only then does different code look for a target. If the lane is blocked the pass is aborted and the player stands still (`engine.ts:2082`). The brief asked for passes to be "evaluated per viable target".
2. **Scores are on different scales.** Sticking with the current action is worth 0.36. The largest gap one personality trait can make between two generated players is about 0.06. Habit beats character.
3. **"Neutral" tactics are not neutral.** At 0.5, hold-up still adds +0.10 and press +0.125 (`multipliers.ts`). Attaching a fully neutral set cut goals from 0.50 to 0.13 per match.
4. **Matches are 3 minutes of football.** Players move at human speed for 5,400 ticks labelled as 90 minutes. No tuning gets 25 honest shots out of 3 minutes.

### Built but not connected

| Feature | What happens today |
|---|---|
| Mentality, time wasting, corner and free kick routines | Shown in the UI. The engine never reads them |
| Attack channel, offside trap, man-marking, target man | Engine code exists, but `setExtendedControls` (`engine.ts:2975`) has no caller |
| Headers and aerial duels | `resolveAerialContest` is only called by its own test |
| Heading, distribution | No effect on a match |
| Crossing, acceleration | Affect whether an action is chosen, not how well it is done |
| Passing | No execution error. Every pass goes exactly where it is aimed |
| Momentum | Calculated every tick, never read or shown |
| Pass Speed and Shot Speed tuning sliders | Change values nothing reads |
| Injuries | Forgotten at full time |
| AI managers | Never make a substitution or change tactics. Their players never carry fatigue between matches |
| Home advantage | Applied to AI v AI matches only |

## 3. What stays

- Emergence over scripting. No scripted goals and no "clutch" events.
- One decision model for all 22 players, with personality as the difference.
- Tactics as real mechanical levers.
- Seeded, repeatable matches, with simulation separate from rendering.
- TypeScript in the browser, 2D top-down, single player, small server.
- Pixel portraits (since replaced by the painted library, see tools/faces), the day loop, the drag-and-drop tactics board.

Reused largely as is: the maths and seeded random code, formations and roles, fatigue curves, fixtures, table, ageing, training, transfers, portraits, and most of their tests.

## 4. Key decisions

**D1. Replace the match engine, not the project.** `engine.ts` is 3,937 lines and its `tick()` is about 1,900. Build the new engine beside it behind the same inputs and outputs, then delete the old one when the gates pass.

**D2. Simulate the full 90 minutes and watch the parts that matter.** Run the match in a background worker, ahead of the viewer. Offer Full, Extended, Key Moments and Instant. This is the only route to believable numbers without cheating the physics.

**D3. The engine can save and restore its exact state mid-match.** If you change tactics at 60:00, it rewinds to 60:00 and replays from there. The same feature gives replays, mid-match saves and the assistant's simulations in Phase 4.

**D4. Stay on Canvas 2D.** 22 players and a ball do not need a game framework.

**D5. Move the UI to Preact, one screen at a time.** Today there are 446 inline style sites, 92 different hex colours and a 2,171-line `main.ts`. Preact is small, works with the current build, and lets old and new screens coexist.

**D6. No engine change merges without passing the match lab** (Phase 1).

## 5. Phases

Sizes are relative: S, M, L.

### Phase 0: Make it safe and honest (S)

- Fix saves. Raise the limit in Express and nginx, compress the payload, and show a clear warning when a save fails. A new season is 872KB raw and 98KB when rounded and compressed. It grows about 11KB per fixture, towards 5MB over a season.
- Use one shared starting XI. Squad, Tactics and Match each work it out separately and disagree. A new game can open with goalkeepers at left-back and centre-back.
- Connect the tactical controls the engine already supports. Hide the rest until they work.
- Make neutral tactics neutral.
- Carry AI fatigue and injuries between matches.
- Show club names instead of HOME and AWAY.
- Refuse to start in production without `SESSION_SECRET`. The deploy script does not set it, and the fallback key is in the source.

**Done when:** a full 38-match season survives a reload after every matchday.

### Phase 1: The match lab (S)

A command, `npm run lab`, that plays a few hundred matches in parallel and prints a report:

- Realism: goals, shots, passes, possession, cards, score spread.
- Sensitivity: does each attribute, trait and tactical control move the thing it should?
- Balance: a round robin of tactics to expose any that dominate.
- Speed: time per match.

A small version runs in CI. This comes before the engine because it is how we know the engine is improving.

### Phase 2: Engine V2 (L)

Start with a spike on the riskiest assumption, which is speed. A full 90 minutes at today's cost takes roughly 42 seconds to simulate. The target is 4 seconds or less. About a quarter of the current cost is a debug log that re-scores every action, so some of the saving is free. The rest should come from deciding less often and allocating less memory. **If the spike misses, fall back to a 30-minute simulated match.** The rest of the plan still holds.

Then, in order:

1. **Options, not action types.** Score "pass to Silva" against "pass to Moore" against "shoot" against "carry it left". A player never chooses something they cannot do.
2. **One currency.** Every option is worth its chance of success times what it gains, less the cost of losing the ball there. Personality bends those terms: risk appetite discounts the cost of failure, directness raises the value of progress, composure limits how far pressure distorts the sums.
3. **Commitment.** Players decide a few times a second and see actions through unless something changes. This replaces the 0.36 stickiness bonus.
4. **Bodies.** Acceleration, turning and momentum. Velocity currently changes instantly.
5. **Skill in execution.** Error on passes and shots from ability, pressure and body shape. Real first touches instead of a 2-metre magnet.
6. **The air.** Crosses, headers, flick-ons, keepers claiming the ball.
7. **Set pieces** that use the routines already in the UI.

**Done when:** the realism gates pass and every attribute moves its own measure in the right direction.

### Phase 3: Character and tactics you can see (M)

- Widen generated personalities. They currently sit between 0.3 and 0.7, so everyone is average.
- Bring back two traits from the brief: decision speed and positional discipline.
- Give every tactical control a lab test. If it has no measurable effect, it is removed.
- AI managers with their own styles, who change shape, make subs and chase games.
- **Fergie time, for real.** Added time comes from actual stoppages, goals and time wasting, judged by a referee with a personality. Wasting time then has a cost. The game's name becomes its signature mechanic, and none of it is scripted.

**Done when:** a "metronome" and a "maverick" can be told apart from match data alone, and no built-in tactic wins more than 60% of a round robin.

### Phase 4: Match day (M)

- Broadcast-style layout with a much larger pitch. Today commentary takes about 40% of the screen height.
- Club kits, a mown pitch, floodlights, ball height you can read, a net that moves.
- Highlight modes that slow down when danger builds.
- Live shot map, threat graph, average positions and passing links.
- Commentary that describes passages of play, not every pass.
- Goal replays.
- **The assistant actually simulates.** Before kick-off or at half-time, run 50 matches of your plan against their likely one and report what tends to happen. A lookup-table game cannot do this. Yours can.

### Phase 5: UI overhaul (L, can start after Phase 0)

**Look.** The login illustration, a neon-lit night stadium, is the best visual in the game and nothing else uses it. Build the palette, type and surfaces from it.

**Structure.** Nine tabs become five:

| Area | Contains |
|---|---|
| Home | Next match, inbox, the day loop |
| Team | Squad, tactics and training in one workspace, with one XI |
| Match | Match day and past match reports |
| League | Table, fixtures, stats |
| Market | Transfers and scouting |

**Order.** Design tokens and app shell, then Match, Team, Home, Market, League.

**Screens that change most:**

- **Player profile:** portrait and a plain-language read on how they play, drawn from what they have actually done in matches, ahead of the attribute bars.
- **Tactics:** both shapes on one board, with each control showing its measured effect from the lab.
- **Home:** the next opponent and the decision in front of you, not five "Rest Day" dropdowns.
- **Clubs:** generated crests and kits, in the same spirit as the portraits.

### Phase 6: A career worth playing (M)

- Scouting in words. You learn a personality by watching, not from a number.
- Injuries with recovery, contracts and wages, squad morale.
- Youth intake with visible character.
- Board expectations and the sack.
- A cup, then a second division.
- Club history: past seasons, records, legends.

## 6. Order

`0 → 1 → 2 → 3 → 4 → 6`, with Phase 5 running alongside from the end of Phase 0. Phase 4 needs the design tokens from Phase 5.

If you only do part of it, do 0, 1 and 2. A beautiful UI around 0-0 draws will not save the game.

## 7. Not doing

- 3D, Godot or a game framework.
- Multiplayer or commercial features.
- Machine-learned players. The point is that you can read why they did it.
- Press conferences, for the same reason you ruled them out before.

## 8. Risks

| Risk | Response |
|---|---|
| A full-length match is too slow | Spike first, 30-minute fallback |
| Tuning never ends | The lab gives numbers to stop at |
| V2 plays well but loses individuality | Personality has its own gate in Phase 3 |
| Moving the UI breaks working screens | One screen at a time, old and new side by side |

## 9. Decisions needed from you

1. **Match length.** Full 90 minutes with highlights (recommended), or keep every match short enough to watch every touch?
2. **Existing saves.** Can V2 start with fresh saves? I recommend yes. It avoids carrying old player data into a new engine.
3. **Look.** Is the neon night stadium the direction you want for the whole game?

## Appendix: how this was measured

- League figures: 90 fixtures through the game's own `simOneAIFixture`, over three seeds.
- Attribute figures: 26 matches each, identical teams apart from the attributes named, sides swapped every match.
- Tactics figures: 32 matches per variant.
- Loose ball and on-ball figures: 32 matches using the default built-in tactic for both sides.
- Speed: a 4-core cloud container with other work running, so treat it as a rough guide.
- Tuning sliders saved in your own browser are not in the repo. If you have changed them, your matches may look different.
- The live server was not checked, only the code and deploy files.
