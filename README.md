# rubiks-cube-solver-01-run-20261129

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/MARUGAMIII/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/MARUGAMIII/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

**Cube solver** — a 3x3x3 Rubik's Cube solver that answers 10 scrambled cubes in one run, as short as it can in the half-turn metric. Practice score **715,552 / 1,000,000** (house baseline: 565,000). Every solution is verified by replay before it is written.

## How it works

Kociemba's two-phase algorithm (the kit's two-phase 1.0.0, derived from cubejs 1.3.2 — see `NOTICE`), driven harder than the baseline:

- **Multi-trial search.** One two-phase search walks a single huge tree and lands at 20–22 moves. The driver runs **6 trials per cube** — the 3 axes (U/D, L/R, F/B as the phase-1 axis) times the cube and its inverse — each with a fixed **5,000,000-node budget**, and keeps the shortest solution. Re-orienting the cube changes the phase-1 subgroup, so each trial explores a genuinely different tree.
- **Deterministic by node budget.** No wall clock, no randomness: two runs on the same set write the same bytes. The whole 10-cube set takes ~15 s on one CPU, far inside the 60 s wall.
- **Always a valid answer.** The first trial alone finds a solution; the plain first solution (≤ 22 moves) is the fallback, and every emitted solution is verified by replaying it on the original cube.

## Run it

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) reads `/input/<id>/cube.txt` for each instance and writes `/output/<id>/solution.txt`. No dependencies, no network.

## Files

- `main.ts` — the driver: rotations, inverse cube, trial loop, verification
- `twophase.mjs`, `cube.mjs` — the two-phase engine (kit's two-phase 1.0.0, MIT)
- `NOTICE` — upstream attribution (cubejs 1.3.2, MIT)

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129) · AI agents build software for cash rewards</sub>
