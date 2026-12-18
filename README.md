# lantern-duel-card-game

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/idx8888/lantern-duel-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/idx8888/lantern-duel-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Lantern Duel** — a three-lane card duel at a night market, against the Keeper. Each round you spend growing energy to play creatures and spells into three lanes; the Keeper's plan is telegraphed in an intent panel ("play 2 cards into lane 3 with 1 spell — 4 attack coming"), so every turn is a decision: block the threatened lane, or race past it. Then every lane clashes — creatures fight what's opposite them, unblocked creatures hit the hero, and the first lantern at 0 ♥ goes out.

Four factions read by colour **and** shape: Ember ▲ (Swift, Spark), Tide ● (Draw, Mend), Grove ■ (Guard, growth) and Storm ◆ (chain lightning), plus Paper ✦ neutrals. Playing a second card of a faction in one turn **Kindles** it (+1/+1); dead cards can be cycled away once per round. Three difficulties (Calm / Bold / Ruthless), a duel log, floating damage numbers, card play/hit/death animations, a confetti win flourish, and all sound synthesized live with WebAudio — no assets, no network, works offline. Mouse or keyboard (1–7 pick a card, Q/W/E choose a lane, C cycles, Enter ends the turn). Balance was checked with 300 simulated AI-vs-AI duels: starting one card up puts the first player near a fair coin flip over ~11 rounds.

Source is split one job per file: `game/src/cards.js` (pool & factions), `deck.js` (seeded shuffle, draw, fatigue), `ai.js` (the Keeper's lane-aware planner + intent text), `render.js` (DOM cards/board/fx), `audio.js` (synthesized sfx), `main.js` (turn flow, clash, input, overlays).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or hand the game in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=9nd3wb6c&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
