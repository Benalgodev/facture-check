import { describe, expect, it } from "vitest";
import { type RuleSet, validate } from "../src/engine";
import data from "../src/rules-ubl.json";
import { SAMPLES } from "../src/samples";
import { parse, variantes } from "./outils";
import reference from "./verdicts-saxon.json";

const rules = data as unknown as RuleSet;
const verdict = (xml: string) =>
  validate(parse(xml), rules)
    .failures.map((f) => f.id)
    .sort();

describe("moteur de règles", () => {
  it("rend le même verdict que SaxonC sur 43 factures", () => {
    const factures = [...Object.values(SAMPLES), ...variantes()];
    expect(factures).toHaveLength(reference.length);
    expect(factures.map(verdict)).toEqual(reference);
  });

  it("embarque toutes les règles officielles", () => {
    const ids = rules.patterns.flatMap((p) => p.rules.flatMap((r) => r.a.map((a) => a[0])));
    expect([rules.version, new Set(ids).size]).toEqual(["1.3.17", 981]);
  });
});
