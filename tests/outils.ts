import { SAMPLES } from "../src/samples";

export const parse = (xml: string) => new DOMParser().parseFromString(xml, "text/xml");

/** Variantes abîmées de la facture conforme : toujours les mêmes, grâce à un tirage à graine fixe. */
export function variantes(n = 40): string[] {
  let graine = 20261217;
  const tirage = (max: number) => (graine = (graine * 48271) % 2147483647) % max;
  return Array.from({ length: n }, () => {
    let xml = SAMPLES.ok;
    for (let i = 0; i < 2; i++) {
      const champs = [...xml.matchAll(/<(cbc:\w+)([^<>]*)>([^<>]+)<\/\1>/g)];
      const c = champs[tirage(champs.length)];
      const valeurs = ["", "1.234", "0", "7", "XX"];
      // Un montant illisible arrête le moteur de référence : on n'y met que des nombres.
      const choix = /Amount|Percent|Quantity/.test(c[1]) ? valeurs.slice(1, 4) : valeurs;
      const neuf = `<${c[1]}${c[2]}>${choix[tirage(choix.length)]}</${c[1]}>`;
      xml = xml.slice(0, c.index) + neuf + xml.slice(c.index + c[0].length);
    }
    return xml;
  });
}
