from __future__ import annotations

import math

GRID = [round(-4.0 + 0.1 * g, 10) for g in range(81)]
SQRT2 = math.sqrt(2.0)


def erf(x: float) -> float:
    sign = -1.0 if x < 0 else 1.0
    x = abs(x)
    t = 1.0 / (1.0 + 0.3275911 * x)
    y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * math.exp(-x * x)
    return sign * y


def phi(x: float) -> float:
    return 0.5 * (1.0 + erf(x / SQRT2))


def phi_inv(p: float) -> float:
    p = min(1 - 1e-9, max(1e-9, p))
    a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02,
         -3.066479806614716e+01, 2.506628277459239e+00]
    b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01,
         -1.328068155288572e+01]
    c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00,
         4.374664141464968e+00, 2.938163982698783e+00]
    d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00]
    plow = 0.02425
    if p < plow:
        q = math.sqrt(-2 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    if p > 1 - plow:
        q = math.sqrt(-2 * math.log(1 - p))
        return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    q = p - 0.5
    r = q * q
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)


def bar_for(required_level: float) -> float:
    return phi_inv(min(0.97, max(0.03, required_level)))


def p3pl(theta: float, a: float, b: float, c: float) -> float:
    return c + (1.0 - c) / (1.0 + math.exp(-a * (theta - b)))


def fisher(theta: float, a: float, b: float, c: float) -> float:
    p = p3pl(theta, a, b, c)
    if p <= 0 or p >= 1:
        return 0.0
    return a * a * ((p - c) ** 2 / (1 - c) ** 2) * ((1 - p) / p)


def normal_prior(mu: float, sigma: float) -> list[float]:
    w = [math.exp(-0.5 * ((t - mu) / sigma) ** 2) for t in GRID]
    s = sum(w)
    return [x / s for x in w]


def _normalise(w: list[float]) -> list[float]:
    s = sum(w)
    if s <= 0 or not math.isfinite(s):
        return [1.0 / len(w)] * len(w)
    return [x / s for x in w]


def update(post: list[float], a: float, b: float, c: float, correct: bool, weight: float) -> list[float]:
    out = []
    for t, pr in zip(GRID, post):
        p = p3pl(t, a, b, c)
        lik = p if correct else 1.0 - p
        out.append(pr * (lik ** weight))
    return _normalise(out)


def pseudo_evidence(post: list[float], mu: float, sigma: float, weight: float) -> list[float]:
    s = max(sigma, 0.3)
    return _normalise([pr * math.exp(-0.5 * ((t - mu) / s) ** 2) ** weight for t, pr in zip(GRID, post)])


def mean(post: list[float]) -> float:
    return sum(t * p for t, p in zip(GRID, post))


def sd(post: list[float]) -> float:
    m = mean(post)
    return math.sqrt(max(0.0, sum((t - m) ** 2 * p for t, p in zip(GRID, post))))


def prob_above(post: list[float], bar: float) -> float:
    return sum(p for t, p in zip(GRID, post) if t > bar + 1e-12)


def entropy2(p: float) -> float:
    if p <= 0 or p >= 1:
        return 0.0
    return -p * math.log2(p) - (1 - p) * math.log2(1 - p)


SELF_RELIABILITY = 0.20
TAU_POP = 1.0
KAPPA = 1.0


def profile_prior(sources: list[dict]) -> dict:
    tau = TAU_POP + sum(s["r"] * KAPPA for s in sources)
    mu = sum(s["r"] * KAPPA * s["x"] for s in sources) / tau
    return {"mu0": mu, "sigma0": tau ** -0.5, "sources": sources}


def fnv1a(text: str) -> int:
    h = 0x811C9DC5
    for byte in text.encode("utf-8"):
        h ^= byte
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h
