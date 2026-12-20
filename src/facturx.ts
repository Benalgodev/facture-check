// Extraction du XML d'une facture Factur-X / ZUGFeRD : c'est une pièce jointe du PDF (PDF/A-3).
// On lit l'arbre « EmbeddedFiles » du catalogue ; on ne cherche pas le XML ailleurs et on n'en devine aucun.
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
  decodePDFRawStream,
} from "pdf-lib";

/** Noms de pièce jointe prévus par les spécifications Factur-X, ZUGFeRD et XRechnung. */
export const NOMS_CONNUS = ["factur-x.xml", "zugferd-invoice.xml", "xrechnung.xml"];

export class ErreurPdf extends Error {
  constructor(
    readonly code: "illisible" | "chiffre" | "sans-piece-jointe" | "xml-absent" | "flux",
    message: string,
  ) {
    super(message);
  }
}

export interface Extraction {
  /** Nom de la pièce jointe retenue (ex. factur-x.xml). */
  fichier: string;
  xml: string;
  /** Noms de toutes les pièces jointes du PDF. */
  jointes: string[];
}

type Joint = { nom: string; flux: PDFRawStream | undefined };

const texte = (o: unknown): string | undefined =>
  o instanceof PDFString || o instanceof PDFHexString ? o.decodeText() : undefined;

/** Parcourt l'arbre de noms (Names / Kids), avec une borne contre les arbres cycliques. */
function jointes(arbre: PDFDict, vus = new Set<PDFDict>(), out: Joint[] = []): Joint[] {
  if (vus.has(arbre) || vus.size > 1000) return out;
  vus.add(arbre);
  const paires = arbre.lookupMaybe(PDFName.of("Names"), PDFArray);
  for (let i = 0; paires && i + 1 < paires.size(); i += 2) {
    const cle = texte(paires.lookup(i));
    const spec = paires.lookupMaybe(i + 1, PDFDict);
    if (!spec) continue;
    const ef = spec.lookupMaybe(PDFName.of("EF"), PDFDict);
    const flux = ef?.lookup(PDFName.of("UF")) ?? ef?.lookup(PDFName.of("F"));
    const nom = texte(spec.lookup(PDFName.of("UF"))) ?? texte(spec.lookup(PDFName.of("F"))) ?? cle ?? "";
    out.push({ nom, flux: flux instanceof PDFRawStream ? flux : undefined });
  }
  const fils = arbre.lookupMaybe(PDFName.of("Kids"), PDFArray);
  for (let i = 0; fils && i < fils.size(); i++) {
    const f = fils.lookupMaybe(i, PDFDict);
    if (f) jointes(f, vus, out);
  }
  return out;
}

export async function extraireXml(pdf: Uint8Array): Promise<Extraction> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(pdf, { updateMetadata: false });
  } catch (e) {
    if (e instanceof Error && /encrypt/i.test(e.name + e.message))
      throw new ErreurPdf(
        "chiffre",
        "Ce PDF est chiffré : il faut un PDF non protégé pour en lire la pièce jointe.",
      );
    throw new ErreurPdf("illisible", "Ce fichier n'est pas un PDF lisible.");
  }
  const racine = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const arbre = racine?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const liste = arbre ? jointes(arbre) : [];
  if (!liste.length)
    throw new ErreurPdf(
      "sans-piece-jointe",
      "Ce PDF ne contient aucune pièce jointe : ce n'est pas une facture Factur-X.",
    );
  const noms = liste.map((j) => j.nom);
  const trouve = liste.find((j) => NOMS_CONNUS.includes(j.nom.toLowerCase()));
  if (!trouve)
    throw new ErreurPdf(
      "xml-absent",
      `Aucune pièce jointe nommée ${NOMS_CONNUS.join(", ")}. Pièces jointes présentes : ${noms.join(", ") || "(sans nom)"}.`,
    );
  if (!trouve.flux) throw new ErreurPdf("flux", `La pièce jointe ${trouve.nom} est illisible.`);
  let octets: Uint8Array;
  try {
    octets = decodePDFRawStream(trouve.flux).decode();
  } catch {
    throw new ErreurPdf("flux", `La pièce jointe ${trouve.nom} utilise un encodage que l'outil ne lit pas.`);
  }
  const xml = new TextDecoder("utf-8").decode(octets).replace(/^\uFEFF/, "");
  return { fichier: trouve.nom, xml, jointes: noms };
}

/** Identifiant de profil tel qu'écrit dans le XML (ex. urn:factur-x.eu:1p0:minimum), « » s'il n'y en a pas. */
export function profil(xml: string): string {
  const d = new DOMParser().parseFromString(xml, "text/xml");
  const id = [...d.getElementsByTagNameNS("*", "GuidelineSpecifiedDocumentContextParameter")][0];
  return [...(id?.children ?? [])].find((c) => c.localName === "ID")?.textContent?.trim() ?? "";
}
