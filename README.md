# BotArena: Replayable Duel Arena

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/akhmadabid123-source/makefun-botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/akhmadabid123-source/makefun-botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Sealed-bid delivery duels: live arena, step replay with log hash, round-robin leaderboard, version comparison, developer page with JSON export/import.
Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b
Deterministic, offline, no dependencies. MIT licensed.

## Open the app
Serve `game/` with any static server (e.g. `python3 -m http.server -d game`)
and open `index.html` in desktop Chrome. No network requests, no build step.
Screens: Arena (live duel, play/pause/step), Replay (seed + log hash, why each
order was won), Leaderboard (round-robin), Version comparison (Taktik vs
Taktik v2, same opponents/seeds), Developer (interface + JSON export/import).

## Bot interface / add a bot
A bot is `bid(visibleState) -> integer bid | null` in `game/js/engine.js`
(`BOTS`); visibleState has order, size, ceiling, capacity, ordersLeft, seat,
scores and seed. Add an entry to `BOTS` and it appears in every screen.
Deterministic only: use `seededRng`, never `Math.random()` or the clock.
