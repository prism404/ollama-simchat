# Simchat — règles de contribution

- Lire `docs/PROJET.md` pour le périmètre et `docs/DESIGN_SYSTEM.md` pour toute évolution visuelle. Respecter les décisions validées par l'utilisatrice.
- Pour la refonte, lire `docs/DESIGN_WORKFLOW.md` : présenter la phase, la recommandation et l'arbitrage attendu ; ne pas intégrer une nouvelle maquette sans approbation explicite de la version finale.
- Pour le frontend, préférer les tokens de `web/src/tokens.css`, les composants réutilisables et les petits changements vérifiables. Ne pas ajouter de couche de styles contradictoire.
- Privilégier la lecture, les en-têtes compacts, les formulaires par rubriques, les icônes accessibles avec infobulles et les toasts temporaires. Préserver la navigation pendant les générations.
- Préserver les données, contrats métier et chronologie ; ne jamais utiliser les conversations réelles dans des fixtures ou maquettes externes.
- Tester les interactions et, si possible, le rendu dans un navigateur réel. Exécuter `npm run verify` et signaler les limites des contrôles. Mettre à jour `docs/BACKLOG.md` et `docs/TESTS.md`.
