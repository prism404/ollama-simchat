# Validation — Soulframe

- `npm run verify` : format, typecheck, tests Node et build web.
- `npm run db:check` : intégrité SQLite et clés étrangères ; utiliser une base temporaire pour les tests qui écrivent.
- Tests ciblés : `node --test src/memory/<fichier>.test.ts` ou `npm run test:launcher` selon la tâche.
- UI : vérifier les interactions réelles si possible, les thèmes, responsive, clavier, focus, mouvement réduit, génération lente et reprise. Préciser si moteur simulé ou réel ; ne jamais utiliser les données privées.
- Dernière référence : 151 tests, format, typecheck et build ; Chromium à 1440, 1280 et 390 px : portraits anonymes, bandeaux jointifs, pagination 53 opérations / 6 pages, redimensionnement de la rédaction. Moteur simulé : continuité SMS/dialogue, rappel privé, arrivée et rôles, reprise sans doublon. Performances et qualité IA réelles Windows à confirmer.

Les validations historiques restent dans Git. Ne conserver ici que les contrôles utiles et la dernière référence ; les détails des résultats nouveaux sont dans les commits ou la réponse de livraison.

- Traces SMS à droite : `npm run verify` (147 tests) ; contrôle CSS dans Chromium sur contenu fictif, 1440 et 390 px, thèmes clair et sombre, narration ordinaire toujours centrée.
