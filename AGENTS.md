# Soulframe — règles Codex

## Lecture ciblée (économie de contexte)

- Identifier le sujet et chercher les symboles concernés avec `rg` ; lire seulement les fichiers et plages nécessaires. Ne pas scanner tout le dépôt ni charger toute la documentation par défaut.
- Ce fichier suffit pour une petite correction. Consulter uniquement la destination utile :

| Sujet | Lire si nécessaire |
| --- | --- |
| Métier, mémoire, chronologie | `docs/PROJET.md` et le module concerné |
| UI / UX | `docs/DESIGN_SYSTEM.md`, composants et CSS concernés |
| Nouvelle direction visuelle | `docs/DESIGN_WORKFLOW.md` |
| Commandes / configuration | `README.md`, `docs/GUIDE_TECHNIQUE.md` |
| Priorités / suite | `docs/BACKLOG.md` |
| Recette | `docs/TESTS.md`, tests concernés |

- Examiner les dépendances directes seulement si nécessaire ; élargir en cas de risque ou d'échec. Ne pas lire les anciennes versions Git sauf demande ou investigation précise.
- Réponses et logs courts ; éviter de répéter les sorties de commandes ou de faire des appels Figma/agents inutiles.

## Garanties

- Préserver les données, contrats métier, brouillons et isolation temporelle/individuelle. Migrations additives avec sauvegarde ; tests sur base temporaire.
- UI : tokens de `web/src/tokens.css`, composants existants, navigation libre pendant génération, accessibilité et mouvement réduit. Petites corrections directes ; nouvelle refonte après validation PO. Pas de Three.js pour l'instant.
- Ne jamais envoyer de conversations ou images privées dans des fixtures ou maquettes externes.
- Tests ciblés pendant l'édition ; `npm run verify` avant livraison de code. Signaler ce qui n'a pas été testé. Documentation seule : vérifier le texte et les liens.
- Actualiser uniquement le document concerné si une décision, un état ou un contrat change ; remplacer l'ancien texte, ne pas ajouter de journal détaillé. Livraison sur `main` selon le workflow établi.
