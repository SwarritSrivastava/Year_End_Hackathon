export const GRID: number[] = Array.from({ length: 81 }, (_, g) => Math.round((-4 + 0.1 * g) * 1e10) / 1e10);
const SQRT2 = Math.sqrt(2);

export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return sign * y;
}

export const phi = (x: number) => 0.5 * (1 + erf(x / SQRT2));

export function phiInv(p: number): number {
  p = Math.min(1 - 1e-9, Math.max(1e-9, p));
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - plow) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export const barFor = (requiredLevel: number) => phiInv(Math.min(0.97, Math.max(0.03, requiredLevel)));

export const p3pl = (theta: number, a: number, b: number, c: number) => c + (1 - c) / (1 + Math.exp(-a * (theta - b)));

export function fisher(theta: number, a: number, b: number, c: number): number {
  const p = p3pl(theta, a, b, c);
  if (p <= 0 || p >= 1) return 0;
  return a * a * ((p - c) ** 2 / (1 - c) ** 2) * ((1 - p) / p);
}

const sum = (xs: number[]) => xs.reduce((acc, x) => acc + x, 0);

function normalise(w: number[]): number[] {
  const s = sum(w);
  if (!(s > 0) || !Number.isFinite(s)) return w.map(() => 1 / w.length);
  return w.map((x) => x / s);
}

export function normalPrior(mu: number, sigma: number): number[] {
  return normalise(GRID.map((t) => Math.exp(-0.5 * ((t - mu) / sigma) ** 2)));
}

export function update(post: number[], a: number, b: number, c: number, correct: boolean, weight: number): number[] {
  return normalise(
    GRID.map((t, i) => {
      const p = p3pl(t, a, b, c);
      return post[i] * (correct ? p : 1 - p) ** weight;
    }),
  );
}

export function pseudoEvidence(post: number[], mu: number, sigma: number, weight: number): number[] {
  const s = Math.max(sigma, 0.3);
  return normalise(GRID.map((t, i) => post[i] * Math.exp(-0.5 * ((t - mu) / s) ** 2) ** weight));
}

export const mean = (post: number[]) => sum(GRID.map((t, i) => t * post[i]));

export function sd(post: number[]): number {
  const m = mean(post);
  return Math.sqrt(Math.max(0, sum(GRID.map((t, i) => (t - m) ** 2 * post[i]))));
}

export const probAbove = (post: number[], bar: number) => sum(GRID.map((t, i) => (t > bar + 1e-12 ? post[i] : 0)));

export function entropy2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

export const SELF_RELIABILITY = 0.2;

export type PriorSource = { kind: "self_rating"; x: number; r: number; label: string };
export type Prior = { mu0: number; sigma0: number; sources: PriorSource[] };

export function profilePrior(sources: PriorSource[]): Prior {
  const tau = 1 + sum(sources.map((s) => s.r));
  const mu = sum(sources.map((s) => s.r * s.x)) / tau;
  return { mu0: mu, sigma0: tau ** -0.5, sources };
}

export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export const roundTo = (x: number, n: number) => Math.round(x * 10 ** n) / 10 ** n;
