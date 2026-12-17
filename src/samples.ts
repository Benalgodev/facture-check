interface PartyData {
  name: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  vat: string;
  siren: string;
}
type Line = [name: string, qty: string, unit: string, price: string, net: string, cat: string, rate: string];
interface InvoiceData {
  id: string;
  date: string;
  due: string;
  seller: PartyData;
  buyer: PartyData;
  lines: Line[];
  less: [reason: string, amount: string] | null;
  subs: [cat: string, rate: string, base: string, tax: string, why?: string][];
  vat: string;
  sum: string;
  ht: string;
  ttc: string;
  pay: string;
}

// Factures d'exemple : entreprises, numéros et montants fictifs.
const tax = (n: string, cat: string, rate: string, why?: string) => `<cac:${n}>
        <cbc:ID>${cat}</cbc:ID>
        <cbc:Percent>${rate}</cbc:Percent>${
          why
            ? `
        <cbc:TaxExemptionReason>${why}</cbc:TaxExemptionReason>`
            : ""
        }
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:${n}>`;
const eur = (n: string, v: string) => `<cbc:${n} currencyID="EUR">${v}</cbc:${n}>`;
const party = (role: string, p: PartyData) => `
  <cac:${role}>
    <cac:Party>
      <cac:PostalAddress>
        <cbc:StreetName>${p.street}</cbc:StreetName>
        <cbc:CityName>${p.city}</cbc:CityName>
        <cbc:PostalZone>${p.zip}</cbc:PostalZone>${
          p.country
            ? `
        <cac:Country><cbc:IdentificationCode>${p.country}</cbc:IdentificationCode></cac:Country>`
            : ""
        }
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${p.vat}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${p.name}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="0002">${p.siren}</cbc:CompanyID>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:${role}>`;
const ubl = (f: InvoiceData) => `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017</cbc:CustomizationID>
  <cbc:ID>${f.id}</cbc:ID>
  <cbc:IssueDate>${f.date}</cbc:IssueDate>${
    f.due
      ? `
  <cbc:DueDate>${f.due}</cbc:DueDate>`
      : ""
  }
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>${party("AccountingSupplierParty", f.seller)}${party("AccountingCustomerParty", f.buyer)}${
    f.less
      ? `
  <cac:AllowanceCharge>
    <cbc:ChargeIndicator>false</cbc:ChargeIndicator>
    <cbc:AllowanceChargeReason>${f.less[0]}</cbc:AllowanceChargeReason>
    ${eur("Amount", f.less[1])}
    ${tax("TaxCategory", "S", "20")}
  </cac:AllowanceCharge>`
      : ""
  }
  <cac:TaxTotal>
    ${eur("TaxAmount", f.vat)}${f.subs
      .map(
        ([c, r, b, t, w]) => `
    <cac:TaxSubtotal>
      ${eur("TaxableAmount", b)}
      ${eur("TaxAmount", t)}
      ${tax("TaxCategory", c, r, w)}
    </cac:TaxSubtotal>`,
      )
      .join("")}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    ${eur("LineExtensionAmount", f.sum)}
    ${eur("TaxExclusiveAmount", f.ht)}
    ${eur("TaxInclusiveAmount", f.ttc)}${
      f.less
        ? `
    ${eur("AllowanceTotalAmount", f.less[1])}`
        : ""
    }
    ${eur("PayableAmount", f.pay)}
  </cac:LegalMonetaryTotal>${f.lines
    .map(
      ([n, q, u, p, net, c, r], i) => `
  <cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${u}">${q}</cbc:InvoicedQuantity>
    ${eur("LineExtensionAmount", net)}
    <cac:Item>
      <cbc:Name>${n}</cbc:Name>
      ${tax("ClassifiedTaxCategory", c, r)}
    </cac:Item>
    <cac:Price>${eur("PriceAmount", p)}</cac:Price>
  </cac:InvoiceLine>`,
    )
    .join("")}
</Invoice>
`;
const seller = {
  name: "Menuiserie Fictive Valombre",
  street: "12 rue des Copeaux",
  zip: "44000",
  city: "Nantes",
  country: "FR",
  vat: "FR00123456789",
  siren: "123456789",
};
const buyer = {
  name: "Hôtel Imaginaire des Quais",
  street: "3 quai de l'Exemple",
  zip: "33000",
  city: "Bordeaux",
  country: "FR",
  vat: "FR00987654321",
  siren: "987654321",
};
const lines: Line[] = [
  ["Porte en chêne massif", "4", "H87", "689.90", "2759.60", "S", "20"],
  ["Poignée laiton", "37", "H87", "3.33", "123.21", "S", "20"],
  ["Pose en rénovation", "12", "HUR", "48.35", "580.20", "S", "10"],
  ["Dépose sous-traitée", "1", "C62", "1450.00", "1450.00", "AE", "0"],
];
const good: InvoiceData = {
  id: "FA-2026-0418",
  date: "2026-12-14",
  due: "2027-01-13",
  seller,
  buyer,
  lines,
  less: ["Remise commerciale", "144.14"],
  vat: "605.75",
  subs: [
    ["S", "20", "2738.67", "547.73"],
    ["S", "10", "580.20", "58.02"],
    ["AE", "0", "1450.00", "0.00", "Autoliquidation"],
  ],
  sum: "4913.01",
  ht: "4768.87",
  ttc: "5374.62",
  pay: "5374.62",
};
export const SAMPLES: Record<"piege" | "auto" | "ok", string> = {
  piege: ubl({
    ...good,
    buyer: { ...buyer, country: "" },
    lines: lines.map((l, i) => (i < 2 ? [l[0], l[1], "PCE", l[3], l[4], l[5], l[6]] : l)),
    vat: "634.58",
    subs: [
      ["S", "20", "2882.81", "576.56"],
      ["S", "10", "580.20", "58.02"],
      ["AE", "0", "1450.00", "0.00"],
    ],
    ttc: "5403.46",
    pay: "5403.456",
  }),
  auto: ubl({
    ...good,
    id: "FA-2026-0419",
    less: null,
    lines: [
      ["Gros œuvre sous-traité", "1", "C62", "8200.00", "8200.00", "AE", "20"],
      ["Évacuation des gravats", "6", "HUR", "55.00", "330.00", "S", "20"],
    ],
    vat: "1706.00",
    subs: [
      ["AE", "20", "8200.00", "1640.00", "Autoliquidation"],
      ["S", "20", "330.00", "66.00"],
    ],
    sum: "8530.00",
    ht: "8530.00",
    ttc: "10236.00",
    pay: "10236.00",
  }),
  ok: ubl(good),
};
