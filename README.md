# Soulframe

Une application de roleplay narratif avec des personnages IA, pensée comme un visual novel. Crée tes personnages, incarne tes personas et construis des histoires qui évoluent au fil des conversations.

Soulframe fonctionne en local : les conversations, les fiches et les souvenirs sont conservés dans une base SQLite sur ton ordinateur.

## Fonctionnalités

- Personnages et personas personnalisables, avec personnalité évolutive.
- Histoires principales, flashbacks et univers alternatifs, avec chronologie distincte.
- Mémoire durable : propositions de souvenirs, validation, recherche et réutilisation en conversation.
- Continuité narrative, connaissances individuelles et personnages secondaires.
- Conversations avec paroles, actions, pensées et messages privés sur un smartphone intégré.
- Interface inspirée des visual novels, avec thèmes clair et sombre.

## Démarrage

Prérequis : Node.js 24+ et un moteur IA local (Ollama ou serveur compatible OpenAI, comme LM Studio).

Depuis le dossier du projet :

```bash
npm install
npm run app
```

Démarre ton moteur IA si nécessaire, puis ouvre [Soulframe](http://127.0.0.1:5173).

Le lanceur prépare la base et démarre les services. Dans son terminal, utilise `u` pour mettre à jour le projet, `r` pour redémarrer et `q` pour quitter.

Les données locales sont stockées dans `data/character-chat.db` : conserve ce fichier lors des mises à jour.

## Développement

```bash
npm run verify
```

Cette commande regroupe les vérifications de formatage, de types, les tests et la compilation web.

## Documentation

- [Vision et état du projet](docs/PROJET.md)
- [Backlog](docs/BACKLOG.md)
- [Tests et validations](docs/TESTS.md)
- [Design system](docs/DESIGN_SYSTEM.md) · [Workflow design](docs/DESIGN_WORKFLOW.md)
- [Guide technique et historique](docs/GUIDE_TECHNIQUE.md)
