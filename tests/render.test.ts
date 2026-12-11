import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Finding } from "../src/model";
import { renderReport } from "../src/render";
import { parseUbl } from "../src/ubl";
import { validate } from "../src/validate";

const load = (f: string) => readFileSync(`fixtures/${f}`, "utf8");

/** Rend le rapport dans un conteneur jsdom pour interroger le DOM produit. */
function mount(html: string): HTMLElement {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div;
}

/** Ligne du tableau des totaux (BG-22) portant le terme `bt` : [déclaré, recalculé]. */
function totalRow(root: HTMLElement, bt: string): string[] {
  const tr = [...root.querySelectorAll("tr")].find((r) => r.querySelector("small")?.textContent === bt);
  if (!tr) throw new Error(`ligne ${bt} absente`);
  return [...tr.querySelectorAll("td.n")].map((td) => td.textContent ?? "");
}

describe("renderReport", () => {
  it("affiche le verdict positif et aucune liste de constats pour une facture valide", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    const root = mount(renderReport(inv, validate(inv)));
    expect(root.querySelector("p.ok")?.textContent).toContain("Aucune erreur");
    expect(root.querySelector("p.err")).toBeNull();
    expect(root.querySelector("code")).toBeNull();
  });

  it("présente les sections BG-25, BG-22 et BG-23 avec une ligne par article", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    const root = mount(renderReport(inv, []));
    const titles = [...root.querySelectorAll("h2")].map((h) => h.textContent);
    expect(titles).toEqual([
      "Facture FA-2026-0001",
      "Lignes (BG-25)",
      "Totaux (BG-22)",
      "Ventilation TVA (BG-23)",
    ]);
    // sans constat, pas de tableau des règles : lignes, totaux, ventilation
    const [lines, , vat] = root.querySelectorAll("table");
    expect(lines.querySelectorAll("tr")).toHaveLength(1 + inv.lines.length);
    expect(vat.querySelectorAll("tr")).toHaveLength(1 + inv.vatBreakdowns.length);
    // BT-115 : montant à payer déclaré et recalculé, au centime
    expect(totalRow(root, "BT-115")).toEqual(["327.00", "327.00"]);
  });

  it("liste les constats avec la règle BR et compte les erreurs", () => {
    const inv = parseUbl(load("facture-erreurs.xml"));
    const findings = validate(inv);
    const errors = findings.filter((f) => f.severity === "error").length;
    expect(errors).toBeGreaterThan(0);
    const root = mount(renderReport(inv, findings));
    expect(root.querySelector("p.err")?.textContent).toBe(`${errors} erreur(s) détectée(s)`);
    const rules = [...root.querySelectorAll("code")].map((c) => c.textContent);
    expect(rules).toEqual(findings.map((f) => f.rule));
  });

  it("montre l'écart entre montant déclaré et recalculé", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    inv.totals.payable = 300;
    const [declared, computed] = totalRow(mount(renderReport(inv, [])), "BT-115");
    expect(declared).toBe("300.00");
    expect(computed).toBe("327.00");
  });

  it("affiche un tiret pour un montant absent", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    inv.totals.taxExclusive = null as unknown as number;
    expect(totalRow(mount(renderReport(inv, [])), "BT-109")[0]).toBe("—");
  });

  it("échappe le contenu de la facture et des constats (pas d'injection HTML)", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    inv.number = '<img src=x onerror="alert(1)">';
    inv.seller.name = "Dupont & <b>Fils</b>";
    inv.lines[0].name = "<script>alert(2)</script>";
    const finding: Finding = { rule: "BR-<i>", severity: "error", message: "<u>x</u>", terms: ["BT-1<"] };
    const html = renderReport(inv, [finding]);
    const root = mount(html);
    expect(root.querySelector("img, script, b, i, u")).toBeNull();
    expect(root.querySelector("h2")?.textContent).toBe('Facture <img src=x onerror="alert(1)">');
    expect(root.textContent).toContain("Dupont & <b>Fils</b>");
    expect(html).not.toMatch(/<script|<img/);
  });

  it("signale une facture sans numéro", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    inv.number = "";
    expect(mount(renderReport(inv, [])).querySelector("h2")?.textContent).toBe("Facture (sans numéro)");
  });
});
