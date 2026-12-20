import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ErreurPdf, extraireXml, profil } from "../src/facturx";

// PDF fabriqués par scripts/fabriquer-pdf.py avec reportlab, factur-x et pikepdf (pas avec pdf-lib).
const pdf = (n: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", `${n}.pdf`)));
const attendu = readFileSync(join(__dirname, "fixtures", "facturx.xml"), "utf8");
const code = async (n: string) =>
  extraireXml(pdf(n)).then(
    () => "",
    (e) => (e as ErreurPdf).code,
  );

describe("extraction du XML d'un Factur-X", () => {
  it("rend, octet pour octet, le XML qui a été joint au PDF", async () => {
    const r = await extraireXml(pdf("facturx"));
    expect(r.fichier).toBe("factur-x.xml");
    expect(r.xml).toBe(attendu);
    expect(r.jointes).toEqual(["factur-x.xml"]);
  });
  it("lit aussi un PDF 1.5 aux objets compressés (flux d'objets)", async () => {
    expect((await extraireXml(pdf("facturx-flux-objets"))).xml).toBe(attendu);
  });
  it("lit le profil tel qu'il est écrit dans le XML", async () => {
    expect(profil(attendu)).toBe("urn:factur-x.eu:1p0:minimum");
    expect(profil("<a/>")).toBe("");
  });
  it("refuse sans rien deviner : PDF sans pièce jointe, autre pièce jointe, chiffré, pas un PDF", async () => {
    expect(await code("sans-piece-jointe")).toBe("sans-piece-jointe");
    expect(await code("autre-piece-jointe")).toBe("xml-absent");
    expect(await code("facturx-chiffre")).toBe("chiffre");
    await expect(extraireXml(new TextEncoder().encode("<Invoice/>"))).rejects.toMatchObject({
      code: "illisible",
    });
  });
  it("nomme les pièces jointes présentes quand aucune ne convient", async () => {
    await expect(extraireXml(pdf("autre-piece-jointe"))).rejects.toThrow(/bon-de-commande\.xml/);
  });
});
