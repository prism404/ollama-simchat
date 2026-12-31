# Validation — Soulframe

- `npm run verify` : format, typecheck, tests Node et build web.
- `npm run db:check` : intégrité SQLite et clés étrangères ; utiliser une base temporaire pour les tests qui écrivent.
- Tests ciblés : `node --test src/memory/<fichier>.test.ts` ou `npm run test:launcher` selon la tâche.
- UI : vérifier les interactions réelles si possible, les thèmes, responsive, clavier, focus, mouvement réduit, génération lente et reprise. Préciser si moteur simulé ou réel ; ne jamais utiliser les données privées.
- Dernière référence : 140 tests réussis, format, typecheck et build ; Chromium sur base fictive : galerie compacte, recherche, modes Casting/Collection, responsive 1280/390 px. Recette Windows et qualité réelle des modèles restent à confirmer.

Les validations historiques restent dans Git. Ne conserver ici que les contrôles utiles et la dernière référence ; les détails des résultats nouveaux sont dans les commits ou la réponse de livraison.
