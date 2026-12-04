# Feuille de route

- [x] Socle : Vite + TypeScript + vitest, CI, publication GitHub Pages
- [x] Modèle EN 16931 minimal et parseur UBL 2.1 (Invoice, CreditNote)
- [x] Recalcul des totaux et de la ventilation TVA, règles BR-CO-10 à 17 et obligatoires BR-02 à BR-16
- [ ] Glisser-déposer et rapport HTML (livré en version de base) : ajouter les tests du rendu
- [ ] Parseur CII (UN/CEFACT CrossIndustryInvoice) vers le même modèle
- [ ] Factur-X : extraction du XML embarqué dans le PDF/A-3 (pdf.js ou lecture bas niveau)
- [ ] Règles TVA par catégorie : BR-S-*, BR-Z-*, BR-E-*, BR-AE-* (motif d'exonération, identifiants TVA)
- [ ] Contrôles de format : devise ISO 4217, dates, codes unité, identifiants TVA
- [ ] Export du rapport (JSON et impression PDF)
- [ ] Mode sombre, accessibilité clavier et lecteurs d'écran
- [ ] Jeu de factures fictives étendu (remises, charges, avoirs, multi-taux) et tests associés
