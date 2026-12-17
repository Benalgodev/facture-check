# facture-check

[![CI](https://github.com/Benalgodev/facture-check/actions/workflows/ci.yml/badge.svg)](https://github.com/Benalgodev/facture-check/actions)

**Pourquoi cette facture serait rejetée, et le fichier réparé.** → [Ouvrir l'outil](https://benalgodev.github.io/facture-check/)

[![La facture, ses données et les règles officielles, reliées par les erreurs](public/capture.png)](https://benalgodev.github.io/facture-check/)

## Le problème

Une plateforme agréée refuse une facture avec un code comme `BR-S-08`. Il faut alors relire un XML à la main, retrouver la règle, comprendre l'erreur, corriger, renvoyer. À partir du 1er septembre 2027, les PME et TPE devront elles aussi émettre leurs factures en électronique.

## Ce que fait l'outil

1. **Montre** : la facture s'ouvre en trois feuilles (document, données, règles) ; un fil relie chaque erreur à la règle violée.
2. **Explique** : les erreurs sont regroupées par cause, en français.
3. **Répare** ce qui se calcule : totaux, TVA, arrondis, codes d'unité. Ce qui manque est demandé, jamais inventé.
4. **Rend** le XML corrigé, avec les lignes modifiées. Le reste du fichier est intact.

Tout se passe dans le navigateur : la facture n'est envoyée nulle part.

## Comment ça marche

```
Schematron officiel ──▶ scripts/compile-rules.mjs ──▶ rules-ubl.json (981 règles)
                                                          │
facture UBL ──▶ engine.ts (XPath 3.1) ──▶ repair.ts ──▶ XML corrigé ──▶ engine.ts ──▶ conforme ?
```

- Les règles EN 16931 ne sont pas réécrites : `engine.ts` exécute les assertions publiées par la Commission européenne.
- Le verdict est comparé à celui de **SaxonC**, moteur de référence, sur 43 factures dont 37 fautives (`tests/verdicts-saxon.json`, reproductible avec `scripts/reference.py`).
- Les montants sont des entiers en centimes (`BigInt`), sans erreur de virgule flottante.
- Après réparation, la facture piégée est identique à l'octet près à la facture conforme (hors déclaration d'en-tête) : c'est un test.

## Limites

- UBL 2.1 seulement (factures et avoirs). CII et Factur-X sont dans la [feuille de route](ROADMAP.md).
- Les règles propres à la réforme française ne sont pas incluses : « conforme » veut dire conforme à la norme européenne.
- Les totaux sont recalculés à partir des montants de ligne, supposés justes.

## Développer

```bash
npm ci
npm run dev
npm test
npm run build
```

Mettre à jour les règles : `npm run regles -- EN16931-UBL-validation-preprocessed.sch src/rules-ubl.json`, puis régénérer les verdicts de référence.

## Licences

Entreprises, numéros et montants d'exemple fictifs. `src/rules-ubl.json` est dérivé des [règles EN 16931](https://github.com/ConnectingEurope/eInvoicing-EN16931) (CEN, Commission européenne), sous licence EUPL 1.2. FontoXPath : MIT. Polices Archivo et DM Mono : OFL 1.1.
