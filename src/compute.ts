import type { Invoice, VatBreakdown } from "./model";
import { round2 } from "./money";

export interface ComputedTotals {
  lineNets: number[]; // BT-131 recalculés
  lineNet: number; // BT-106
  allowances: number; // BT-107
  charges: number; // BT-108
  taxExclusive: number; // BT-109
  breakdowns: VatBreakdown[]; // BG-23 recalculé (BT-116, BT-117)
  vatTotal: number; // BT-110
  taxInclusive: number; // BT-112
  payable: number; // BT-115
}

/** BT-131 = quantité × prix net / quantité de base + charges − remises de ligne. */
export function lineNet(l: Invoice["lines"][number]): number {
  const base = l.baseQuantity || 1;
  const adj = l.charges.reduce((s, c) => s + (c.isCharge ? c.amount : -c.amount), 0);
  return round2((l.quantity * l.netPrice) / base + adj);
}

/** Recalcule l'ensemble des totaux du document (BG-22) et la ventilation TVA (BG-23). */
export function computeTotals(inv: Invoice): ComputedTotals {
  const lineNets = inv.lines.map(lineNet);
  const sumLines = round2(lineNets.reduce((a, b) => a + b, 0));
  const allowances = round2(inv.docCharges.filter((c) => !c.isCharge).reduce((s, c) => s + c.amount, 0));
  const charges = round2(inv.docCharges.filter((c) => c.isCharge).reduce((s, c) => s + c.amount, 0));
  const taxExclusive = round2(sumLines - allowances + charges);

  // Base imposable par (catégorie, taux) : lignes − remises + charges du même groupe.
  const groups = new Map<string, VatBreakdown>();
  const bucket = (cat: string, rate: number | null) => {
    const k = `${cat}|${rate ?? ""}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { category: cat, rate, taxable: 0, tax: 0 }));
    return g;
  };
  inv.lines.forEach((l, i) => (bucket(l.vatCategory, l.vatRate).taxable += lineNets[i]));
  inv.docCharges.forEach((c) => (bucket(c.vatCategory, c.vatRate).taxable += c.isCharge ? c.amount : -c.amount));
  const breakdowns = [...groups.values()].map((g) => {
    const taxable = round2(g.taxable);
    return { ...g, taxable, tax: round2((taxable * (g.rate ?? 0)) / 100) };
  });

  const vatTotal = round2(breakdowns.reduce((s, b) => s + b.tax, 0));
  const taxInclusive = round2(taxExclusive + vatTotal);
  const payable = round2(taxInclusive - (inv.totals.prepaid ?? 0) + (inv.totals.rounding ?? 0));
  return { lineNets, lineNet: sumLines, allowances, charges, taxExclusive, breakdowns, vatTotal, taxInclusive, payable };
}
