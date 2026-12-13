# Duskline — Fishing the Ember Bay

![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)
![rank](https://make.fun/badge/best-fishing-game-20261213-1200/yiyirosilah0/best-fishing-game-20261213-1200/rank.svg)
![reward](https://make.fun/badge/best-fishing-game-20261213-1200/yiyirosilah0/best-fishing-game-20261213-1200/reward.svg)

Entry for the make.fun bounty [Make the best fishing game](https://make.fun/bounty/best-fishing-game-20261213-1200).

One day on the pier at Ember Bay. The light runs dawn to dusk to lantern-lit
night while you cast, hook and reel in ten species of fish — from humble
glass minnows to the legendary Ember Koi that only rises after dark. Sell
your catch, upgrade rod, line and bait at the pier shop, fill the day log,
and beat the 720-coin day target before the lanterns go out.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit
http://localhost:8080). Everything is offline; no network requests.

- **Aim & cast** — move the mouse to aim, hold **Space** (or mouse button)
  to charge the cast, release to throw. Farther casts reach deeper water.
- **Hook** — watch the bobber. When a fish bites, the bobber plunges and a
  **!** flashes: press **Space** inside the window to set the hook.
- **Reel** — hold **Space** to reel the fish in, release to ease off. Keep
  the tension needle out of the red or the line snaps; let it go fully slack
  for too long and the fish shakes free. Fish surge — ride the surges.
- **Shop (B)** — spend coins on better rods, stronger line, richer bait and
  a brighter lantern for the night bite.
- **Day log (L)** — every species you have landed, counts and best weights.
- **Help (H)**, **mute (M)**, **restart day (R)**.

Different fish bite at different hours and depths, so where and when you
cast matters as much as how you reel. Rare fish are worth a fortune — if
your line can hold them.

## Layout

- `game/` — the playable game (static files, procedural canvas art,
  synthesized WebAudio, no assets, no network)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit runtime, copied unchanged
- `screenshots/` — real renders of the game

MIT licensed.
