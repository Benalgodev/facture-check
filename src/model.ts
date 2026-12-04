/** Modèle interne minimal EN 16931 (identifiants BT-/BG- de la norme). */

export interface Party {
  name: string; // BT-27 / BT-44
  vatId: string; // BT-31 / BT-48
}

export interface LineCharge {
  isCharge: boolean; // true = charge (BT-141...), false = remise (BT-136...)
  amount: number;
}

export interface InvoiceLine {
  id: string; // BT-126
  name: string; // BT-153
  quantity: number; // BT-129
  netPrice: number; // BT-146
  baseQuantity: number; // BT-149 (défaut 1)
  declaredNet: number | null; // BT-131
  vatCategory: string; // BT-151
  vatRate: number | null; // BT-152
  charges: LineCharge[]; // BG-27 / BG-28
}

export interface DocCharge {
  isCharge: boolean; // BG-20 (remise) / BG-21 (charge)
  amount: number; // BT-92 / BT-99
  vatCategory: string; // BT-95 / BT-102
  vatRate: number | null; // BT-96 / BT-103
}

export interface VatBreakdown {
  category: string; // BT-118
  rate: number | null; // BT-119
  taxable: number; // BT-116
  tax: number; // BT-117
}

/** Totaux déclarés dans le document (BG-22). null = absent. */
export interface DeclaredTotals {
  lineNet: number | null; // BT-106
  allowances: number | null; // BT-107
  charges: number | null; // BT-108
  taxExclusive: number | null; // BT-109
  vatTotal: number | null; // BT-110
  taxInclusive: number | null; // BT-112
  prepaid: number | null; // BT-113
  rounding: number | null; // BT-114
  payable: number | null; // BT-115
}

export interface Invoice {
  number: string; // BT-1
  issueDate: string; // BT-2
  typeCode: string; // BT-3
  currency: string; // BT-5
  seller: Party;
  buyer: Party;
  lines: InvoiceLine[]; // BG-25
  docCharges: DocCharge[];
  vatBreakdowns: VatBreakdown[]; // BG-23
  totals: DeclaredTotals;
}

export type Severity = "error" | "warning";

export interface Finding {
  rule: string; // ex. BR-CO-10
  severity: Severity;
  message: string;
  terms?: string[]; // BT/BG concernés
}
