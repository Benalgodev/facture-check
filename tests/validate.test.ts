import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeTotals } from "../src/compute";
import { round2 } from "../src/money";
import { ParseError, parseUbl } from "../src/ubl";
import { validate } from "../src/validate";

const load = (f: string) => readFileSync(`fixtures/${f}`, "utf8");

describe("parseUbl", () => {
  it("extrait les termes EN 16931", () => {
    const inv = parseUbl(load("facture-valide.xml"));
    expect(inv.number).toBe("FA-2026-0001");
    expect(inv.currency).toBe("EUR");
    expect(inv.seller.name).toBe("Atelier Exemple SAS");
    expect(inv.lines).toHaveLength(2);
    expect(inv.vatBreakdowns).toHaveLength(2);
    expect(inv.totals.payable).toBe(327);
  });
  it("rejette un XML mal formé", () => {
    expect(() => parseUbl("<Invoice>")).toThrow(ParseError);
  });
  it("rejette une racine inattendue", () => {
    expect(() => parseUbl("<Autre/>")).toThrow(/racine/);
  });
});

describe("computeTotals", () => {
  it("recalcule HT, TVA et TTC avec remise de document", () => {
    const c = computeTotals(parseUbl(load("facture-valide.xml")));
    expect(c.lineNet).toBe(290);
    expect(c.taxExclusive).toBe(280);
    expect(c.vatTotal).toBe(47);
    expect(c.payable).toBe(327);
  });
  it("arrondit au centime, demi vers le haut", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-1.005)).toBe(-1.01);
  });
});

describe("validate", () => {
  it("ne signale rien sur une facture cohérente", () => {
    expect(validate(parseUbl(load("facture-valide.xml")))).toEqual([]);
  });
  it("détecte les erreurs de TVA et de total avec la règle BR", () => {
    const rules = validate(parseUbl(load("facture-erreurs.xml"))).map((f) => f.rule);
    expect(rules).toContain("BR-CO-17");
    expect(rules).toContain("BR-CO-14");
    expect(rules).toContain("BR-CO-15");
  });
  it("signale les champs obligatoires absents", () => {
    const xml = load("facture-valide.xml").replace("<cbc:ID>FA-2026-0001</cbc:ID>", "").replace("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", "");
    const rules = validate(parseUbl(xml)).map((f) => f.rule);
    expect(rules).toContain("BR-02");
    expect(rules).toContain("BR-05");
  });
  it("signale une ventilation TVA manquante", () => {
    const xml = load("facture-valide.xml").replace(/<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>\s*<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>/, "");
    const rules = validate(parseUbl(xml)).map((f) => f.rule);
    expect(rules).toContain("BR-CO-18");
    expect(rules).toContain("BR-S-08");
  });
});
