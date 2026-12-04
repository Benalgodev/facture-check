/** Arrondi commercial à 2 décimales (demi vers le haut, sur la valeur absolue). */
export function round2(x: number): number {
  const sign = x < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(x) * 100 + 1e-9)) / 100;
}

/** Égalité à la précision du centime. */
export function sameAmount(a: number, b: number): boolean {
  return Math.abs(round2(a) - round2(b)) < 0.005;
}

export function fmt(x: number | null): string {
  return x === null ? "—" : x.toFixed(2);
}
