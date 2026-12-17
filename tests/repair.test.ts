import { describe, expect, it } from "vitest";
import { type RuleSet, validate } from "../src/engine";
import { diagnose } from "../src/repair";
import data from "../src/rules-ubl.json";
import { SAMPLES } from "../src/samples";
import { cents, read, str, txt, vat } from "../src/ubl";
import { parse } from "./outils";

const rules = data as unknown as RuleSet;
const etat = (doc: Document) => diagnose(doc, validate(doc, rules).failures);
const corps = (xml: string) => xml.slice(xml.indexOf("<cbc:CustomizationID")).trim();

/** Répare comme l'interface : d'abord tout seul, puis avec les réponses fournies. */
function repare(doc: Document, reponses: Record<string, string>) {
  for (let i = 0; i < 12; i++) {
    const causes = etat(doc);
    const c = causes.find((x) => x.auto) ?? causes.find((x) => reponses[x.key]);
    if (!c) return causes;
    c.fix!(doc, c.auto ? undefined : reponses[c.key]);
  }
  throw new Error("la réparation ne converge pas");
}

describe("réparation", () => {
  it("ramène la facture piégée à la facture conforme, à l'octet près", () => {
    const doc = parse(SAMPLES.piege);
    expect(etat(doc).map((c) => c.key)).toEqual(["unite", "decimales", "tva", "totaux", "motif", "pays"]);
    expect(repare(doc, { pays: "FR" })).toEqual([]);
    expect(corps(new XMLSerializer().serializeToString(doc))).toBe(corps(SAMPLES.ok));
  });

  it("n'invente pas une information absente", () => {
    const reste = repare(parse(SAMPLES.piege), {});
    expect(reste.map((c) => [c.key, c.auto])).toEqual([["pays", false]]);
  });

  it.each([
    ["AE", "8596.00"],
    ["S", "10236.00"],
  ])("autoliquidation à 20 %% : choix %s → TTC %s", (choix, ttc) => {
    const doc = parse(SAMPLES.auto);
    expect(repare(doc, { taux: choix })).toEqual([]);
    expect(txt(read(doc).sum, "TaxInclusiveAmount")).toBe(ttc);
  });

  it("signale sans le réparer ce qu'il ne sait pas traiter", () => {
    const doc = parse(SAMPLES.ok.replace("<cbc:ID>FA-2026-0418</cbc:ID>", "<cbc:ID></cbc:ID>"));
    const [c, ...autres] = repare(doc, {});
    expect([c.rules, c.auto, c.official, autres.length]).toEqual([["BR-02"], false, true, 0]);
  });
});

describe("montants", () => {
  it("arrondit au centime sans erreur de virgule flottante", () => {
    expect(["1.005", "2.675", "-1.005", "5403.456"].map((v) => str(cents(v)))).toEqual([
      "1.01",
      "2.68",
      "-1.01",
      "5403.46",
    ]);
    expect(str(vat(99n, "20"))).toBe("0.20");
    expect(str(vat(10000n, "5.5"))).toBe("5.50");
  });
});
