# emberfall-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/levikasep12/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/levikasep12/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Tactics** — a complete turn-based tactics campaign in the browser.
Command four heroes (knight, archer, pyromancer, cleric) across three
isometric chapters against the Cinder King's ash-spawn: imps, cinder
spitters, slag brutes, smoke wraiths, and Vex himself.

- 2 actions per hero per turn: move, strike, mend, or wait — with undo
- Terrain that matters: forest cover, high-ground damage, slow ashwater,
  bridges and impassable cinder peaks
- Damage forecasts with crit odds and counterblow warnings before you commit
- Abilities: Aegis Oath, Deadeye, Emberburst splash + burning, Dawnmend heal
- Enemy AI that hunts wounded heroes, uses cover, and a boss who summons imps
- Three difficulties, veterans level up between chapters, synthesized sound,
  keyboard + mouse, zero assets and zero network requests

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Or hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=4qtem8kg&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
