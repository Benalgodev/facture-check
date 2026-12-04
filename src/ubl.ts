import type { DeclaredTotals, DocCharge, Invoice, InvoiceLine, LineCharge, Party, VatBreakdown } from "./model";

const CBC = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2";
const CAC = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2";

export class ParseError extends Error {}

function kids(el: Element | null, ns: string, local: string): Element[] {
  if (!el) return [];
  return Array.from(el.children).filter((c) => c.namespaceURI === ns && c.localName === local);
}
const cac = (el: Element | null, l: string) => kids(el, CAC, l)[0] ?? null;
function cbc(el: Element | null, l: string): string {
  return kids(el, CBC, l)[0]?.textContent?.trim() ?? "";
}
function num(el: Element | null, l: string): number | null {
  const t = cbc(el, l);
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function path(el: Element | null, ...names: string[]): Element | null {
  let cur = el;
  for (const n of names) cur = cac(cur, n);
  return cur;
}

function party(root: Element, wrapper: string): Party {
  const p = path(root, wrapper, "Party");
  const name =
    cbc(path(p, "PartyLegalEntity"), "RegistrationName") || cbc(path(p, "PartyName"), "Name");
  const vatId = cbc(path(p, "PartyTaxScheme"), "CompanyID");
  return { name, vatId };
}

function taxCategory(el: Element | null): { cat: string; rate: number | null } {
  return { cat: cbc(el, "ID"), rate: num(el, "Percent") };
}

/** Analyse un document UBL 2.1 (Invoice ou CreditNote) vers le modèle interne. */
export function parseUbl(xml: string): Invoice {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new ParseError("XML mal formé : le fichier ne peut pas être lu.");
  }
  const root = doc.documentElement;
  const isCredit = root.localName === "CreditNote";
  if (!isCredit && root.localName !== "Invoice") {
    throw new ParseError(`Élément racine inattendu « ${root.localName} » (UBL Invoice ou CreditNote attendu).`);
  }

  const lines: InvoiceLine[] = kids(root, CAC, isCredit ? "CreditNoteLine" : "InvoiceLine").map((l) => {
    const price = cac(l, "Price");
    const cat = taxCategory(path(l, "Item", "ClassifiedTaxCategory"));
    const charges: LineCharge[] = kids(l, CAC, "AllowanceCharge").map((a) => ({
      isCharge: cbc(a, "ChargeIndicator") === "true",
      amount: num(a, "Amount") ?? 0,
    }));
    return {
      id: cbc(l, "ID"),
      name: cbc(cac(l, "Item"), "Name"),
      quantity: num(l, isCredit ? "CreditedQuantity" : "InvoicedQuantity") ?? 0,
      netPrice: num(price, "PriceAmount") ?? 0,
      baseQuantity: num(price, "BaseQuantity") ?? 1,
      declaredNet: num(l, "LineExtensionAmount"),
      vatCategory: cat.cat,
      vatRate: cat.rate,
      charges,
    };
  });

  const docCharges: DocCharge[] = kids(root, CAC, "AllowanceCharge").map((a) => {
    const c = taxCategory(cac(a, "TaxCategory"));
    return {
      isCharge: cbc(a, "ChargeIndicator") === "true",
      amount: num(a, "Amount") ?? 0,
      vatCategory: c.cat,
      vatRate: c.rate,
    };
  });

  const currency = cbc(root, "DocumentCurrencyCode");
  const taxTotals = kids(root, CAC, "TaxTotal");
  const mainTax =
    taxTotals.find((t) => kids(t, CBC, "TaxAmount")[0]?.getAttribute("currencyID") === currency) ?? taxTotals[0] ?? null;
  const vatBreakdowns: VatBreakdown[] = kids(mainTax, CAC, "TaxSubtotal").map((s) => {
    const c = taxCategory(cac(s, "TaxCategory"));
    return { category: c.cat, rate: c.rate, taxable: num(s, "TaxableAmount") ?? 0, tax: num(s, "TaxAmount") ?? 0 };
  });

  const m = cac(root, "LegalMonetaryTotal");
  const totals: DeclaredTotals = {
    lineNet: num(m, "LineExtensionAmount"),
    allowances: num(m, "AllowanceTotalAmount"),
    charges: num(m, "ChargeTotalAmount"),
    taxExclusive: num(m, "TaxExclusiveAmount"),
    vatTotal: num(mainTax, "TaxAmount"),
    taxInclusive: num(m, "TaxInclusiveAmount"),
    prepaid: num(m, "PrepaidAmount"),
    rounding: num(m, "PayableRoundingAmount"),
    payable: num(m, "PayableAmount"),
  };

  return {
    number: cbc(root, "ID"),
    issueDate: cbc(root, "IssueDate"),
    typeCode: cbc(root, isCredit ? "CreditNoteTypeCode" : "InvoiceTypeCode"),
    currency,
    seller: party(root, "AccountingSupplierParty"),
    buyer: party(root, "AccountingCustomerParty"),
    lines,
    docCharges,
    vatBreakdowns,
    totals,
  };
}
