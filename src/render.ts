import { computeTotals } from "./compute";
import type { Finding, Invoice } from "./model";
import { fmt } from "./money";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Construit le HTML du rapport (toutes les valeurs sont échappées). */
export function renderReport(inv: Invoice, findings: Finding[]): string {
  const c = computeTotals(inv);
  const t = inv.totals;
  const row = (label: string, bt: string, declared: number | null, computed: number) =>
    `<tr><td>${esc(label)} <small>${bt}</small></td><td class="n">${fmt(declared)}</td><td class="n">${fmt(computed)}</td></tr>`;
  const errors = findings.filter((f) => f.severity === "error");
  const verdict = errors.length
    ? `<p class="err"><strong>${errors.length} erreur(s) détectée(s)</strong></p>`
    : `<p class="ok"><strong>Aucune erreur détectée</strong> sur les contrôles implémentés.</p>`;
  const list = findings.length
    ? `<table><tr><th>Règle</th><th>Termes</th><th>Constat</th></tr>${findings
        .map((f) => `<tr><td><code>${esc(f.rule)}</code></td><td>${esc((f.terms ?? []).join(", "))}</td><td>${esc(f.message)}</td></tr>`)
        .join("")}</table>`
    : "";
  return `${verdict}${list}
<h2>Facture ${esc(inv.number || "(sans numéro)")}</h2>
<p>Émise le ${esc(inv.issueDate || "—")} en ${esc(inv.currency || "—")} · type ${esc(inv.typeCode || "—")}<br>
Vendeur : ${esc(inv.seller.name || "—")} ${esc(inv.seller.vatId)} · Acheteur : ${esc(inv.buyer.name || "—")}</p>
<h2>Lignes (BG-25)</h2>
<table><tr><th>ID</th><th>Article</th><th>Qté</th><th>Prix net</th><th>TVA</th><th>Net déclaré</th><th>Net recalculé</th></tr>${inv.lines
    .map(
      (l, i) =>
        `<tr><td>${esc(l.id)}</td><td>${esc(l.name)}</td><td class="n">${l.quantity}</td><td class="n">${fmt(l.netPrice)}</td><td>${esc(l.vatCategory)} ${l.vatRate ?? ""} %</td><td class="n">${fmt(l.declaredNet)}</td><td class="n">${fmt(c.lineNets[i])}</td></tr>`,
    )
    .join("")}</table>
<h2>Totaux (BG-22)</h2>
<table><tr><th>Terme</th><th>Déclaré</th><th>Recalculé</th></tr>
${row("Somme des lignes", "BT-106", t.lineNet, c.lineNet)}
${row("Remises document", "BT-107", t.allowances ?? 0, c.allowances)}
${row("Charges document", "BT-108", t.charges ?? 0, c.charges)}
${row("Total HT", "BT-109", t.taxExclusive, c.taxExclusive)}
${row("Total TVA", "BT-110", t.vatTotal, c.vatTotal)}
${row("Total TTC", "BT-112", t.taxInclusive, c.taxInclusive)}
${row("Montant à payer", "BT-115", t.payable, c.payable)}</table>
<h2>Ventilation TVA (BG-23)</h2>
<table><tr><th>Catégorie</th><th>Taux</th><th>Base déclarée</th><th>TVA déclarée</th><th>Base recalculée</th><th>TVA recalculée</th></tr>${c.breakdowns
    .map((b) => {
      const d = inv.vatBreakdowns.find((x) => x.category === b.category && x.rate === b.rate);
      return `<tr><td>${esc(b.category)}</td><td class="n">${b.rate ?? "—"}</td><td class="n">${fmt(d?.taxable ?? null)}</td><td class="n">${fmt(d?.tax ?? null)}</td><td class="n">${fmt(b.taxable)}</td><td class="n">${fmt(b.tax)}</td></tr>`;
    })
    .join("")}</table>`;
}
