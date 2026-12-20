# NOTES (facture-check)

## Architecture
- `src/engine.ts` : exécute `rules-ubl.json` (Schematron officiel compilé) avec fontoxpath ; renvoie `failures` (id, nœud) et `fired`.
- `src/ubl.ts` : lecture par noms locaux, montants en centimes `BigInt`, insertion d'éléments en gardant l'indentation.
- `src/repair.ts` : `CAUSES` (ordre = ordre de réparation) : règles → cause en français → `fix`. `can` = réparable seul, `ask` = question.
- `src/facturx.ts` : extrait le XML joint à un PDF (pdf-lib, arbre EmbeddedFiles) ; noms acceptés : factur-x.xml, zugferd-invoice.xml, xrechnung.xml ; erreurs typées `ErreurPdf`.
- `src/app.js` : interface et scène 3D (CSS 3D, sans bibliothèque). `src/samples.ts` : factures fictives.
- `scripts/` : compilation des règles, export des factures de test, verdicts SaxonC.

## Conventions
- Ne jamais réécrire une règle officielle ; ne jamais inventer une donnée absente : la demander.
- Après chaque réparation, tout est revalidé. Une cause non reconnue s'affiche « À corriger à la source » avec le message officiel.
- Thème clair uniquement : jaune, blanc, rose, bleu, encre #1c1a75, rouge #e0142f réservé aux erreurs.
- Si `samples.ts` ou `tests/outils.ts` change : régénérer `tests/verdicts-saxon.json` (voir scripts/reference.py).

- PDF de test : `scripts/fabriquer-pdf.py` (reportlab, factur-x, pikepdf) → `tests/fixtures/`. Ne pas les fabriquer avec pdf-lib (test circulaire).

## Pièges
- Schematron : dans un « pattern », un nœud ne relève que de la première règle qui le vise.
- Le moteur lève une erreur sur un montant non numérique (comme SaxonC) : l'interface affiche « Facture illisible ».
- `#fils` et `.fil` doivent garder `transform-style: preserve-3d`, sinon les fils s'aplatissent.
- Règles 1.3.17 : BR-CO-25 (échéance) n'est pas dans ce Schematron UBL.
- `base: "./"` pour GitHub Pages. Si deploy-pages dit « No artifacts named github-pages », relancer le run.
