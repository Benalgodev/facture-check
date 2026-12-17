// Lecture et modification d'un UBL par chemins de noms locaux, sans perdre le reste du fichier.
export const CBC = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2";
export const CAC = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2";
type El = Element | null | undefined;
export const kids = (el: El, n?: string): Element[] =>
  el ? [...el.children].filter((c) => !n || c.localName === n) : [];
export const all = (el: El, path: string): Element[] =>
  path.split("/").reduce<Element[]>((set, n) => set.flatMap((e) => kids(e, n)), el ? [el] : []);
export const one = (el: El, path: string): Element | null => all(el, path)[0] ?? null;
export const txt = (el: El, path?: string): string => (path ? one(el, path) : el)?.textContent?.trim() ?? "";

// Montants en centimes exacts (BigInt), arrondi commercial.
export const micro = (s: string | null | undefined): bigint => {
  const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?\s*$/.exec(s ?? "");
  if (!m || !(m[2] || m[3])) return 0n;
  const v = BigInt((m[2] || "0") + (m[3] || "").padEnd(6, "0").slice(0, 6));
  return m[1] === "-" ? -v : v;
};
const div = (a: bigint, b: bigint): bigint => {
  const n = a < 0n ? -a : a,
    q = (n * 2n + b) / (b * 2n);
  return a < 0n ? -q : q;
};
export const cents = (s: string): bigint => div(micro(s), 10000n);
export const vat = (base: bigint, rate: string): bigint => div(base * micro(rate), 100000000n);
export const str = (c: bigint): string => {
  const n = c < 0n ? -c : c;
  return (c < 0n ? "-" : "") + n / 100n + "." + String(n % 100n).padStart(2, "0");
};

// Insère un élément à sa place (juste après le dernier frère listé) en gardant l'indentation.
export function add(
  parent: Element,
  qname: string,
  value: string | null,
  after: string[],
  attrs: Record<string, string> = {},
): Element {
  const [p, local] = qname.split(":"),
    doc = parent.ownerDocument;
  const prefix = parent.lookupPrefix(p === "cbc" ? CBC : CAC) ?? p;
  const el = doc.createElementNS(p === "cbc" ? CBC : CAC, `${prefix}:${local}`);
  if (value != null) el.textContent = value;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  const ref = [...parent.children].filter((c) => after.includes(c.localName)).pop();
  const first = parent.firstChild;
  const lead = first?.nodeType === 3 && !first.textContent?.trim() ? (first.textContent ?? "") : "";
  const next = ref ? ref.nextSibling : parent.firstChild;
  parent.insertBefore(doc.createTextNode(lead), next);
  parent.insertBefore(el, next);
  return el;
}
export function drop(el: Element) {
  if (el.previousSibling?.nodeType === 3) el.parentNode?.removeChild(el.previousSibling);
  el.remove();
}

export type Invoice = ReturnType<typeof read>;
export function read(doc: Document) {
  const r = doc.documentElement,
    credit = r.localName === "CreditNote",
    L = credit ? "CreditNoteLine" : "InvoiceLine";
  const party = (n: string) => {
    const p = one(r, n + "/Party"),
      a = one(p, "PostalAddress");
    return {
      el: p,
      addr: a,
      name: txt(p, "PartyLegalEntity/RegistrationName") || txt(p, "PartyName/Name"),
      street: txt(a, "StreetName"),
      city: [txt(a, "PostalZone"), txt(a, "CityName")].filter(Boolean).join(" "),
      country: txt(a, "Country/IdentificationCode"),
      vat: txt(p, "PartyTaxScheme/CompanyID"),
      id: txt(p, "PartyLegalEntity/CompanyID"),
    };
  };
  const cur = txt(r, "DocumentCurrencyCode") || "EUR";
  const taxTotal = all(r, "TaxTotal").find((t) => one(t, "TaxSubtotal")) ?? one(r, "TaxTotal");
  return {
    r,
    credit,
    cur,
    taxTotal,
    sum: one(r, "LegalMonetaryTotal"),
    number: txt(r, "ID"),
    issue: txt(r, "IssueDate"),
    due: txt(r, "DueDate") || txt(r, "PaymentMeans/PaymentDueDate"),
    terms: txt(r, "PaymentTerms/Note"),
    seller: party("AccountingSupplierParty"),
    buyer: party("AccountingCustomerParty"),
    lines: all(r, L).map((el) => {
      const q = one(el, credit ? "CreditedQuantity" : "InvoicedQuantity"),
        tax = one(el, "Item/ClassifiedTaxCategory");
      return {
        el,
        q,
        tax,
        id: txt(el, "ID"),
        name: txt(el, "Item/Name"),
        qty: txt(q),
        unit: q?.getAttribute("unitCode") ?? "",
        price: txt(el, "Price/PriceAmount"),
        net: txt(el, "LineExtensionAmount"),
        cat: txt(tax, "ID"),
        rate: txt(tax, "Percent"),
      };
    }),
    acs: all(r, "AllowanceCharge").map((el) => ({
      el,
      charge: txt(el, "ChargeIndicator") === "true",
      amount: txt(el, "Amount"),
      reason: txt(el, "AllowanceChargeReason"),
      tax: one(el, "TaxCategory"),
      cat: txt(el, "TaxCategory/ID"),
      rate: txt(el, "TaxCategory/Percent"),
    })),
    subs: all(taxTotal, "TaxSubtotal").map((el) => ({
      el,
      cat: txt(el, "TaxCategory/ID"),
      rate: txt(el, "TaxCategory/Percent"),
      base: txt(el, "TaxableAmount"),
      tax: txt(el, "TaxAmount"),
      why: txt(el, "TaxCategory/TaxExemptionReason"),
    })),
  };
}
