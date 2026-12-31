# Guide technique et historique

> Archive de l’ancien README. Elle conserve les détails des étapes de développement ; certaines instructions historiques peuvent ne plus être à jour. Pour démarrer, consulte le [README actuel](../README.md).

# Local Character Chat — memory core

## Suivi du projet

- [Fiche projet](PROJET.md)
- [Backlog et tâches](BACKLOG.md)
- [Journal des tests et validations](TESTS.md)

This repository currently contains the first database foundation for a private,
local character chat application. It uses Node.js 24 and SQLite with no external
runtime dependencies.

## What is already modelled

- several personas, characters and independent stories;
- versioned permanent character profiles;
- dynamic character and relationship state per story;
- immutable messages and versioned scene state;
- events, promises, plans and hidden character intentions;
- proposed/approved/corrected/rejected memories with message sources;
- local embedding storage and French/English full-text search;
- append-only conversation, weekly and consolidated summaries;
- contradiction reports and weekly update audit runs.

The database is designed so that AI-generated proposals never become trusted
facts before review. Old summaries remain available after a new version is
created.

The permanent core and dynamic state are deliberately separate:

- `character_core_versions` contains identity, values, deep traits, voice and
  boundaries. A proposed change only becomes active after approval.
- `character_state_versions` contains mood, current goals, beliefs, relationship
  state, learned lessons and behavioural adjustments for one story.
- the `current_character_core` and `current_character_state` views expose the
  latest approved versions without deleting any prior version.

## Requirements on Windows

Install Node.js 24 or newer, then open PowerShell in this project folder.

## Initialize and inspect the database

```powershell
npm run db:init
npm run db:check
npm run db:inspect
```

The database file is created at `data/character-chat.db`.

To add disposable example data:

```powershell
npm run db:seed-demo
npm run db:inspect
```

Do not run the demo seed repeatedly; it intentionally creates a new example on
each execution.

## Open it visually

The easiest option is **DB Browser for SQLite**:

1. Install DB Browser for SQLite from its official website.
2. Choose **Open Database**.
3. Select `data/character-chat.db`.
4. Use **Database Structure** to inspect tables.
5. Use **Browse Data** to inspect rows.
6. Use **Execute SQL** for queries.

Useful queries:

```sql
-- Memories waiting for your decision
SELECT id, title, content, importance, confidence
FROM memory_items
WHERE review_status = 'proposed'
ORDER BY importance DESC, created_at DESC;

-- Current unresolved contradictions
SELECT id, category, severity, description, suggested_resolution
FROM contradiction_reports
WHERE status = 'open'
ORDER BY severity DESC, detected_at DESC;

-- Latest summary versions without deleting history
SELECT story_id, summary_type, version_number, review_status, content, created_at
FROM summary_versions
ORDER BY story_id, summary_type, version_number DESC;

-- The permanent profile currently allowed into the prompt
SELECT * FROM current_character_core;

-- Dynamic state currently allowed into the prompt
SELECT * FROM current_character_state;

-- Events and promises that still need continuity
SELECT title, thread_type, status, visibility, due_story_datetime
FROM story_threads
WHERE status IN ('open', 'announced', 'in_progress')
ORDER BY importance DESC, created_at;
```

## Planned application layers

1. Local API in TypeScript to read/write the database.
2. Ollama chat adapter using `http://localhost:11434`.
3. Memory extraction that creates reviewable proposals.
4. Hybrid retrieval: SQLite FTS plus BGE-M3 embeddings.
5. Weekly append-only synthesis and contradiction detection.
6. React web interface for character creation, chat and memory review.

For the first model benchmark, start with `qwen3.5:9b` and compare it with
`gemma4:e4b` using the same French/mixed-language scenes. BGE-M3 is reserved for
embeddings; it is not the dialogue model.

## Memory review workflow

Run `npm run db:init` once after pulling these changes, before starting the API.
It applies the version 2 migration in a transaction and preserves existing data.
Running it again is safe. Do not delete or recreate your database.

Start the API with `npm start`. Ollama must be running with the configured
`OLLAMA_MODEL` for extraction. The existing `npm run memory:propose -- 1` command
remains a read-only preview.

The API uses these statuses (with their existing SQLite equivalents): `pending`
(`proposed`), `accepted` (`approved`), `corrected`, `rejected`, `superseded`.

```sh
# Extract and persist proposals with their source messages.
curl -X POST http://127.0.0.1:3000/api/conversations/1/memories/propose

# List pending proposals, including scores, source excerpts and review history.
curl 'http://127.0.0.1:3000/api/conversations/1/memories?status=pending'

# Omit the filter to include reviewed proposals and their history.
curl http://127.0.0.1:3000/api/conversations/1/memories

# Replace 42 with a returned memory ID; review each pending proposal only once.
curl -X POST http://127.0.0.1:3000/api/memories/42/review \
  -H 'Content-Type: application/json' -d '{"decision":"accept"}'

curl -X POST http://127.0.0.1:3000/api/memories/43/review \
  -H 'Content-Type: application/json' \
  -d '{"decision":"reject","reason":"Souvenir non pertinent"}'

curl -X POST http://127.0.0.1:3000/api/memories/44/review \
  -H 'Content-Type: application/json' \
  -d '{"decision":"correct","title":"Préférence pour les lieux calmes","content":"Le persona déteste les lieux très bruyants et souhaite privilégier les lieux calmes.","reason":"Reformulation plus fidèle"}'
```

A correction validates the corrected text. Each decision records the original
and resulting title/content, reason and timestamp in `memory_reviews`, in the
same transaction as the memory update. Reviewed proposals return HTTP 409 if
reviewed again. Invalid input returns 400, missing resources 404, and extraction
failures 502 without persisting partial proposals.

Extraction returns `memories` (new rows), `existing` (identical proposals already
stored), `createdCount`, `duplicateCount`, `model` and `totalDurationMs`. It returns
201 when rows were created, otherwise 200. Identity includes the conversation,
character/persona/relationship, type, scope, title, content, event date and sorted
source IDs; changing confidence, importance, emotional weight or keywords alone
does not create another identical proposal. The immutable fingerprint survives
correction and rejection. This is exact deduplication, not semantic similarity.

Only active accepted/corrected memories are eligible for context use.
The conversation endpoint retrieves relevant memories locally with hybrid FTS and
semantic search when embeddings are available.

### Optional semantic memory (BGE-M3)

Run `ollama pull bge-m3` once. In the app, open a conversation's Souvenirs panel
and click **Indexer les souvenirs** (up to 24 per batch; repeat as needed).
Repeat after approving or correcting memories. Vectors are cached in SQLite,
and only fresh vectors for active, approved/corrected memories within the current
context are searched. Lexical search and fallback still work without the model,
when indexing is incomplete, or when the embedding request fails. Set
`SIMCHAT_EMBEDDINGS=0` to disable semantic retrieval. The `chat:prompt` CLI
remains an offline lexical preview. No schema migration is required.

The chat toolbar supports `"speech"`, `*action*`, `(private thought)`, and
`**phone message**`; `**[à: Name] message**` identifies another recipient.
Private persona thoughts and SMS to other recipients remain in the original
history but are omitted from new model chat, memory and summary inputs.
Previously saved memories and summaries are not retroactively rewritten.

### Character autonomy (V1)

In **Histoire et continuité → Autonomie du personnage**, select the pace (Discret,
Naturel, Entreprenant), optionally establish fictional date/time, and manage
open projects/commitments. The default is Naturel. Each normal reply can include
a locally chosen initiative hint (after at least four character replies, or two
in Entreprenant mode); the model may ignore it if inappropriate. No extra chat
generation occurs. The continuation icon next to Envoyer requests one character
message without creating a persona message. Open commitments persist outside the
recent messages; up to four are included per prompt, with priority for due ones.
Accepted or corrected character promises/events can be explicitly tracked in the
memory panel. The fictional clock and project completion are manual for now.
No background scheduling or automatic state changes, no schema migration.

### Agenda narratif et sauts temporels

Dans **Histoire et continuité → Autonomie du personnage**, l'agenda regroupe les engagements ouverts. Chaque repère peut être modifié, daté, associé à un lieu et à des participants (simples noms pour l'instant). Les souvenirs validés de type événement/promesse avec une source du personnage sont proposés dans cette section ; la joueuse confirme ceux qui sont encore ouverts. Une échéance locale complète déjà validée est conservée, sans compléter une date partielle.

Les échéances atteintes et celles des prochaines 24 heures fictives sont prioritaires dans le prompt (maximum quatre projets). Une date atteinte ne clôture pas un engagement. Le temps réel du PC ne fait pas avancer l'histoire.

Après avoir défini l'horloge fictive, **Avancer dans le temps** permet un saut de 1 h à 30 jours. Si des engagements traversent l'intervalle, ils sont listés et doivent être confirmés ; ils restent ouverts. Le saut ajoute un repère de narration dans les messages et modifie l'horloge dans une même transaction. Aucun dialogue du persona ni événement intermédiaire non établi n'est inventé. Un repère de transition facultatif permet à la joueuse de préciser ce qui s'est passé. Aucun appel Ollama supplémentaire, aucune migration.

### Chronologie narrative (v12, préparation des flashbacks)

Définir l'horloge initiale lors de la création d'une histoire ou dans
**Histoire et continuité → Autonomie du personnage**, puis avancer dans le temps.
La date établie apparaît dans le header du chat. La chronologie affiche les 50 derniers
repères, dans l'ordre narratif. L'horloge déjà établie ne peut pas être reculée
ou effacée : un flashback nécessitera sa propre conversation et son contexte.
La migration v12 conserve l'horloge existante et sauvegarde la base avant toute
modification. Les nouveaux messages reçoivent une date fictive distincte de
la date réelle d'envoi ; une correction conserve la date de sa source.
Les anciens messages non datés ne sont pas antidatés. Dans Souvenirs, la date
« Connu depuis » est la dernière date narrative des sources, si toutes sont
datées. Elle est distincte de la date de l'événement (une promesse peut être
connue avant son échéance). La recherche FTS, le fallback et les embeddings
excluent les souvenirs dont une source datée est postérieure à l'horloge.
Les souvenirs historiques non datés restent disponibles dans le présent ; ils
devront être exclus des flashbacks tant que leur époque n'est pas établie.
### Flashbacks jouables (v13)

Dans **Histoire et continuité → Flashbacks**, crée une scène datée avant le
début de l’histoire principale. Renseigne uniquement les faits et la personnalité
de cette époque. Chaque flashback a ses propres messages, relation, scène,
agenda, résumés et personnages secondaires. Les fiches actuelles et les
souvenirs des scènes futures ne sont pas injectés dans son prompt.
Depuis un flashback existant, **Histoire et continuité → Flashbacks → Modifier le flashback**
permet de corriger son titre, son contexte initial et ses profils d'époque.
Le point de départ est versionné ; les messages, souvenirs et la scène courante
déjà jouée sont conservés. La date de départ reste modifiable uniquement avant
les premiers échanges, souvenirs ou événements.
Le retour au présent ne modifie pas son horloge. Les souvenirs datés et validés
du flashback peuvent être proposés au présent individuellement, avec leurs
sources d’origine, puis validés dans l’onglet Souvenirs du présent.
Les flashbacks antérieurs d'une même histoire partagent automatiquement leurs
souvenirs approuvés ou corrigés, quand toutes les sources sont strictement
antérieures à l'horloge de la scène ouverte. Un souvenir provenant d'une
scène qui commence à la même date ou plus tard reste exclu, même si sa date
d'événement est ancienne. Les fiches, résumés, relations et agendas restent
indépendants. Les souvenirs hérités sont consultables dans le panneau Flashbacks
et recherchés par FTS, fallback et embeddings sous le même budget de contexte.
Les invalidations et corrections des sources s'appliquent immédiatement ;
aucune copie et aucun appel supplémentaire à Ollama ne sont nécessaires.

### Personnalité temporelle (v14)

Dans la fiche du personnage, rubrique **Sa personnalité**, distingue la nature
fondamentale (explicitement valable à toutes les époques), le profil évolutif
sans date et jusqu'à 30 périodes datées. Chaque période contient l'ensemble des
traits évolutifs de cette époque. À horloge définie, la dernière période dont
la date est atteinte remplace la précédente ; avant la première période, seul
le socle s'applique. Sans horloge ou sans période datée dans le présent, le
profil sans date reste disponible. Les anciennes fiches ne sont pas classées
automatiquement. Les oppositions entre le socle et chaque période sont refusées
à l'enregistrement. Les anciennes versions de fiche sont conservées.

À la création d'un flashback, le choix « Utiliser le socle et les périodes »
enregistre un instantané des périodes antérieures au présent et sélectionne
celle correspondant à l'horloge du flashback. Le profil sans date n'est jamais
importé ; une époque non couverte ne reçoit que le socle. Le saut temporel suit
l'instantané et la fiche actuelle ne peut pas le modifier. Les flashbacks
existants et ceux créés en mode manuel gardent leur personnalité propre.
Le prompt ne reçoit que le socle et les traits actifs (dans le bloc évolutif),
pas les versions futures ou passées. Aucun appel IA supplémentaire.

Les contradictions sont également recherchées entre une scène et les souvenirs
validés des scènes antérieures accessibles à sa date. Le rapport distingue
date d'acquisition et date d'événement ; un changement de situation peut être
une évolution. Les souvenirs hérités sont en lecture seule dans la scène
ouverte : pour en écarter un, il faut revenir à sa scène d'origine.
Le bilan de flashback permet de sélectionner jusqu'à 50 souvenirs validés et
de les proposer au présent en une seule transaction. Chaque proposition reste
à valider ; un lot invalide est annulé intégralement, et les répétitions ne
créent pas de doublons. Le récapitulatif narratif versionné reste accessible
dans Histoire et continuité.
Historical rows remain unchanged; those with message sources can be listed via
their source conversations. Historical reviews have null titles when these were
not originally recorded.

Run `npm run test:memory` for automated date and workflow checks. Workflow tests
use a disposable database and simulated extraction, exercising the actual HTTP
routes without requiring Ollama or modifying your database. Manual extraction
with the first request above verifies your real Ollama connection.


## Relevant memory retrieval v1

`POST /api/conversations/:conversationId/messages` now includes a bounded
`SOUVENIRS VALIDÉS PERTINENTS` section in the system prompt. Only SQLite statuses
`approved`/`corrected` with lifecycle `active` are eligible. Corrected memories
use the corrected title/content. No review metadata, raw sources or technical
scores are sent to the model. The stateless `/api/chat` endpoints are unchanged.

Isolation is strict: the scope's required ID must match the current character,
story, relationship or persona, and **every additional non-null attachment must
also match**. A missing current relationship cannot match relationship memories.
This v1 prioritizes avoiding leaks between stories and characters; persona
memories tied to a different story are excluded even for the same persona.
Truly unattached global/persona memories still require their principal scope ID.
Broader cross-story persona memory sharing can be reconsidered later.

SQLite FTS5 searches title/content/keywords using safely quoted Unicode terms
combined with **OR**. Common French/English words are removed; at most 24 distinct
terms are used. The existing Unicode tokenizer handles accent-insensitive
matching. Lexical matches are ordered by BM25 (title weight 3, content 1,
keywords 2), then importance descending, absolute emotional weight descending,
and ID ascending. Up to two active validated relationship/persona memories with
importance **at least 3** provide a fallback, including when the query is empty,
contains only stopwords, or matches nothing. Fallback ordering uses importance,
absolute emotional weight and ID. Both paths apply identical isolation filters.

Lexical results precede fallback additions; IDs are deduplicated. The defaults in
`src/memory/memory-retrieval.ts` limit selection to eight memories and 3,000
characters for the entire formatted memory section (including instructions and
JSON escaping). Oversized entries are skipped rather than truncated. Options can
adjust limits for development/tests. No section is emitted for an empty selection.
No second model is called. Retrieval uses a read-only SQLite connection and does
not update `recall_count` or `last_recalled_at`. No schema migration is needed.

Inspect selection without Ollama:

```sh
npm run chat:prompt -- 1
npm run chat:prompt -- 1 "Où souhaiterais-tu passer la soirée ?"
```

The command prints selected memory IDs and useful memory fields **before** the
final model messages. The conversation must exist in the selected local database;
`CHARACTER_CHAT_DB` can point to a separate database for disposable checks.
`npm run test:memory` covers the retrieval rules and outbound streaming prompt
with temporary databases and simulated model transport, without Ollama.

## Web app locale — première version

L'interface React permet de sélectionner une conversation existante, relire
l'historique, discuter en streaming et gérer les souvenirs (sources, acceptation,
correction, refus et historique). Elle affiche aussi l'état d'Ollama. Les nouvelles
saisies passent en JSON UTF-8 ; les anciens messages ne sont jamais réécrits.

Après récupération du projet, arrêter une dernière fois les anciens serveurs
s'ils tournent séparément, puis lancer depuis Git Bash ou PowerShell :

```sh
npm install
npm run app
```

Le lanceur initialise ou migre la base existante, démarre l'API et Vite dans le
même terminal et surveille les fichiers du backend. Vite actualise l'interface
lors des modifications locales. Laisser Ollama démarré séparément.

Ouvrir `http://127.0.0.1:5173` dans le navigateur local. Dans le terminal
du lanceur, utiliser les commandes suivantes, suivies d'Entrée :

- `u` : récupérer les nouveaux commits de `origin/main`, sans arrêter les
  serveurs manuellement. Le lanceur attend les requêtes API en cours avant de
  redémarrer les services, réinstalle les dépendances si nécessaire et applique
  les migrations. Si Git est déjà à jour, les serveurs ne redémarrent pas.
- `r` : relancer les deux services, sans récupérer de commits.
- `q` : arrêter proprement les services et quitter.

La mise à jour ne se lance pas toute seule : cela permet de choisir le moment
où l'application change de version. Elle est réservée à une branche `main`
propre et à une avance rapide (fast-forward) ; elle ne force jamais Git ni
ne supprime les modifications locales. Les fichiers de données ignorés par Git
ne sont pas modifiés par la récupération des commits. Si le lanceur lui-même
est modifié, sa nouvelle version sera active au prochain `npm run app`.

Les anciennes commandes restent disponibles pour un démarrage séparé :

```sh
npm run db:init
npm run dev
# Dans un autre terminal :
npm run web
```

L'interface transmet `/api` à l'API locale sur le port 3000. Si l'API utilise un
autre port, définir `SIMCHAT_API_URL` avant le démarrage. Le serveur web reste
lié à l'ordinateur local et n'est pas un déploiement public.

Aucune donnée de démonstration n'est créée automatiquement. Les conversations existantes restent accessibles ; l’onglet Personnages permet
désormais de créer une fiche et une nouvelle histoire avec sa conversation.
Une conversation non active reste consultable mais l'envoi est désactivé.

L'extraction mémoire peut prendre plusieurs minutes ; attendre le résultat sans
relancer la même action. Accepter/corriger/refuser modifie la vraie base, comme les
commandes curl. La correction vaut validation du nouveau texte. Les sources et
les décisions antérieures restent consultables.

Contrôles : `npm run typecheck` vérifie aussi l'interface ; `npm run web:build`
construit les fichiers dans `dist/web`. `npm run web:preview` permet de tester
cette compilation localement, avec l'API toujours démarrée séparément.

Pour un essai manuel : envoyer un message accentué, attendre la réponse en streaming,
ouvrir Souvenirs, chercher des propositions, consulter une source puis valider
une proposition. Recharger la page pour vérifier la persistance. Utiliser une base
séparée pour les scénarios expérimentaux.

### Diagnostics locaux et rapport de performance

Dans le menu **Diagnostics**, consulte les modèles chargés, la mémoire
disponible et les 200 dernières générations de dialogue, d'ouverture et
d'extraction de souvenirs (y compris le preview CLI). Le premier texte est
mesuré pour les flux de chat ; les durées, tokens et vitesse proviennent de la
réponse finale d'Ollama. Une mesure absente reste inconnue. La répartition
CPU/GPU est une estimation à partir de la mémoire allouée au modèle par
`/api/ps`, pas une mesure d'utilisation instantanée.

L'historique persiste dans un fichier SQLite distinct à côté de la base
principale (`character-chat.db.diagnostics.sqlite` par défaut), sans migration
de cette dernière. Aucune nouvelle génération IA n'est nécessaire pour lire
les diagnostics. La lecture est automatique toutes les 5 secondes lorsque
l'écran est ouvert. Le bouton **Exporter le rapport JSON** télécharge un rapport
technique de l'ordinateur, des réglages et de l'historique, sans messages,
souvenirs, fiches, identifiants de conversation ni erreurs brutes. Il ne publie
rien automatiquement : joins le fichier à Codex uniquement si tu souhaites
partager les mesures. Les anciennes performances ne sont pas reconstituées.

## Créer un personnage et commencer une histoire

Dans l'onglet **Personnages**, choisir **Créer un personnage**. Seul le nom est
obligatoire : pronoms, description, traits, valeurs, motivations, ton, humour,
longueur des réponses et limites peuvent être précisés progressivement.
L'exemple de dialogue est facultatif ; si utilisé, remplir ses trois champs.
Pour démarrer rapidement, choisir un archétype facultatif (réservé, rival,
confident, mystérieux, charmeur, compagnon), puis modifier ou désélectionner
ses tendances parmi plusieurs catégories, sans limite de nombre de traits.
Les choix explicitement opposés sont bloqués tant que le trait incompatible
reste sélectionné ; le serveur contrôle également ces contradictions.
Les choix sont convertis en comportements
contextuels, sans appel Ollama, sans passé ni romance imposés. Les nuances
libres et les anciennes fiches restent conservées. Les réglages avancés,
l'apparence et les exemples sont accessibles dans des rubriques de navigation,
comme pour les personas. Le formulaire conserve les champs et images en attente
entre rubriques ; la barre d’enregistrement reste accessible.

**Enregistrer la fiche** valide une version rédigée manuellement. Une modification
ajoute une nouvelle ligne dans `character_core_versions` sans réécrire l'ancienne.
Les champs avancés non exposés par ce formulaire sont conservés. La version
courante s'applique aux futures réponses de ce personnage dans toutes ses histoires ;
les anciens messages ne sont pas réécrits. Les anciens exemples restent stockés,
mais seuls ceux de la version courante sont chargés (compatibilité avec les
exemples sans version de la fiche initiale).

Après enregistrement, **Commencer une histoire** propose un persona existant ou
la création d'un persona par son nom. Renseigner le titre, la relation de départ,
le contexte partagé, le lieu et la première scène. L'histoire, ses participants,
sa relation, sa scène et sa conversation sont créés dans une seule transaction.
L'interface ouvre ensuite le chat. Chaque nouvelle histoire reste indépendante.
La création des fiches et histoires ne nécessite pas Ollama ; les réponses du chat,
si. Aucun seed ni migration supplémentaire n'est nécessaire.

Les dialogues et les ouvertures adoptent une tonalité adulte lorsque l'histoire
s'y prête : sujets relationnels délicats, intimité non explicite, conflits et
émotions nuancées. La personnalité, les limites et l'autonomie du persona
restent déterminantes. Cette consigne ne change pas les capacités ni les
restrictions propres au modèle Ollama sélectionné.

Routes ajoutées : `GET/POST /api/characters`, `GET/POST /api/characters/:id`,
`GET /api/personas`, `POST /api/characters/:id/stories`. Les entrées invalides
renvoient 400 et les ressources absentes 404. L'enregistrement d'une modification
via POST crée une version ; il ne remplace jamais silencieusement la précédente.

Essai manuel conseillé : créer un personnage accentué, renseigner un exemple,
enregistrer, modifier un trait et vérifier les deux versions. Créer ensuite une
histoire avec un nouveau persona, envoyer un message et recharger la page.
`npm run test:memory` couvre aussi les transactions et le prompt de ce parcours.

### Navigation par personnage

L'accueil présente les personnages ; la barre latérale donne directement accès à
chacun. Cliquer sur un personnage ouvre ses échanges. S'il a plusieurs histoires,
un choix **Histoire** apparaît dans son espace, limité à ses propres histoires.
Les souvenirs et la fiche se consultent depuis ce même espace. Un personnage sans
histoire ouvre sa fiche pour en commencer une. Il n'y a plus de rubrique Conversation
ni de sélecteur global mélangeant les personnages. Les histoires existantes sont
associées au même personnage principal que celui utilisé pour construire leur prompt.
Aucune conversation n'est supprimée et aucun rattachement n'est réécrit.

## Fiche étendue, références visuelles et réactivité

Après cette mise à jour, arrêter l'API puis exécuter `npm run db:init` : la migration
v2 → v3 ajoute `character_images` sans modifier les anciennes lignes. Les images
sont conservées comme données binaires dans la même base SQLite. Sauvegarder cette
base sauvegarde aussi la galerie. Les anciennes valeurs `avatar_path` restent intactes.

- La fiche utilise toute la largeur disponible et propose Homme/Femme. Le choix
  renseigne automatiquement les pronoms ; les anciennes versions restent conservées.
- Le champ de description des **nouveaux** personnages est vide : quelques faits
  stables suffisent. Les anciennes descriptions ne sont jamais remplacées.
- Jusqu'à 12 exemples sont conservés par version. Les trois premiers sont fournis
  au chat pour limiter le contexte. Retirer un exemple de la fiche courante n'efface
  pas les versions précédentes. L'ancien format à un seul exemple reste accepté.
- Après enregistrement de la fiche, ajouter jusqu'à 20 images PNG/JPEG/WebP, de
  5 Mo maximum chacune, puis choisir l'avatar. Les ajouts et le choix d'avatar sont
  conservés avec « Enregistrer la fiche ». Les SVG ne sont pas acceptés.
  Les fichiers sont servis par identifiant, sans chemin de disque fourni par le client.
- Le champ **Apparence physique** est versionné et disponible dans le contexte du chat.

### Préparer une identité visuelle cohérente

Conserver un portrait de face, un trois-quarts et éventuellement une vue de profil
du même personnage, avec des traits cohérents. Décrire les caractéristiques stables
(visage, yeux, cheveux, silhouette, signes distinctifs) séparément de la tenue et
de l'éclairage propres à une scène. La galerie permet de copier une description
visuelle pour un générateur externe, sans envoyer automatiquement les images.

Un prompt et une graine identiques ne garantissent pas le même visage. Selon le
moteur choisi, les références d'identité, les modes image-vers-image ou un modèle
personnalisé tel qu'une LoRA peuvent améliorer la cohérence. La génération d'images
n'est pas encore intégrée : choisir le moteur local ou le service et son workflow
sera une étape distincte. Le chat texte n'analyse pas automatiquement la galerie.

### Faire apparaître les réponses plus vite

Le sélecteur **Modèle de dialogue** permet d'essayer les modèles déjà installés
dans Ollama, sans changer le modèle par défaut.
Un modèle plus léger peut réduire le délai avec un compromis possible sur la
qualité. Le choix s'applique au prochain message ; il n'installe aucun modèle.

### Tester d’autres moteurs et modèles locaux

Ollama est un moteur d’inférence, pas un modèle. Nemotron, Qwen et Mistral
sont des familles de modèles. Si une variante est disponible dans Ollama, elle
apparaît après installation et actualisation de la connexion.

Simchat détecte également un serveur local compatible OpenAI (LM Studio,
llama.cpp server, etc.) sur `http://127.0.0.1:1234/v1`. Dans LM Studio, télécharge
un modèle quantifié compatible, charge-le avec une fenêtre de contexte suffisante
(8 192 à 16 384 tokens selon le budget), démarre le serveur local puis clique
sur **Vérifier la connexion** dans Simchat. Les modèles apparaissent dans le
sélecteur, regroupés par moteur. Le choix est conservé dans le navigateur.

Pour un serveur sur un autre port, démarrer Simchat avec (Git Bash) :

```bash
SIMCHAT_LOCAL_API_URL=http://127.0.0.1:8080/v1 npm run app
```

`SIMCHAT_LOCAL_API_URL=off` désactive cette détection. Seules les adresses HTTP
loopback sans identifiants sont acceptées ; aucune redirection, clé API ou
requête vers OpenAI n’est nécessaire. Les identifiants alternatifs utilisent le
préfixe interne `local/`, y compris pour un défaut configuré au lancement avec
`SIMCHAT_MODEL=local/identifiant-du-modele`.

Le dialogue, les initiatives, les ouvertures et les analyses textuelles utilisant
le modèle sélectionné passent par le même adaptateur. Pour les souvenirs et
synthèses, le serveur doit prendre en charge les sorties JSON avec schéma.
Le raisonnement transmis dans des champs séparés n’est pas affiché. Les
embeddings bge-m3 et l’analyse d’images restent pris en charge par Ollama ;
en son absence, la recherche lexicale reste possible. Aucun changement de base
de données ou réindexation n’est requis pour changer de modèle de dialogue.

Les appels sont sérialisés par défaut, mais Simchat ne peut pas décharger
automatiquement les modèles d’un serveur tiers : sur une machine à 32 Go,
libère le modèle Ollama ou le modèle chargé dans LM Studio avant de passer à
l’autre moteur si la RAM manque. Ne lance pas deux gros modèles simultanément.
La fenêtre et les paramètres spécifiques au moteur alternatif se règlent
dans ce moteur. Les diagnostics identifient le modèle par son préfixe et
affichent les mesures disponibles, sans inventer les statistiques CPU/GPU.

Les en-têtes de streaming sont envoyés dès que le flux Ollama est disponible,
sans attendre le premier fragment de texte. L'attente s'affiche en secondes.
Le modèle reste chargé pendant 30 minutes par défaut au lieu de 10 ; régler
`OLLAMA_KEEP_ALIVE` avant de démarrer l'API si besoin. Cette rétention réduit les
rechargements mais occupe la mémoire pendant cette durée. Elle n'accélère pas le
calcul des tokens. GPU/VRAM, taille du modèle et volume du contexte restent les
principaux facteurs ; aucun gain réel n'a été mesuré sur le PC de l'utilisatrice.

Sur les ordinateurs à RAM limitée, SimChat utilise désormais un seul modèle à
la fois : avant chaque génération, il consulte les modèles chargés et libère
les autres via Ollama. Le modèle sélectionné reste en mémoire selon
`OLLAMA_KEEP_ALIVE` pour garder son cache. Les générations du même processus
sont sérialisées jusqu'à la fin du flux. Dialogue, ouverture, extraction et
vision partagent cette politique ; aucun contexte narratif n'est modifié.
Ollama étant partagé avec les autres applications éventuelles, utilise
`SIMCHAT_SINGLE_MODEL=0` au lancement si tu souhaites gérer plusieurs modèles
simultanément. Le changement de modèle peut entraîner un coût de rechargement.

La fenêtre Ollama déjà chargée est réutilisée si elle suffit (jusqu'à 16 384
tokens) : un échange plus court ne déclenche pas volontairement de réduction
de cette fenêtre. Les histoires sans modèle récemment choisi utilisent celui
du dernier dialogue pour leurs traitements de fond. Cela limite les
rechargements évitables, mais la vitesse dépend toujours du moteur et du matériel.
Pour Nemotron, le mode réflexion est désactivé dans les requêtes Ollama ;
compare deux dialogues consécutifs dans Diagnostics et vérifie `ollama ps`.
Les mesures distinguent chargement, lecture du contexte et génération.

### Identité visuelle et vue immersive

Les menus, cartes et bulles utilisent une identité graphique vert forêt,
ivoire et laiton. Dans le chat, **Vue immersive** affiche le portrait existant
du personnage et le titre de l'histoire à côté de la conversation. **Vue
classique** masque ce portrait. Le choix reste local au navigateur ; aucune
génération d'image, requête IA ou modification de la mémoire n'est nécessaire.
Les diagnostics indiquent si cette politique est active.


## Création guidée : images et personnalité

L'ajout des références se fait **dans le formulaire**, avant même la première
création du personnage. Ajouter une dizaine de vues, choisir l'avatar et cliquer
sur **Enregistrer la fiche**. Les images en attente sont signalées ; un ajout non
encore enregistré peut être retiré sans supprimer les anciennes images.
Le personnage est enregistré d'abord, puis les fichiers un par un. En cas d'échec
partiel, l'interface le signale et conserve les ajouts restants pour réessayer,
sans recréer un deuxième personnage. Quitter la fiche avant sauvegarde perd les
images qui n'ont pas encore été enregistrées.

Pour l'apparence : cocher entre une et dix références cohérentes, choisir le
**modèle vision**, puis **Proposer une description**. L'interface détecte les
capacités déclarées par `/api/show` ; le nom d'un modèle ne suffit pas à établir
sa compatibilité. Aucun modèle n'est téléchargé automatiquement. Si la liste est
vide, vérifier les modèles disponibles dans Ollama, installer un modèle vision
adapté à la machine si nécessaire, puis actualiser la liste.

Les copies destinées à l'analyse sont redimensionnées dans le navigateur à
1 024 pixels maximum ; les originaux de la galerie sont conservés. L'API envoie
les références au serveur défini par `OLLAMA_BASE_URL` (local par défaut).
Le modèle doit décrire uniquement ce qui est visible et signaler les incertitudes
ou les personnes différentes ; il ne doit pas déduire la personnalité du visage.
La proposition est modifiable. **Remplacer l'apparence du brouillon** est une
étape explicite, puis l'enregistrement crée la version habituelle de la fiche.
L'analyse seule ne modifie ni la fiche, ni les images, ni la base.

Le sélecteur de personnalité des personnages est local, sans appel IA. Un
archétype préremplit cinq tendances. Les catégories (sociabilité, affection,
tensions, confiance, quotidien, humour et expression, tempérament, défauts et
côté sombre) permettent
de combiner plusieurs traits compatibles, même dans une seule catégorie, dans
la limite de cinq au total. Un trait opposé remplace automatiquement son opposé
déjà choisi ; les autres restent inchangés. L'aperçu affiche exactement
les comportements transmis au modèle. Les nuances libres sont conservées lors
d'un changement d'archétype. Cela évite de juxtaposer des opposés explicites,
sans garantir la cohérence de tout texte libre. Les défauts sont des tendances
contextuelles : ils ne fixent pas les actions du persona ni les conséquences
de la relation. Les valeurs et
motivations restent éditables dans les réglages facultatifs. Le guide existant
reste disponible pour les personas. Aucune migration n'est nécessaire.

Routes de lecture/analyse ajoutées : `GET /api/vision/models`,
`POST /api/vision/appearance` avec `{ model, images: [dataUrl, ...] }`.
Maximum dix références et 7 Mo de base64 pour l'analyse ; les formats et tailles
sont validés. Une erreur Ollama ou un modèle texte donne une erreur explicite,
sans fabriquer de description de remplacement.

L'analyse d'apparence demande une fiche détaillée en sept rubriques : allure,
visage, yeux, cheveux, signes distinctifs, variations entre vues, puis repères
stables et incertitudes. Elle vise 300 à 500 mots seulement si les références
permettent de les étayer, sans inventer de détails. Une réponse coupée par la
limite de génération est signalée plutôt que présentée comme complète. Cette
analyse plus développée peut prendre davantage de temps ; aucune amélioration
réelle de sa qualité n'est présumée sans essai du modèle sur les références.
Le canevas de génération reste copiable, mais n'est plus réaffiché en doublon de
l'apparence. Les descriptions déjà enregistrées restent inchangées.

### Avatars, personas et archivage

Après cette mise à jour, arrêter les serveurs puis exécuter `npm run db:init` : la migration v4 conserve toutes les données et ajoute le cadrage d’avatar. Dans la fiche, choisir l’avatar puis ajuster position et zoom avant d’enregistrer. La liste affiche des avatars agrandis avec ce cadrage.

« Mes personas » permet de créer et modifier la personne incarnée, et de choisir un persona par défaut. Lors d’une nouvelle histoire, sélectionner ce persona ou en créer un avec sa description. Les modifications de persona concernent les prochains échanges de toutes ses histoires.

« Supprimer » archive le personnage après saisie exacte de son nom ; ses données sont conservées et « Voir les personnages archivés » permet de le restaurer.

### Persona détaillé

Dans **Personas**, chaque fiche comporte identité et apparence, passé établi, situation présente, personnalité guidée, valeurs, motivations, fragilités, relations, limites, voix, habitudes et informations publiques/privées. Seul le nom est obligatoire. L’ancienne description reste dans Présentation générale. Les champs sont transmis au modèle pour le persona associé à l’histoire ; les modifications concernent les prochains échanges de toutes ses histoires. Le personnage doit respecter les décisions de la joueuse et ne pas traiter les secrets du dossier comme automatiquement connus. Aucun appel IA supplémentaire ni migration n’est nécessaire.

### Images et avatar du persona

Après récupération de cette version, arrêter les serveurs et lancer `npm run db:init` pour appliquer la migration v5 sans supprimer les données. Dans **Personas → Présentation**, ajouter des images (PNG/JPEG/WebP, 5 Mo chacune, 20 maximum), choisir l’avatar, régler le cadrage et enregistrer le persona. L’avatar apparaît aussi dans la messagerie. Les références peuvent servir à une description d’apparence via le bouton d’analyse vision ; elles ne sont jamais ajoutées automatiquement au prompt du chat.

### Modifier une histoire et poursuivre de longs échanges

Après mise à jour : arrêter les serveurs, récupérer main puis lancer `npm run db:init` (migration v6 non destructive). Depuis une fiche, ouvrir **Histoires de ce personnage** ; depuis le chat, utiliser **Histoire** ou **Histoire et continuité** dans le menu.

Le point de départ et le suivi actuel disposent de leurs propres formulaires et historiques. Recharger une ancienne version remplit le brouillon ; enregistrer crée une nouvelle version. Les messages restent intacts. Le persona de l’histoire reste inchangé : changer de persona constitue une autre histoire.

Pour les longs récits, le récapitulatif manuel reste disponible aux moments importants. Dans **Histoire → Synthèses des échanges**, proposer une synthèse analyse les anciens messages effectifs non couverts par la synthèse validée, par lots de 32 maximum (réduits selon la taille du texte). Les 12 derniers messages sont conservés à part. Chaque proposition est persistée avec ses sources ; l'accepter, la corriger ou la refuser avant de continuer. Une correction conserve l'original et crée une nouvelle version. Seule la dernière synthèse validée de cette conversation rejoint le prompt, avec le suivi manuel et les souvenirs pertinents. Une correction ultérieure d'un message couvert invalide le cumul, sans supprimer son historique. Il n'y a pas d'appel IA automatique pendant le dialogue.

La migration v7 corrige uniquement les clés de `summary_sources` et conserve les données. Au démarrage, `db:init` sauvegarde automatiquement une base préexistante v1–v6 à côté de l'original (`character-chat.db.backup-v6-….db` pour v6), via l'API de sauvegarde SQLite compatible WAL. La sauvegarde reste locale et ignorée par Git. Une erreur de sauvegarde interrompt l'initialisation.

Le dialogue utilise une cible de 6 000 tokens estimés et une fenêtre Ollama de 8 192 par défaut, extensible à 12 288 puis 16 384 uniquement si nécessaire. Le calcul est heuristique (sans tokenizer du modèle), pas un décompte exact. Le système retire d'abord des exemples et des souvenirs moins bien classés, puis augmente la fenêtre sans couper les fiches ni les 12 derniers messages. Au-delà du plafond, les souvenirs optionnels puis les plus anciens messages récents peuvent être écartés du prompt uniquement (jamais supprimés de la base), en conservant au moins les deux derniers messages. Si le contexte essentiel reste trop grand, il renvoie une erreur explicite avant l'enregistrement. Les diagnostics et `chat:prompt` affichent la fenêtre, les estimations et les omissions ; les tokens réellement évalués restent fournis par Ollama. Les fenêtres étendues peuvent augmenter la RAM utilisée et le temps de réponse.

### Performances et maintenance mémoire (v8)

- Sur les salutations et acquiescements simples, cible de 4 000 tokens estimés, au plus trois souvenirs, sans appel BGE-M3. Le contexte essentiel reste conservé. Pour le reste, la recherche FTS précède le secours sémantique (moins de trois résultats lexicaux, question ou rappel explicite). Le cache local en RAM des 64 dernières requêtes sémantiques évite de recalculer leur vecteur ; les souvenirs sont toujours revalidés. Délai de 5 s incluant la file Ollama, repli lexical et pause de 60 s après un échec.
- La page Diagnostics inclut désormais le temps de préparation, de récupération et le mode lexical/sémantique/cache/repli. Le premier texte et la durée totale incluent la préparation. Les anciens rapports ne contiennent pas ces champs. Aucun texte de conversation n'est exporté.
- Le bouton Chercher des souvenirs analyse au plus 20 nouveaux messages effectifs, du plus ancien au plus récent, et respecte le budget de contexte. Deux messages précédents peuvent éclairer le lot sans être marqués à nouveau. L'analyse et les propositions sont enregistrées dans la même transaction, même si le résultat est vide. En cas d'échec, les messages restent disponibles pour un nouvel essai. La commande `memory:propose` reste un aperçu manuel.
- Après deux minutes sans requête d'écriture (serveur ouvert), Simchat peut analyser un lot dès huit nouveaux messages (les petits lots après dix minutes de pause), proposer une synthèse cumulative s'il reste au moins douze anciens messages et que la dernière proposition date d'au moins sept jours, ou indexer jusqu'à 24 souvenirs validés. Une seule tâche à la fois, rotation entre histoires actives. Une requête d'écriture interrompt la tâche de fond ; elle sera reprise plus tard. Le dernier modèle de dialogue utilisé dans la session est privilégié quand disponible. Les propositions restent soumises à validation.
- Les souvenirs dont une source a été remplacée par une correction restent consultables, mais ne sont plus récupérés pour la conversation. Des titres identiques et des contenus différents de même portée peuvent être signalés comme contradiction potentielle lors de la review ; ce n'est pas une détection exhaustive, et rien n'est modifié automatiquement.
- Désactivation des traitements de fond : `SIMCHAT_MEMORY_MAINTENANCE=0` avant `npm run app`. Désactivation de la recherche sémantique et de son indexation automatique : `SIMCHAT_EMBEDDINGS=0`. La base passe en v8 (sauvegarde préalable pour v1–v7). Les messages historiques non encore suivis sont analysés au fur et à mesure ; aucune donnée existante n'est supprimée.

Pour tester : `npm run app` (ou `u` puis Entrée dans le lanceur actif), quelques messages simples et un rappel ancien, vérifier Diagnostics puis Souvenirs. Laisser l'application ouverte quelques minutes sans échange et vérifier le compteur de messages analysés et les propositions. Les temps de génération réels dépendent de la machine et du modèle choisi.

`GET /api/conversations/:id/messages` renvoie désormais `{ messages, hasMore, nextBeforeSequence }`, les 50 derniers messages dans l’ordre chronologique. `?limit=1..100&beforeSequence=N` permet de lire les pages précédentes. Le chat les charge à la demande et conserve celles déjà affichées après un envoi.

`GET /api/conversations/:id/story` lit les deux historiques. `POST` enregistre une section avec `section: "setup" | "current"`, `expectedVersion` et tous ses champs. Une version dépassée renvoie 409 ; les écritures de contexte et d’historique sont transactionnelles.

### Premier message d’une histoire

Une conversation vide démarre par un message du personnage dès son ouverture dans le chat, y compris pour une histoire déjà créée. Ollama utilise les fiches, le point de départ, la scène et les souvenirs validés pertinents ; la consigne lui demande de laisser les paroles et décisions du persona à la joueuse. Aucune réplique humaine fictive n’est enregistrée.

Le premier message s’affiche en streaming et reste dans l’archive. En cas de panne, **Lancer le premier message** permet de réessayer. Une histoire contenant déjà des messages n’est jamais réinitialisée. Garder Ollama démarré ; le chargement initial du modèle peut prendre du temps.

Pendant cette ouverture, tu peux continuer à naviguer dans les personnages, les personas et les histoires. La génération se poursuit en arrière-plan et reste attachée à son histoire. Pour éviter des appels simultanés à Ollama, les autres actions de génération du chat attendent qu’elle se termine.

`POST /api/conversations/:id/opening` accepte `{}` ou `{ "model": "nom-du-modele" }`. Il renvoie le texte en streaming ; un lancement en cours ou une histoire déjà commencée renvoie 409. Aucun changement de schéma.

### Personnages secondaires et connaissances individuelles (v9)

Dans **Histoire et continuité → Personnages secondaires**, crée un secondaire (nom, rôle public, personnalité, connaissances privées, faits connus du protagoniste). Coche **Dans la scène** pour confirmer sa présence. Dans le chat, le choix **Interlocuteur** apparaît alors près du modèle. Envoie un message ou laisse le secondaire intervenir avec le bouton de poursuite. Chaque intervention est attribuée à son auteur et utilise un seul appel au modèle, sans appel de récupération sémantique supplémentaire.

Le principal ne reçoit que le rôle public et les faits explicitement connus des secondaires présents. Chaque secondaire reçoit uniquement sa propre fiche et jusqu'à douze interventions publiques observées durant ses périodes de présence (réduites si le budget l'exige). Les pensées entre parenthèses et les SMS sont exclus de ce contexte partagé, y compris ceux du personnage principal. Quitter puis rejoindre la scène ne donne pas accès aux échanges intervenus pendant l'absence. Un saut temporel ferme les présences actives : confirme les personnes présentes dans la nouvelle scène. Les connaissances privées ne sont pas automatiquement apprises ni synthétisées ; une révélation publique peut toutefois rejoindre les souvenirs partagés après validation. Les faits privés formulés dans une action sans convention de pensée ne sont pas automatiquement détectables.

Les fiches sont locales à la conversation, modifiables et archivables. Maximum 30 secondaires, cinq présents. Pas de scène privée secondaire ni de téléphone séparé à ce stade. La migration v9 ajoute le registre et les périodes de présence sans modifier les messages existants ; `db:init` sauvegarde auparavant les bases v1–v8. Utilise `u` puis Entrée dans le lanceur actif pour récupérer la version et migrer automatiquement.

### Apprentissage individuel durable (v10)

Depuis **Histoire et continuité → Personnages secondaires → Souvenirs**, lance l’analyse des échanges observés (20 messages maximum par lot, cinq propositions maximum). Les faits, croyances, événements, promesses et préférences sont conservés séparément par secondaire, avec les extraits visibles et leurs identifiants. Accepte, corrige ou refuse les propositions ; les corrections et archives sont historisées. Le panneau affiche aussi des souvenirs validés proches lexicalement pour faciliter la comparaison : ce n'est pas une détection exhaustive des contradictions. Les refus et archives restent consultables. Aucun souvenir n'est approuvé automatiquement.

La maintenance locale traite également les lots de huit messages ou plus quand le serveur est inactif (petits lots après dix minutes), en utilisant le même mécanisme d'annulation que les souvenirs principaux. Une proposition en attente bloque les nouvelles analyses de ce secondaire, pas la conversation. Une panne, une réponse incomplète ou une source modifiée ne valide pas le lot. Les messages purement privés ne déclenchent pas de modèle lorsqu'il n'y a rien de visible. Les corrections de messages rendent les souvenirs correspondants inéligibles ; les messages de remplacement sont exclus prudemment tant que leur provenance narrative ne peut pas être déterminée. Les nouvelles révélations publiques peuvent être analysées normalement.

À chaque réponse d'un secondaire, jusqu'à six souvenirs validés (1 600 caractères de contenu au total) sont sélectionnés par recoupement lexical et importance, sans embedding ni appel de génération supplémentaire. Ils restent disponibles après la sortie de leurs sources de la fenêtre récente et après un départ/retour. Ils ne sont jamais injectés dans le contexte du protagoniste ou d'un autre secondaire. Les souvenirs publics déjà partagés restent gérés par le workflow principal. La migration v10 ajoute quatre tables sans modifier les données existantes ; une sauvegarde SQLite est créée pour les bases v1–v9. Les analyses réelles avec Ollama et la qualité du rappel restent à valider sur Windows.

### Vérification du projet

`npm run verify` regroupe le contrôle de formatage, les types backend et frontend, tous les tests (mémoire, API et lanceur) et la compilation web. `npm test` lance uniquement la suite de tests complète. Les tests utilisent des bases temporaires et des réponses Ollama simulées ; ils ne modifient pas les histoires locales. Les migrations sont listées dans `src/db/migrations.ts` : ajouter la migration suivante à cette liste fait également évoluer la version de schéma et le contrôle de sauvegarde préalable.
### Détection approfondie des contradictions (v11)

Depuis **Souvenirs** ou la mémoire individuelle d’un personnage secondaire, compare les versions actives et les propositions. L’analyse locale classe les paires en contradiction possible, évolution, incertitude ou compatibilité (chronologie, faits, personnalité, relation, scène, intention). Elle s’appuie sur les dates et les sources accessibles ; elle ne change jamais les souvenirs automatiquement. Tu peux conserver les deux, confirmer une divergence ou conserver une version en retirant l’autre du contexte sans effacer son historique. Une proposition conservée reste à valider.

Les comparaisons se font par lots de quatre paires maximum, avec un budget de contexte, et reprennent après dix minutes sans activité. Les huit rapprochements les plus pertinents par souvenir sont privilégiés ; ce n’est pas une preuve d’absence de contradiction. Les versions déjà comparées sont mémorisées, une correction déclenche une nouvelle comparaison et rend les anciens rapports non modifiables. Les connaissances des secondaires et les rattachements d’histoire restent isolés. Aucun appel de génération de plus lors d’une réponse du chat. La migration v11 est additive et conserve les données précédentes.
### Réactivité et cohérence des échanges

Le modèle par défaut est `mistral-nemo:12b` (configurable avec `OLLAMA_MODEL` ou le sélecteur du chat). Le budget de sortie est de 100 tokens, avec un exemple de dialogue au maximum par réponse ; les fiches et les messages restent intacts. En conversation, la recherche lexicale est privilégiée ; le rappel sémantique est réservé aux demandes explicites de souvenir. Les traitements de fond restent distincts. Les délais réels dépendent du modèle et du matériel.

La navigation et la saisie restent disponibles pendant une réponse ; un second envoi simultané reste bloqué. Les réponses substantiellement répétées ne sont pas enregistrées. Le texte libre est audible par défaut ; le suivi de l’histoire permet de préciser les personnes présentes et le degré d’intimité. Aucun changement de schéma nécessaire.

### Smartphone : initiatives spontanées (v16)

Après un saut confirmé dans **Histoire et continuité → Agenda et temps → Avancer dans le temps**, le personnage principal peut envoyer un SMS sans message préalable du persona. En mode calme, aucun appel ; en mode équilibré, un saut d'au moins quatre heures ou une échéance franchie ; en mode proactif, une heure ou une échéance. Un délai de quatre/deux heures fictives entre tentatives et l'absence de SMS principal non lu sont également requis. Le modèle peut décider de rester silencieux. L'ouverture de l'application et les échanges ordinaires ne déclenchent aucun appel supplémentaire.

Le SMS apparaît dans le téléphone, avec notification et trace générique dans le récit. Ni la note du saut ni les SMS d'autres contacts ne sont transmis à l'initiative. Le texte reste dans le contexte privé du destinataire ; il ne valide aucun souvenir ni engagement automatiquement. Un échec ne revient pas sur le saut temporel et aucune tentative n'est répétée pour le même repère. La migration v16 ajoute le registre des tentatives, sans modifier les SMS existants. La génération n'est pas automatique pour les personnages secondaires à ce stade.
