# How film is kept

Everything you watch is on a tape: where all 22 men and the ball were, ten times a second. After a match some of it is kept so that you can watch it again.

| What | Kept until | Size, zipped |
|---|---|---|
| Every goal, for and against | for good | about 3 KB each |
| The best chances, for and against | the season ends | about 3 KB each |
| Your latest match in full | your next match | under 1 MB |

Only your own matches are kept. A season comes to roughly a quarter of a megabyte of goals.

## Why positions and not the seed

A match can be played again from its team sheets, its seed and your orders, but only until the engine next changes. Film holds what happened, so it still shows the same goal after any engine update. It does depend on the layout of the tape: see `VERSION` in `src/match/film.ts`.

## Where it lives

Film sits beside the career, not inside it (`src/ui/cupboard.ts`). The career is written after every change you make, and carrying film each time would slow that down. It has its own browser database, so a fault there cannot harm a career.

- **Signed in:** film follows the career to the server, and other devices fetch a reel when you press it.
- **Download a copy:** the file takes the film on this device with it. Film that is only on the server is not included.
- **Deleting a career** deletes its film.

## The pieces

- `src/match/film.ts` cuts passages out of a tape, packs them and opens them again. It needs no screen, so it works in a worker.
- `src/match/hisday.ts` reads one man's match off the film: where he was, how he ran and what he passed. Every pass is kept beside the positions of the latest match, because the film alone does not say who meant what. The team maps after a match (`src/ui/matchteam.tsx`) add those readings together for a side.
- `src/ui/film.tsx` is the viewer. It plays any list of passages, from one match or several. `WatchIcon` goes beside my results wherever they are listed (`Result` in `src/ui/league.tsx`), when something was kept.
- `src/match/choices.ts` lists what one man weighed up each time he had the ball, for when you press him in the viewer. The odds he gives each option are drawn on the pitch, by Nick's choice: they are an exception to the rule in `docs/ANALYSIS.md` about what is never shown.
- `server/routes/film.ts` keeps the server's copy.
- A reel marked `scouted` is about one player and is never tidied away by the rules above. It shows on his profile only while he is at another club.

## In 3D

The viewer can show any passage in a 3D stadium (`src/match/three`), including film kept before this existed, because it needs nothing that is not already on the tape. It uses three.js, which is a separate file fetched only when a 3D view is opened.

**What is real:** where every player and the ball are, and when the ball is struck. Until a goal is scored nobody is drawn more than about a metre and a half from where the tape has him, apart from a man taking a free kick, corner or penalty, who runs up to the ball.

**What is made up:** how bodies move, the last half metre to the ball, where the ball goes once it is dead (the tape moves it straight to the restart), and celebrations. None of it is stored or used for anything else, so it can change freely without touching old film.

- `motion.ts` reads the tape for who kicked, headed, trapped, tackled or saved, and works out everybody's path, facing and stride. It needs no screen. The tape can put two men in the same place, so they are moved apart to 60 cm, half each, without a jerk (`spread`). Opponents that close together near the ball lean on each other and hold each other off, and a man who is run into, or has the ball taken off him, is knocked off his stride (`tussle`): it changes how they hold themselves, never where they are. There is no referee on the tape, so one is made up (`officiate`): behind the play and out of the way, whistling for fouls and goals and pointing for free kicks, corners and goal kicks. He is asked for as man `REF`. A man about to take a dead ball is stood a couple of steps behind it, facing where it will go, and comes in to strike it (`wait`); film that has him there already is left alone. A man running with the ball knocks it on and catches it up: where the tape shows that, his stride is hurried or held back so there is a boot at the ball each time (`touches`), and on older film, where the ball keeps a fixed way ahead of him, the push is made up (`dribble`), a tackle made at a run is a slide if he stops there, and a man brought down goes headlong if he was running and on to his side if not (`fast`). A keeper's save is a catch, a push or a punch (`how`), going by whether he has the ball in his hands straight afterwards and whether anybody is near him. Whoever is marking a man who heads it goes up too, a little late (`contest`). After a shot at goal that is saved or goes wide, and after a foul, the men nearest to it take it to heart for a couple of seconds (`feel`, `Pang`). A whole match is worked out a minute at a time; the last few minutes are kept, because a picture can ask about both sides of where two of them meet.
- `recorded.ts` has real people walking, running, standing, kicking and jumping, blended by how fast a man is going. `tools/moves` made the recordings fit, and its README has the licence and the credit that goes with them.
- `body.ts` turns all that into joints, adds what was not recorded (dives, tackles, throws, celebrations), and takes the boot, head or glove to the ball. A foot on the ground goes back exactly as fast as the man goes forward, which is what stops boots sliding. A knee is a hinge, so thigh, shin and boot all turn with the kneecap (`knees`), and `ankled` keeps every boot within what an ankle can do. When he turns or brakes, a boot that is down stays where it was in the middle of that step (`swivel` and the lines above it). Anybody standing about has his feet apart. Elbows, forearms and hands are kept outside an oval the size of his shirt (`clear`). It can also say which way a palm faces, how far a hand is closed, what his face is doing (`mien`) and where his eyes are (`eyes`: on the ball, ahead of his head). Kicks differ by how hard the ball leaves and how high it is: the inside of the boot for a pass, laces and a hop for a hard shot, and a swing from the side for a volley, which he meets at the end of a long leg (`spot` stands him further off). A keeper kicking from his hands lets it drop first (`punts`). Ten bones are added to the eighteen in the file when it is read (`twist` in `figure.ts`): an arm turns a little at a time along its length, and fingers bend in two places.
- `figure.ts` loads the one body everybody shares (`player.bin`) and bends it to those joints. As it loads, his fingers are brought closer together and folds pinched in the cloth are ironed out (`iron`), the shading on his neck is smoothed (`even`), and each eye is carried on round behind the lids (`round`), because the file has only the front of it. The file is made ahead of time by `tools/body`, whose README says where the body came from and how the kit was cut.
- `men.ts` makes that body into 22 different men: kit, name and number, and a head of his own. The face is modelled, not taken from the portrait: each man's is pushed a little in 28 ways (`SHAPES` in `figure.ts`: jaw, nose, cheekbones and so on), decided by his id, so he always looks the same, as are his build, his hairline and how he brushes his hair where his portrait cannot say (`build`). Only his colouring comes from the portrait: skin, hair, eyebrows, how much beard he has, how curly and how big his hair is, and how long his face is (`study`). That works because the portraits are all square on and lined up alike. Eyes, lips, eyebrows and beard are painted by where they are on the head everybody started from (`visage`), so they stay in place whatever shape a face becomes. Players far from the camera are drawn from a simpler copy.
- `cloth.ts` gives shirts their weave and their creases, which pull one way or the other as a man turns. `hair.ts` stands strands up on the heads of whoever is close. How curly it is comes from the portrait too: straight hair runs one way a patch at a time, and curls run every way at once (`curls`). A face blinks, smiles, shouts and frowns with its own lids, lips, teeth and brows (`MOVES` in `figure.ts`).
- `turf.ts` has the colour of the pitch, and real blades of grass round a low camera.
- `ground.ts` is the stadium. `plan` turns the home club's number of seats into stands: four separate ones with floodlights on poles up to 24,000, a closed bowl up to 34,000, and two tiers above that. The crowd is kept dark on purpose, so that the eye stays on the pitch. Each supporter is one flat picture out of eight (`fan`), with the shading painted in, so looking round costs the graphics chip nothing.
- `shade.ts` draws the soft shadows from three of the four floodlights and the dark patch under each man. The fourth light uses an ordinary shadow map, so that men shade each other.
- `lens.ts` makes bright lights glow and blurs what is far behind the man in focus. All of that is done at the size the stadium was drawn; only one light pass, which enlarges and sharpens, is done at the size of the page. Keep it so: on a wide screen the page has three times as many dots.
- `stage.ts` has the cameras. The Highlights camera cuts a goal together: from behind whoever takes a corner, free kick or penalty, the match from the stand, then the scorer, the beaten keeper and the team. The viewer then shows two slow replays, from beside the net and from behind the scorer (or inside the net, when he was close in).
- `pace.ts` decides how much detail a device gets, by timing it. There are eight steps (`STEPS`). The first ones only draw fewer dots, which `lens.ts` enlarges and sharpens; then blades of grass and the blur go, and last of all strands of hair and the shadow map. When it is keeping up it tries the next step, and comes back down if that was too much, waiting longer each time. It does not go by how busy the graphics chip says it is, because one with little to do slows itself down to save power and looks busy. The same saving of power can leave a chip stuck at thirty pictures a second however little it is given, so after a while of that it is given next to nothing for a moment, gets back to sixty, and is built up again from there. It remembers where it got to on that device. Alt + D (or Shift + D) in the viewer shows how it is doing. A paused picture is drawn once with everything in it, and then not again until something moves.
- In the shaders, never give `pow()` something that could be below nothing, not even a value that runs from 0 to 1: at the edge of a triangle it can come out slightly under. Real graphics chips leave a black dot there, and the software drawing used for checks does not show it. Use `max(v, 0.)`, or `sq(v)` for a square.

There are four celebrations: arms round each other, a slide on the knees, a line in front of the stand, and a leap. `plan` in `motion.ts` picks one from where the scorer was, so a goal is always celebrated the same way, and sends the nearest team-mates to their places. An own goal always gets the first.

The tape does not say who was fouled, which man of two won a header, or how a goalkeeper dived, so those are guesses from who was nearest and where the ball went.
