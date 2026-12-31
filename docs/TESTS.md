# Validation — Soulframe

- `npm run verify` : format, typecheck, tests Node et build web.
- `npm run db:check` : intégrité SQLite et clés étrangères ; utiliser une base temporaire pour les tests qui écrivent.
- Tests ciblés : `node --test src/memory/<fichier>.test.ts` ou `npm run test:launcher` selon la tâche.
- UI : vérifier les interactions réelles si possible, les thèmes, responsive, clavier, focus, mouvement réduit, génération lente et reprise. Préciser si moteur simulé ou réel ; ne jamais utiliser les données privées.
- Dernière référence : 145 tests, format, typecheck et build ; SMS sur API et moteur simulé : fiche longue, canal privé, premier échange sans dialogue, historique compact et diagnostic dédié. Recette Windows et qualité réelle des modèles restent à confirmer. Avant : Chromium sur base fictive, galerie compacte et responsive 1280/390 px.

Les validations historiques restent dans Git. Ne conserver ici que les contrôles utiles et la dernière référence ; les détails des résultats nouveaux sont dans les commits ou la réponse de livraison.
