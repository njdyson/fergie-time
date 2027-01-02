# The academy

There is no youth team to run. On the Academy tab of the Team page I name a position, and the youth coach shows me the lads we have there. The code is `src/world/academy.ts` and `src/ui/youth.tsx`.

## Who is there

- The first time I ask for a position, three lads of 16 to 18 are made for it and kept in the save (`academy` on the world). They are on no club's books, so they are not in `players` and no list in the game shows them.
- Asking again in the same season brings back the same ones, less any I have signed. They will have trained in the meantime: about 1.6 rating points in 20 matchdays and 2.8 in a season.
- Each new season brings one or two more in every position. Anybody who would turn 19 leaves. All of this is worked out when I next ask, so a season takes no longer to play.
- The dice belong to the seed, the club, the season and the position. Asking in another order, or opening the save again, brings the same lads, and nothing else in the career changes.
- At another club it starts again with that club's lads.

My own club used to have three lads put straight into the squad every summer. That is gone: they now wait here until I ask. The one exception is a summer that leaves me with fewer than 18 players, when the youth coach brings up enough lads to get back to 18. The other clubs still bring up two each.

## The trial

Every lad does the drills that matter for the position (`JOB` in `coaching.ts`), and so does the man I play there now. They all face the same goes, so the figures can be set side by side. Each time I ask after another match there is another trial of 25 goes, up to five. A figure that still rests on too few goes says so, by the same rule as the coach's own reports. Nobody learns from a trial.

## How good they are

`npm run lab:academy` asks for every position at 16 clubs, 576 lads in all. Beside the side they would join:

| A lad who could end up | Share |
|---|---|
| as good as the side or better | 27% |
| 5 or more points better | 12% |
| 10 or more points better | 5% |

A great talent is rarer here than in the other clubs' intake (`MINE`), because I can look through 36 lads in a season and they get two.

The youth coach adds a hunch about how far each could go. It is as good as his eye, and he is the one who teaches them while they are here ([STAFF.md](STAFF.md)). What he says, and where those lads could really end up beside the side:

| He says | How often | On average | From, to |
|---|---|---|---|
| I think he could be something special | 8% | +10 | +2, +20 |
| I can see him in our side in a few years | 13% | +3 | -4, +14 |
| He has a chance of making it here | 27% | -2 | -10, +7 |
| I doubt he will be good enough for us | 54% | -8 | -21, +3 |

## Signing

He signs for three seasons on a small wage and there is no fee. A squad holds 30, as it does for players I buy. I checked that lads are not free money: with 110 of them signed and put up for sale at ten clubs, no other club made an offer for one in six matchdays.
