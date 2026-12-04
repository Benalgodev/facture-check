import { computeTotals } from "./compute";
import type { Finding, Invoice } from "./model";
import { fmt, sameAmount } from "./money";

/**
 * Contrôles EN 16931 : champs obligatoires (BR-xx) et cohérence des totaux (BR-CO-xx).
 * Chaque constat porte la règle et les termes BT/BG concernés.
 */
export function validate(inv: Invoice): Finding[] {
  const out: Finding[] = [];
  const err = (rule: string, message: string, terms: string[]) => out.push({ rule, severity: "error", message, terms });

  if (!inv.number) err("BR-02", "Le numéro de facture est obligatoire.", ["BT-1"]);
  if (!inv.issueDate) err("BR-03", "La date d'émission est obligatoire.", ["BT-2"]);
  if (!inv.typeCode) err("BR-04", "Le code type de facture est obligatoire.", ["BT-3"]);
  if (!inv.currency) err("BR-05", "Le code devise est obligatoire.", ["BT-5"]);
  if (!inv.seller.name) err("BR-06", "Le nom du vendeur est obligatoire.", ["BT-27"]);
  if (!inv.buyer.name) err("BR-07", "Le nom de l'acheteur est obligatoire.", ["BT-44"]);
  if (inv.lines.length === 0) err("BR-16", "Une facture doit comporter au moins une ligne.", ["BG-25"]);
  if (inv.totals.payable === null) err("BR-15", "Le montant à payer est obligatoire.", ["BT-115"]);
  if (inv.totals.lineNet === null) err("BR-12", "La somme des montants nets de ligne est obligatoire.", ["BT-106"]);
  if (inv.totals.taxExclusive === null) err("BR-13", "Le total HT est obligatoire.", ["BT-109"]);
  if (inv.totals.taxInclusive === null) err("BR-14", "Le total TTC est obligatoire.", ["BT-112"]);

  inv.lines.forEach((l, i) => {
    const where = `ligne ${l.id || i + 1}`;
    if (!l.id) err("BR-21", `Identifiant de ligne manquant (${where}).`, ["BT-126"]);
    if (!l.name) err("BR-25", `Nom de l'article manquant (${where}).`, ["BT-153"]);
    if (!l.vatCategory) err("BR-CO-4", `Catégorie de TVA manquante (${where}).`, ["BT-151"]);
  });

  const c = computeTotals(inv);
  inv.lines.forEach((l, i) => {
    if (l.declaredNet !== null && !sameAmount(l.declaredNet, c.lineNets[i]))
      err("CALC-BT-131", `Ligne ${l.id || i + 1} : net déclaré ${fmt(l.declaredNet)}, recalculé ${fmt(c.lineNets[i])}.`, ["BT-131"]);
  });

  const t = inv.totals;
  const cmp = (rule: string, label: string, declared: number | null, computed: number, terms: string[]) => {
    if (declared !== null && !sameAmount(declared, computed))
      err(rule, `${label} : déclaré ${fmt(declared)}, recalculé ${fmt(computed)}.`, terms);
  };
  cmp("BR-CO-10", "Somme des lignes", t.lineNet, c.lineNet, ["BT-106", "BT-131"]);
  cmp("BR-CO-11", "Total des remises document", t.allowances ?? 0, c.allowances, ["BT-107"]);
  cmp("BR-CO-12", "Total des charges document", t.charges ?? 0, c.charges, ["BT-108"]);
  cmp("BR-CO-13", "Total HT", t.taxExclusive, c.taxExclusive, ["BT-109"]);
  cmp("BR-CO-15", "Total TTC", t.taxInclusive, c.taxInclusive, ["BT-112"]);
  cmp("BR-CO-16", "Montant à payer", t.payable, c.payable, ["BT-115"]);

  // BR-CO-14 : total TVA = somme des montants de TVA déclarés par catégorie.
  const declaredTaxSum = inv.vatBreakdowns.reduce((s, b) => s + b.tax, 0);
  cmp("BR-CO-14", "Total TVA", t.vatTotal, declaredTaxSum, ["BT-110", "BT-117"]);

  if (inv.vatBreakdowns.length === 0) err("BR-CO-18", "Au moins une ventilation de TVA est obligatoire.", ["BG-23"]);
  // Base imposable : BR-S-08, BR-Z-08, BR-E-08... selon la catégorie de TVA.
  const baseRule = (cat: string) => (/^(S|Z|E|AE|K|G|O)$/.test(cat) ? `BR-${cat}-08` : "BR-CO-18");
  inv.vatBreakdowns.forEach((b) => {
    const label = `TVA ${b.category} ${b.rate ?? "?"} %`;
    if (b.rate !== null && !sameAmount(b.tax, (b.taxable * b.rate) / 100))
      err("BR-CO-17", `${label} : montant ${fmt(b.tax)}, attendu ${fmt((b.taxable * b.rate) / 100)}.`, ["BT-116", "BT-117", "BT-119"]);
    const calc = c.breakdowns.find((x) => x.category === b.category && x.rate === b.rate);
    if (!calc) err(baseRule(b.category), `${label} : aucune ligne ne correspond à cette ventilation.`, ["BG-23"]);
    else if (!sameAmount(calc.taxable, b.taxable))
      err(baseRule(b.category), `${label} : base déclarée ${fmt(b.taxable)}, recalculée ${fmt(calc.taxable)}.`, ["BT-116"]);
  });
  c.breakdowns.forEach((calc) => {
    if (!inv.vatBreakdowns.some((b) => b.category === calc.category && b.rate === calc.rate))
      err(baseRule(calc.category), `TVA ${calc.category} ${calc.rate ?? "?"} % : ventilation absente alors que des lignes l'utilisent.`, ["BG-23"]);
  });
  return out;
}
