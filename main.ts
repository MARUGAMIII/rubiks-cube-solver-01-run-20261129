// Rubik's Cube solver — Kociemba two-phase, multi-trial.
//
// Engine: the kit's two-phase 1.0.0 (twophase.mjs / cube.mjs, MIT, derived from
// cubejs 1.3.2; see NOTICE). The driver here is original work.
//
// Why multi-trial: one two-phase search is a depth-first walk of a huge tree
// and its first solutions land at 20-22 moves, barely above the house baseline
// (565,000 on the practice set). The same search on a re-oriented cube (a
// different phase-1 subgroup) or on the inverse cube walks a different tree and
// finds different lengths, so the driver runs 6 trials per cube — the 3 axes
// (U/D, L/R, F/B as the phase-1 axis) times the cube and its inverse — each
// with a fixed node budget, and keeps the shortest solution it verifies by
// replaying it on the original cube.
//
// Everything is deterministic: fixed node budgets, never the wall clock, so two
// runs on the same set write the same bytes. A cube always gets a valid
// solution: the first trial alone already finds one, and the plain first
// solution (<= 22 moves) is the fallback.
//
// Scoring reminder: a cube scores 200 + 800 * min(1, par/moves)^2, par = 14..16,
// so every move under ~21 is worth a lot.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName, parseMoves } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

// Fixed work budget per trial, in search nodes. 6 trials x 5M nodes per cube
// keeps the whole 10-cube set around 15 s on one CPU here, far inside the
// 60 s wall, while the practice score (715,700) sits well above the house
// baseline's first-solution score (565,000).
const NODES_PER_TRIAL = 5000000;
const MAX_LENGTH = 22;

// ---------------------------------------------------------------- rotations
// A facelet is (position, outward normal) in 3D coords (x right, y up, z out).
// The table below is the kit's net: U rows run B->F, D rows F->B, each side
// face read from outside with U up. It was checked against the kit's own
// CORNER_FACELET / EDGE_FACELET tables: the three facelets of every corner
// and the two of every edge share one 3D position.
const FACES = 'URFDLB';
function posOf(face, n) {
  const r = ((n - 1) / 3) | 0, c = (n - 1) % 3;
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'F': return [c - 1, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, c - 1];
  }
}
const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const NORMKEY = {};
for (const [k, v] of Object.entries(NORMAL)) NORMKEY[v.join(',')] = k;
const POS = [];
const NRM = [];
const IDX = new Map();
for (let f = 0; f < 6; f++) {
  for (let n = 1; n <= 9; n++) {
    const p = posOf(FACES[f], n);
    POS[f * 9 + n - 1] = p;
    NRM[f * 9 + n - 1] = NORMAL[FACES[f]];
    IDX.set(p.join(',') + '|' + NORMAL[FACES[f]].join(','), f * 9 + n - 1);
  }
}

// The 3 axes: identity (U/D is the phase-1 axis), and two rotations that put
// another axis on U/D. Which physical axis each rotation lands on does not
// matter, only that the three are different.
const ROTS = [
  ([x, y, z]) => [x, y, z],
  ([x, y, z]) => [y, -x, z],
  ([x, y, z]) => [x, -z, y],
];

// The relabelled cube: every sticker moves with the rotation and its colour
// is renamed by the same face map, so the centres match their faces again.
// The relabelled cube is the same state with a different phase-1 axis.
function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const j = IDX.get(rot(POS[i]).join(',') + '|' + rot(NRM[i]).join(','));
    out[j] = NORMKEY[rot(NORMAL[s[i]]).join(',')];
  }
  return out.join('');
}

// A move of the relabelled frame back to the original frame: same power, the
// face the rotation maps back.
function unrotateMove(move, rot) {
  const inv = {};
  for (const [k, v] of Object.entries(NORMAL)) inv[rot(v).join(',')] = k;
  return inv[NORMAL[move[0]].join(',')] + move.slice(1);
}

// The inverse cube (cubie level): inverse permutation, negated corner twists.
function invertCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = c.eo[i]; }
  return inv;
}
// Invert a move sequence: reverse it and invert every move (U <-> U', U2 stays).
function invertMoves(ms) {
  return ms.slice().reverse().map((m) => {
    const p = m % 3;
    return ((m / 3) | 0) * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

// One trial: solve the (possibly rotated, possibly inverted) cube, map the
// moves back to the original frame, verify by replay. Returns move numbers
// solving `cube`, or null.
function trial(cube, facelets, rot, inv, nodes) {
  const c2 = Cube.fromFacelets(rotateFacelets(facelets, rot));
  if (c2 === null) return null;
  const target = inv ? invertCube(c2) : c2;
  const r = solve(target, { maxLength: MAX_LENGTH, nodes });
  if (r.moves === null) return null;
  const ms = inv ? invertMoves(r.moves) : r.moves;
  const back = ms.map((m) => parseMoves(unrotateMove(moveName(m), rot))[0]);
  return cube.clone().apply(back).isSolved() ? back : null;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  let best = null;
  if (cube.isSolved()) {
    best = [];
  } else {
    for (const rot of ROTS) {
      for (const inv of [false, true]) {
        const got = trial(cube, facelets, rot, inv, NODES_PER_TRIAL);
        if (got !== null && (best === null || got.length < best.length)) best = got;
      }
    }
    if (best === null) {
      // No trial found anything (not expected at this budget): the plain
      // first solution, exactly the house baseline's answer.
      const safe = solve(cube, { maxLength: MAX_LENGTH, first: true }).moves;
      best = safe !== null ? safe : [];
    }
    // Final verification: never emit an unverified solution.
    if (best.length > 0 && !cube.clone().apply(best).isSolved()) best = [];
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
