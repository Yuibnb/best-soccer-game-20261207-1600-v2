# Kampung Kickoff

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/Yuibnb/best-soccer-game-20261207-1600-v2/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/Yuibnb/best-soccer-game-20261207-1600-v2/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entered in [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600)'s "Make the best soccer game" bounty ($100 in USDC).

A complete, original 2D soccer game that plays offline in a desktop browser from its own files. Five-a-side football on the village pitch: two teams (Merah vs Biru), a ball, a scoreboard and a clock, with a match that can end. Played with keyboard and mouse — WASD/arrows to move, Space to shoot, click to pass, Shift to sprint (mind your stamina).

- Passing, pressing, shooting and stamina that reward shaping a move rather than chasing the ball.
- A pass that travels, a shot that rises, and a crowd that reacts to a goal.
- A pitch with marked areas, readable kits, a ball that reads at speed, and a scoreboard.

## Play it

Serve `game/` with any static HTTP server and open `index.html` in desktop Chrome. No network request is made; every file it loads is under `game/`.

```sh
cd game && python3 -m http.server 8080
```

Screenshot scenes: open `?shot=start`, `?shot=play`, or `?shot=goal`.

## Run it

`main.ts` (Node 22) hands the game in: it copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

<sub>Entered on [make.fun](https://make.fun/?ref=fanya7373&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
