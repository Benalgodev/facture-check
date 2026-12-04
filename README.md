# facture-check

Vérificateur de factures électroniques **EN 16931**, 100 % côté navigateur.

## Problème métier

Avec la réforme de la facturation électronique, les factures rejetées par une plateforme agréée le sont le plus souvent pour des
incohérences de totaux ou de TVA, ou pour des champs obligatoires manquants. Diagnostiquer un rejet demande de relire un XML
à la main et de retrouver la règle de la norme concernée.

## Ce que fait l'outil

On dépose une facture ; l'outil :

1. affiche les données EN 16931 (en-tête, parties, lignes) ;
2. **recalcule** les totaux (BT-106 à BT-115) et la ventilation de TVA (BG-23) et les compare aux valeurs déclarées ;
3. liste chaque écart avec la **règle BR** concernée (BR-CO-10, BR-CO-14, BR-CO-15, BR-CO-17...) et les termes BT/BG touchés.

**Aucune donnée n'est envoyée à un serveur** : le fichier est lu localement par le navigateur.

Formats : UBL 2.1 (Invoice, CreditNote) disponible ; CII et Factur-X PDF prévus (voir [ROADMAP.md](ROADMAP.md)).

## Usage

```bash
npm ci
npm run dev      # serveur local
npm test         # tests vitest
npm run build    # build de production dans dist/
```

Des factures fictives sont fournies dans `fixtures/` (`facture-valide.xml`, `facture-erreurs.xml`).
Le site est publié sur GitHub Pages par l'Action `pages.yml` (activer Pages > Source : GitHub Actions).

Toutes les données d'exemple sont fictives.
