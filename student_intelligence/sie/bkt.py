from __future__ import annotations

import itertools
from typing import Iterable, Sequence

import numpy as np

from .schemas import BKTParams

EPS = 1e-6
MAX_GUESS = 0.45
MAX_SLIP = 0.35

DIFFICULTY_FACTORS = {"easy": (1.5, 0.6), "medium": (1.0, 1.0), "hard": (0.5, 1.5)}
SOURCE_GUESS_FACTOR = {
    "diagnostic": 1.0, "quiz": 1.0, "exercise": 1.0,
    "coding": 0.5,
    "mock_test": 0.8,
    "project_checkpoint": 0.4,
}


def _clip(p: float) -> float:
    return float(min(1 - EPS, max(EPS, p)))


def effective_guess_slip(params: BKTParams, difficulty: str = "medium", source: str = "quiz") -> tuple[float, float]:
    gf, sf = DIFFICULTY_FACTORS.get(difficulty, (1.0, 1.0))
    g = min(MAX_GUESS, params.p_guess * gf * SOURCE_GUESS_FACTOR.get(source, 1.0))
    s = min(MAX_SLIP, params.p_slip * sf)
    return g, s


def predict_correct(p_known: float, params: BKTParams, difficulty: str = "medium", source: str = "quiz") -> float:
    g, s = effective_guess_slip(params, difficulty, source)
    return p_known * (1 - s) + (1 - p_known) * g


def posterior(p_known: float, correct: bool, g: float, s: float) -> float:
    if correct:
        num = p_known * (1 - s)
        den = num + (1 - p_known) * g
    else:
        num = p_known * s
        den = num + (1 - p_known) * (1 - g)
    return _clip(num / den) if den > 0 else _clip(p_known)


def update(p_known: float, correct: bool, params: BKTParams,
           difficulty: str = "medium", source: str = "quiz") -> tuple[float, float]:
    g, s = effective_guess_slip(params, difficulty, source)
    post = posterior(p_known, correct, g, s)
    nxt = post * (1 - params.p_forget) + (1 - post) * params.p_learn
    return post, _clip(nxt)


def trace(responses: Iterable[bool], params: BKTParams, p0: float | None = None) -> list[float]:
    p = params.p_init if p0 is None else p0
    out = []
    for r in responses:
        _, p = update(p, bool(r), params)
        out.append(p)
    return out


def invert_score(score: float, params: BKTParams, n_items: int = 10) -> float:
    g, s = params.p_guess, params.p_slip
    acc = (score * n_items + 0.5) / (n_items + 1)
    p = (acc - g) / max(EPS, (1 - s - g))
    return _clip(min(0.97, max(0.02, p)))


def fit(sequences: Sequence[Sequence[int]],
        inits: Sequence[float] | None = None,
        learns: Sequence[float] | None = None,
        guesses: Sequence[float] | None = None,
        slips: Sequence[float] | None = None) -> tuple[BKTParams, float]:
    inits = np.linspace(0.05, 0.9, 12) if inits is None else np.asarray(inits)
    learns = np.linspace(0.02, 0.4, 10) if learns is None else np.asarray(learns)
    guesses = np.linspace(0.05, 0.4, 8) if guesses is None else np.asarray(guesses)
    slips = np.linspace(0.02, 0.3, 8) if slips is None else np.asarray(slips)

    grid = np.array(list(itertools.product(inits, learns, guesses, slips)))
    L0, T, G, S = grid.T
    ll = np.zeros(len(grid))
    for seq in sequences:
        p = L0.copy()
        for obs in seq:
            pc = np.clip(p * (1 - S) + (1 - p) * G, EPS, 1 - EPS)
            if obs:
                ll += np.log(pc)
                post = p * (1 - S) / pc
            else:
                ll += np.log(1 - pc)
                post = p * S / (1 - pc)
            p = post + (1 - post) * T
    i = int(np.argmax(ll))
    best = BKTParams(p_init=float(L0[i]), p_learn=float(T[i]), p_guess=float(G[i]), p_slip=float(S[i]))
    return best, float(ll[i])


def predictions(sequences: Sequence[Sequence[int]], params: BKTParams) -> tuple[list[float], list[int]]:
    preds, ys = [], []
    for seq in sequences:
        p = params.p_init
        for obs in seq:
            preds.append(predict_correct(p, params))
            ys.append(int(obs))
            _, p = update(p, bool(obs), params)
    return preds, ys
