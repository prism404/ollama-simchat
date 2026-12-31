# Soulframe — commandes utiles

## Lancement local

Node.js 24+, moteur Ollama démarré :

```bash
npm install
npm run app
```

Web : http://127.0.0.1:5173 ; API : http://127.0.0.1:3000. Lanceur : `u` mise à jour, `r` redémarrage, `q` arrêt. Conserver `data/character-chat.db` et ses sauvegardes ; migrations au démarrage.

## Diagnostics ciblés

```bash
npm run db:check
npm run db:inspect
npm run chat:prompt -- 1 "Message de test"
npm run memory:propose -- 1
ollama ps
npm run verify
```

Remplacer 1 par l'identifiant réel. `chat:prompt` inspecte le contexte sans Ollama ; `memory:propose` prévisualise sans enregistrement. Diagnostics UI : export JSON technique local pour comparer latence, contexte, modèle et mouvement.

## Configuration facultative

- Moteur compatible OpenAI local : `SIMCHAT_LOCAL_API_URL=http://127.0.0.1:1234/v1` (par défaut ; `off` désactive la détection). Choisir le modèle dans l'interface.
- `SIMCHAT_MODEL` pour le modèle par défaut ; `SIMCHAT_SINGLE_MODEL=0` pour désactiver la politique de modèle unique.
- Mémoire sémantique : `ollama pull bge-m3`, indexation depuis Souvenirs ; `SIMCHAT_EMBEDDINGS=0` désactive embeddings ; `SIMCHAT_MEMORY_MAINTENANCE=0` désactive la maintenance de fond.

Le code, `package.json` et les tests sont la référence pour les API et les limites exactes. Ne pas relire les anciens journaux à chaque tâche.

[Documentation précédente (historique Git)](https://github.com/prism404/ollama-simchat/tree/29c751017b7bad7ad70ae02722635e12c6d39a23/docs) — uniquement pour retrouver une décision ou une preuve ancienne.
