// Causes compréhensibles ← règles officielles, et réparations appliquées au XML.
import type { Failure } from "./engine";
import { type Invoice, add, cents, drop, micro, one, read, str, txt, vat } from "./ubl";

export interface Cause {
  key: string;
  title: string;
  why: string;
  /** Champs affichés à relier à la règle. */
  at: string[];
  /** Question posée quand l'information ne peut pas se déduire du fichier. */
  ask?: { type: "choice"; options: string[][] } | { type: "text"; label: string; hint: string };
  fix?: (doc: Document, answer?: string) => void;
}
interface Known extends Cause {
  re: RegExp;
  /** La cause ne s'applique que si cette condition est vraie. */
  when?: (doc: Document) => boolean;
  /** Réparable sans rien demander. */
  can?: (doc: Document) => boolean;
  fix: (doc: Document, answer?: string) => void;
}
export interface Finding extends Cause {
  hits: Failure[];
  rules: string[];
  auto: boolean;
  official?: boolean;
}
interface Group {
  cat: string;
  rate: string;
  base: bigint;
}

const set = (el: Element | null, v: string) => {
  if (el && el.textContent !== v) el.textContent = v;
};
const rateKey = (r: string) => String(micro(r));
const groups = (f: Invoice) => {
  const g = new Map<string, Group>(),
    put = (cat: string, rate: string, v: bigint) => {
      const k = cat + "|" + rateKey(rate),
        o = g.get(k) ?? { cat, rate: rate || "0", base: 0n };
      o.base += v;
      g.set(k, o);
    };
  f.lines.forEach((l) => put(l.cat, l.rate, cents(l.net)));
  f.acs.forEach((a) => put(a.cat, a.rate, a.charge ? cents(a.amount) : -cents(a.amount)));
  return g;
};

function fixDecimals(doc: Document) {
  for (const el of Array.from(doc.getElementsByTagName("*")))
    if (
      /Amount$/.test(el.localName) &&
      !/PriceAmount$/.test(el.localName) &&
      /\.\d{3,}/.test(el.textContent ?? "")
    )
      set(el, str(cents(el.textContent ?? "")));
}
function fixVat(doc: Document) {
  const f = read(doc),
    g = groups(f),
    cur = { currencyID: f.cur };
  const tt =
    f.taxTotal ??
    add(f.r, "cac:TaxTotal", null, [
      "AccountingCustomerParty",
      "PaymentMeans",
      "PaymentTerms",
      "AllowanceCharge",
    ]);
  let total = 0n;
  for (const s of f.subs) {
    const k = s.cat + "|" + rateKey(s.rate),
      o = g.get(k);
    if (!o) {
      drop(s.el);
      continue;
    }
    const t = vat(o.base, o.rate);
    total += t;
    g.delete(k);
    set(one(s.el, "TaxableAmount"), str(o.base));
    set(one(s.el, "TaxAmount"), str(t));
  }
  if (!one(tt, "TaxAmount")) add(tt, "cbc:TaxAmount", "0.00", [], cur);
  for (const o of g.values()) {
    const t = vat(o.base, o.rate),
      s = add(tt, "cac:TaxSubtotal", null, ["TaxAmount", "TaxSubtotal"]);
    total += t;
    add(s, "cbc:TaxableAmount", str(o.base), [], cur);
    add(s, "cbc:TaxAmount", str(t), ["TaxableAmount"], cur);
    const c = add(s, "cac:TaxCategory", null, ["TaxAmount"]);
    add(c, "cbc:ID", o.cat, []);
    if (o.cat !== "O") add(c, "cbc:Percent", o.rate, ["ID"]);
    add(add(c, "cac:TaxScheme", null, ["ID", "Percent"]), "cbc:ID", "VAT", []);
  }
  set(one(tt, "TaxAmount"), str(total));
}
function fixTotals(doc: Document) {
  const f = read(doc),
    m = f.sum,
    cur = { currencyID: f.cur };
  if (!m) return;
  const order = [
    "LineExtensionAmount",
    "TaxExclusiveAmount",
    "TaxInclusiveAmount",
    "AllowanceTotalAmount",
    "ChargeTotalAmount",
    "PrepaidAmount",
    "PayableRoundingAmount",
    "PayableAmount",
  ];
  const put = (n: string, v: bigint, always = false) => {
    const el = one(m, n);
    if (el) set(el, str(v));
    else if (always || v) add(m, "cbc:" + n, str(v), order.slice(0, order.indexOf(n)), cur);
  };
  const sum = (l: bigint[]) => l.reduce((a, b) => a + b, 0n);
  const lines = sum(f.lines.map((l) => cents(l.net)));
  const less = sum(f.acs.filter((a) => !a.charge).map((a) => cents(a.amount))),
    more = sum(f.acs.filter((a) => a.charge).map((a) => cents(a.amount)));
  const ht = lines - less + more,
    ttc = ht + cents(txt(f.taxTotal, "TaxAmount"));
  put("LineExtensionAmount", lines, true);
  put("TaxExclusiveAmount", ht, true);
  put("TaxInclusiveAmount", ttc, true);
  put("AllowanceTotalAmount", less);
  put("ChargeTotalAmount", more);
  put("PayableAmount", ttc - cents(txt(m, "PrepaidAmount")) + cents(txt(m, "PayableRoundingAmount")), true);
}
const UNITS: Record<string, string> = {
  PCE: "H87",
  PC: "H87",
  PCS: "H87",
  PIECE: "H87",
  U: "C62",
  UN: "C62",
  UNITE: "C62",
  H: "HUR",
  HEURE: "HUR",
  J: "DAY",
  JOUR: "DAY",
  KG: "KGM",
  M: "MTR",
  M2: "MTK",
  M3: "MTQ",
  L: "LTR",
};
const badUnits = (doc: Document) => read(doc).lines.filter((l) => UNITS[l.unit.toUpperCase()]);
const STD: Record<string, string> = { AE: "Autoliquidation" };
function setReason(doc: Document, value?: string) {
  for (const s of read(doc).subs) {
    const c = one(s.el, "TaxCategory");
    if (!c || ["S", "Z"].includes(s.cat) || s.why) continue;
    const v = value ?? STD[s.cat];
    if (v)
      add(c, "cbc:TaxExemptionReason", v, [
        "ID",
        "Name",
        "Percent",
        "BaseUnitMeasure",
        "PerUnitAmount",
        "TaxExemptionReasonCode",
      ]);
  }
}
const COUNTRIES = [
  ["FR", "France"],
  ["BE", "Belgique"],
  ["CH", "Suisse"],
  ["LU", "Luxembourg"],
  ["DE", "Allemagne"],
  ["ES", "Espagne"],
  ["IT", "Italie"],
];
function setCountry(doc: Document, who: "buyer" | "seller", v = "") {
  const f = read(doc),
    party = f[who].el;
  if (!party) return;
  const a =
    f[who].addr ??
    add(party, "cac:PostalAddress", null, [
      "MarkCareIndicator",
      "MarkAttentionIndicator",
      "WebsiteURI",
      "LogoReferenceID",
      "EndpointID",
      "IndustryClassificationCode",
      "PartyIdentification",
      "PartyName",
      "Language",
    ]);
  const c =
    one(a, "Country") ??
    add(
      a,
      "cac:Country",
      null,
      Array.from(a.children)
        .map((e) => e.localName)
        .filter((n) => n !== "LocationCoordinate"),
    );
  const code = one(c, "IdentificationCode");
  if (code) set(code, v);
  else add(c, "cbc:IdentificationCode", v, []);
}
function setRate(doc: Document, v?: string) {
  // "AE" : taux à 0 ; "S" : TVA normale au taux déclaré
  const f = read(doc),
    apply = (tax: Element | null) => (v === "AE" ? set(one(tax, "Percent"), "0") : set(one(tax, "ID"), "S"));
  [...f.lines, ...f.acs].forEach((x) => {
    if (x.cat === "AE" && micro(x.rate)) apply(x.tax);
  });
  f.subs.forEach((s) => {
    if (s.cat === "AE" && micro(s.rate)) {
      apply(one(s.el, "TaxCategory"));
      if (v === "S") {
        const w = one(s.el, "TaxCategory/TaxExemptionReason");
        if (w) drop(w);
      }
    }
  });
  fixVat(doc);
  fixTotals(doc);
}

// Ordre = ordre de réparation. `at` : champs de la facture à relier.
export const CAUSES: Known[] = [
  {
    key: "taux",
    re: /^BR-AE-0[5679]$/,
    when: (d) => {
      const f = read(d);
      return [...f.lines, ...f.acs, ...f.subs].some((x) => x.cat === "AE" && micro(x.rate) !== 0n);
    },
    title: "Autoliquidation avec un taux de TVA",
    at: ["rate", "sub"],
    why: "En autoliquidation, c'est le client qui déclare la TVA : le taux de la facture doit être 0. Toi seul sais ce qui a été convenu.",
    ask: {
      type: "choice",
      options: [
        ["AE", "Autoliquidation, taux à 0 %"],
        ["S", "TVA normale, taux conservé"],
      ],
    },
    fix: setRate,
  },
  {
    key: "unite",
    re: /^BR-CL-23$/,
    title: "Unité inconnue de la norme",
    at: ["unit"],
    can: (d) => badUnits(d).length > 0,
    why: "Les ERP écrivent souvent leur propre code. La norme n'accepte que les codes UN/ECE, comme H87 pour une pièce.",
    fix: (d) => badUnits(d).forEach((l) => l.q?.setAttribute("unitCode", UNITS[l.unit.toUpperCase()])),
  },
  {
    key: "decimales",
    re: /^BR-DEC-|^UBL-DT-01$/,
    title: "Montant à plus de deux décimales",
    at: ["payable"],
    can: () => true,
    why: "Un montant en euros s'arrête au centime. Un calcul non arrondi a fui de l'ERP.",
    fix: fixDecimals,
  },
  {
    key: "tva",
    re: /^BR-(S|Z|E|AE|IC|G|O|AF|AG)-0[189]$|^BR-CO-1[478]$/,
    title: "TVA calculée sur une mauvaise base",
    at: ["sub", "vat"],
    can: () => true,
    why: "La base de TVA ne correspond pas aux lignes moins la remise. Elle est recalculée par taux, puis arrondie.",
    fix: fixVat,
  },
  {
    key: "totaux",
    re: /^BR-CO-1[012356]$|^BR-1[2345]$/,
    title: "Les totaux ne s'additionnent pas",
    at: ["ttc", "payable"],
    can: () => true,
    why: "Total TTC et net à payer doivent découler du HT et de la TVA, au centime près.",
    fix: fixTotals,
  },
  {
    key: "motif",
    re: /^BR-(E|AE|IC|G|O)-10$/,
    title: "Motif d'exonération absent",
    at: ["why"],
    can: (d) => read(d).subs.every((s) => ["S", "Z"].includes(s.cat) || s.why || STD[s.cat]),
    why: "Une ligne sans TVA doit dire pourquoi. Pour l'autoliquidation, la mention est imposée.",
    ask: { type: "text", label: "Motif à inscrire", hint: "Article du CGI ou mention légale" },
    fix: setReason,
  },
  {
    key: "pays",
    re: /^BR-11$/,
    title: "Pays du client manquant",
    at: ["country"],
    why: "Sans pays, impossible de savoir quelle TVA s'applique. L'information n'est nulle part dans le fichier.",
    ask: { type: "choice", options: COUNTRIES.slice(0, 4) },
    fix: (d, v) => setCountry(d, "buyer", v),
  },
  {
    key: "paysv",
    re: /^BR-09$/,
    title: "Pays du vendeur manquant",
    at: ["scountry"],
    why: "Sans pays, impossible de savoir quelle TVA s'applique.",
    ask: { type: "choice", options: COUNTRIES.slice(0, 4) },
    fix: (d, v) => setCountry(d, "seller", v),
  },
];

export function diagnose(doc: Document, failures: Failure[]): Finding[] {
  const found: Finding[] = [],
    left = new Set(failures.filter((f) => !f.warning));
  for (const c of CAUSES) {
    const hits = [...left].filter((f) => c.re.test(f.id));
    if (!hits.length || (c.when && !c.when(doc))) continue;
    hits.forEach((h) => left.delete(h));
    const auto = c.can ? !!c.can(doc) : false;
    found.push({ ...c, hits, auto, rules: [...new Set(hits.map((h) => h.id))] });
  }
  const other = new Map<string, Finding>();
  for (const f of left) {
    const known = other.get(f.id);
    if (known) known.hits.push(f);
    else
      other.set(f.id, {
        key: "x-" + f.id,
        title: "À corriger à la source",
        why: f.message,
        official: true,
        hits: [f],
        rules: [f.id],
        at: [],
        auto: false,
      });
  }
  return [...found, ...other.values()];
}
