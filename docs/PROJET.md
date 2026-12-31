# Soulframe — repères métier

Application locale de roleplay narratif : personnage IA stable, persona joué par l'utilisatrice, histoires longues et mémoire contrôlée.

## Architecture

- Node.js 24+, TypeScript, SQLite local (schéma et migrations dans `src/db/`).
- API HTTP et streaming : `src/server.ts` ; prompt et dialogue : `src/chat/` ; moteur local : `src/ollama/`.
- Mémoire et tests métier : `src/memory/` ; fiches : `src/character/`, `src/persona/` ; UI React/Vite : `web/src/`.
- Ollama ou moteur compatible OpenAI local. Pas de cloud requis. Version de schéma, limites exactes et paramètres : code et tests font foi.

## Invariants

- Fiches et états versionnés ; personnage archivé plutôt que supprimé. Seul le nom est obligatoire. Traits fondamentaux distincts des profils évolutifs datés.
- Histoire principale, flashbacks et univers distincts. L'horloge fictive prime : aucun souvenir ni trait futur dans le passé ; jamais de fusion automatique entre récits.
- Relation, scène, présence, environnement, agenda et état validé distincts du point de départ. Le modèle ne joue pas le persona et ne suppose pas de passé commun non établi.
- Mémoire : propositions avec sources, acceptation/correction/refus historisés ; seuls les souvenirs actifs approuvés/corrigés sont rappelables. API pending/accepted ↔ SQLite proposed/approved. Transactions, déduplication exacte immuable, preuve des dates, isolation stricte de tous les rattachements et des connaissances privées.
- Recherche FTS5 + fallback limité + embeddings BGE-M3 facultatifs. Budget de contexte borné, sans supprimer les originaux. Synthèses cumulatives validées et versionnées ; contradictions examinées sans réécrire silencieusement les faits.
- Prompt : préfixe permanent stable pour le cache, puis contexte évolutif. Ne pas ajouter un appel IA à chaque message sans nécessité. Maintenance en arrière-plan limitée ; diagnostic technique sans contenu narratif.
- Autonomie : rythme par histoire, engagements, sauts temporels et continuation sans faux message du persona ; une initiative n'est pas un événement garanti. Secondaires et connaissances individuelles avec preuves et validation.
- Téléphone : contacts du récit, fils privés isolés, notifications et lecture ; trace publique sans dévoiler le SMS. Les initiatives après saut temporel sont bornées et dédupliquées.
- Streaming : préserver les brouillons, empêcher les écritures concurrentes incohérentes, ne pas dupliquer le message après une panne. Une histoire vide peut être ouverte par le personnage sans parole artificielle du persona.

Voir [priorités](BACKLOG.md), [commandes](GUIDE_TECHNIQUE.md) et [tests](TESTS.md) uniquement selon le besoin.
