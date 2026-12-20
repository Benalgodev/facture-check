"""Fabrique les PDF de test de tests/fixtures avec des outils indépendants du code TypeScript
(reportlab, factur-x, pikepdf) : pip install reportlab factur-x pikepdf.
Le XML CII est fictif et minimal : ces fichiers servent à tester l'extraction, pas la validation."""
import io, pathlib
import pikepdf
from facturx import generate_from_binary
from reportlab.pdfgen import canvas

OUT = pathlib.Path(__file__).resolve().parent.parent / "tests" / "fixtures"
XML = """<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:factur-x.eu:1p0:minimum</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument><ram:ID>FA-2026-0500</ram:ID><ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100" format="102">20261217</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty><ram:Name>Atelier Lumière (fictif)</ram:Name></ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>Maison Verdier (fictif)</ram:Name></ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
"""

def base() -> bytes:
    b = io.BytesIO()
    c = canvas.Canvas(b)
    c.drawString(72, 750, "Facture FA-2026-0500 (fictive)")
    c.save()
    return b.getvalue()

OUT.mkdir(parents=True, exist_ok=True)
fx = generate_from_binary(base(), XML.encode(), flavor="factur-x", level="minimum", check_xsd=False)
(OUT / "facturx.pdf").write_bytes(fx)
with pikepdf.open(io.BytesIO(fx)) as p:  # mêmes données, objets compressés (flux d'objets + xref en flux)
    p.save(OUT / "facturx-flux-objets.pdf", object_stream_mode=pikepdf.ObjectStreamMode.generate)
    p.save(OUT / "facturx-chiffre.pdf", encryption=pikepdf.Encryption(owner="x", user="y"))
(OUT / "sans-piece-jointe.pdf").write_bytes(base())
with pikepdf.open(io.BytesIO(base())) as p:
    p.attachments["bon-de-commande.xml"] = pikepdf.AttachedFileSpec(p, b"<bon/>", mime_type="application/xml")
    p.save(OUT / "autre-piece-jointe.pdf")
(OUT / "facturx.xml").write_text(XML)
