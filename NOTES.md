# NOTES (facture-check)

## Architecture
- `src/model.ts` : modèle interne (BT/BG), `Finding` {rule, severity, message, terms}.
- `src/ubl.ts` : `parseUbl(xml)` via DOMParser, navigation par espaces de noms CBC/CAC (enfants directs uniquement).
- `src/compute.ts` : recalcul BT-131, BT-106..BT-115 et ventilation BG-23.
- `src/validate.ts` : règles BR ; `src/render.ts` : HTML du rapport (tout échappé) ; `src/main.ts` : DOM/drag-drop.
- Futurs parseurs (CII, Factur-X) : produire le même `Invoice`, le reste est réutilisé.

## Conventions
- Montants en nombre, arrondi `round2` (demi vers le haut) ; égalité au centime (`sameAmount`).
- Base TVA = lignes − remises doc + charges doc du même (catégorie, taux).
- BR-S-08/Z-08/E-08... pour les écarts de base par catégorie ; "CALC-BT-131" pour le net de ligne (pas d'id BR officiel).
- Fixtures fictives dans `fixtures/`. Aucune donnée réelle.

## Pièges
- Tests en jsdom : `import.meta.url` inutilisable, lire les fixtures par chemin relatif au projet.
- `base: "./"` dans vite.config pour GitHub Pages.
- Tests du rendu : injecter le HTML dans un `div` jsdom ; le tableau des constats n'existe que s'il y a des constats.
- Activer Pages (Source : GitHub Actions) dans les réglages du dépôt, sinon `configure-pages` échoue (encore inactif au 11/12/2026).
