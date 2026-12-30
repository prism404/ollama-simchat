# Journal des validations

## Soulframe — mouvement réduit et dérogation locale

- `npm run verify` : format, typecheck, 140 tests et build réussis.
- Chromium avec base temporaire : mouvement réduit simulé, statique par défaut, activation volontaire, balayage GSAP réel sur la navigation, animation CSS du portrait, mode Désactivé prioritaire, persistance après rechargement et retour au mouvement réduit après retrait de la dérogation. Navigation, flashback, saut temporel, brouillon conservé, thèmes clair/sombre et responsive 1440/1280/390 px sans erreur JavaScript. Réglages Windows réels à vérifier sur la machine de la PO.

## Soulframe — correctif de recette : latence et mouvement

- Rapport Windows : Nemotron 4B sur CPU, estimation 11 908 tokens dont 8 190 permanents, fenêtre 16 384, délai de 180 secondes sans texte. Cause exacte côté moteur à confirmer ; les chiffres montrent un contexte volumineux.
- Tests : fiches fictives longues, réduction déterministe, préfixe stable, limites, faits, derniers échanges et données originales préservés ; contexte étendu toujours disponible pour les cas nécessaires. `npm run verify` : 140 tests, format, types et build réussis. Ollama réel non testé dans Codex.
- Chromium : navigation avec balayage GSAP visible, intensités et mouvement réduit, thème clair/sombre, responsive 1440/1280/390 px et conservation du brouillon. Panne simulée après enregistrement du message : message unique, saisie vide et bouton de reprise disponible.

## Soulframe — smartphone V1 intégré

- Migration v15 additive avec sauvegarde existante ; tests de migration antérieure mis à jour. Tests HTTP sur base temporaire et moteur simulé : contacts absents, lecture, trace sans contenu, rappel individuel principal et secondaire, exclusion des autres destinataires des prompts et de l'extraction commune, flashback isolé, panne et verrou concurrent.
- Chromium avec API réelle et moteur simulé : ouverture, brouillon du SMS et du récit conservés, notification après fermeture, accès par trace, rendu bureau 1440 × 900 et 1280 × 720, mobile 390 × 844 et mouvement réduit. Génération qualitative avec Ollama/Nemotron sur Windows à tester.
- `npm run verify` : format, typecheck, 138 tests et build.

## Soulframe — largeur et smartphone V1, 30 décembre 2026

- `npm run verify` : format, typecheck, 136 tests et build réussis.
- Chromium, base temporaire : largeur du fil et de la saisie à 1908 et 1440 px, contraste calculé et infobulles des quatre icônes dans les deux thèmes, portrait rétractable, brouillon conservé, flashback et absence de débordement à 1280 × 720 et 390 × 844.
- Prototype HTML séparé : répertoire, envoi simulé, notification et ouverture du contact, conservation des brouillons, trace sans contenu SMS, inspection isolée par interlocuteur, flashback sans contacts ni SMS futurs, affichage mobile clair et fermeture Échap. Aucune IA réelle ni persistance serveur dans ce prototype.

## Soulframe — Motion V2 / Editorial Cut

- `npm run verify` : format, typecheck, 136 tests et build réussis (avertissements Vite de directives client de Motion déjà présents).
- Chromium avec base temporaire : captures avant et après du Motion Lab, thèmes clair/sombre et responsive 1440/1280/390 px. Exécution du balayage GSAP et nettoyage des styles, trois intensités, persistance du réglage, mouvement réduit, navigation et conservation du brouillon lors de l'annulation du sélecteur et de la bascule immersive. Flashback, saut temporel et retour au principal avec date intacte. Aucune erreur JavaScript, aucun canvas dans l'effet, pointeur non intercepté. Aucun test de latence IA réelle.

## Soulframe — Chapter Reveal

- `npm run verify` : format, typecheck, 136 tests et build réussis.
- Chromium, données fictives : conversation, thème clair/sombre et responsive 1440/1280/390 px. Motion Lab : bascule entre deux dates fictives, absence d'animation en mode désactivé, trois intensités et respect du mouvement réduit. Flashback : date du passé correcte, saut temporel d'un jour confirmé et affiché, retour au récit principal avec sa date intacte. Aucune erreur JavaScript. Aucun appel de génération IA ni mesure de latence.

## Soulframe — Motion V1

- `npm run verify` : format, typecheck, 136 tests et build réussis. Build Vite avec avertissements de directives client de Motion ; pas d’erreur. Dépendances locales identiques aux versions et intégrités déjà utilisées dans le prototype, installation fraîche depuis npm à vérifier sur la machine de la PO (registre indisponible ici).
- Chromium avec fixtures et base temporaire : captures avant/après de la conversation, popup, portrait, thème clair/sombre et flashback ; brouillon conservé lors de la bascule immersive et de l’annulation du sélecteur. Motion Lab : trois intensités, persistance après rechargement, exécution et nettoyage de GSAP, mouvement réduit dynamique, navigation et responsive 1440/1280/390 px sans débordement horizontal ni erreur JavaScript. Aucune génération réelle ni mesure de latence Ollama pour ce lot.

## Soulframe — Creator Studio

- `npm run verify` : format, typecheck, tests et build réussis. Aucun changement de schéma.
- Chromium sur base temporaire : navigation entre quatre chapitres, aperçu du nom et de l’avatar en direct, sélection de traits et exclusion des opposés, conservation du texte libre, du passé et des secrets, enregistrement de l’image, thèmes clair/sombre et absence de débordement horizontal à 1440, 1280 et 390 px. Aucune erreur JavaScript. Recette PO avec données locales à effectuer.

## Soulframe — lisibilité des souvenirs

- `npm run verify` : 136 tests, formatage, typecheck et build réussis. Indication d'éligibilité issue du champ API existant ; aucun changement métier. Pas de nouvelle capture navigateur.

## Soulframe — histoire et continuité, 30 décembre 2026

- `npm run verify` : 136 tests réussis, formatage, typecheck et build web validés.
- Chromium sur base temporaire : quatre engagements (échu, proche, futur et non daté), compteurs, saut temporel avec confirmation obligatoire, maintien des engagements ouverts, flashbacks triés et édition préremplie. Captures bureau, portable et mobile ; absence de débordement horizontal et d'erreurs JavaScript, menu rétracté sur mobile.
- Parcours DOM simulé : six rubriques, brouillons, autonomie, synthèses, édition du flashback et navigation pendant génération vérifiés. Aucune migration, dépendance ou modification de prompt. Ollama réel et Windows non testés.

## Soulframe — conversation et immersion, 30 décembre 2026

- `npm run verify` : 136 tests réussis, formatage, typecheck et build web validés.
- Chromium réel : captures avant/après sur base temporaire, 1440 × 900, 1280 × 720 et 390 × 844. Vérification du portrait rétractable, brouillon conservé, insertion de pensée, formats mixtes, présence filtrée, changement de récit, date et lieu du flashback, absence de débordement horizontal et composer visible sur mobile.
- Parcours DOM simulé : navigation pendant la génération, isolation, reprise, autonomie, flashbacks, synthèses et formulaires validés. Ollama réel et PC Windows non testés.
- Aucun changement de schéma ni de prompt. Le téléphone interactif n'est pas livré dans ce lot.

## Soulframe — galeries et menu, 30 décembre 2026

- `npm run verify` : 136 tests réussis, formatage, typecheck et build web validés.
- Chromium réel (base temporaire) : absence de bordure sous le logo, sélection de portrait, recherche personnage, bascule Casting/Collection, sélection de persona, changement du défaut avec préservation du profil, ouverture de l'éditeur et navigation responsive sans débordement horizontal ni erreur JavaScript. Captures inspectées sur bureau ; fixtures sans avatar.
- Aucun changement de schéma ni de modèle IA.

## Soulframe — intégration des fondations, 30 décembre 2026

- `npm run verify` : 136 tests réussis, formatage, typecheck et build web validés.
- Chromium réel : captures avant/après sur base SQLite temporaire et fixtures fictives, à 1440 × 900, 1280 × 720 et 390 × 844. Navigation personnages/personas, repli et réouverture du menu, absence de débordement horizontal et d'erreurs JavaScript vérifiés.
- Parcours DOM simulé : navigation pendant ouverture et réponse lente, isolation, brouillons, flashbacks, autonomie, synthèses et formulaires réussis. Ollama réel et PC Windows non testés.
- Lot visuel uniquement, aucune migration, aucune nouvelle dépendance. Le menu mobile reste repliable via son bouton existant ; galerie éditoriale et tiroir mobile sont des lots ultérieurs.

## Fondations UI — 30 décembre 2026

- `npm run verify` : 136 tests réussis, formatage, typecheck et build web validés.
- Parcours DOM simulé : navigation, formulaires, toasts, flashbacks et génération simulée réussis. Les tokens CSS extraits reprennent les valeurs effectives précédentes.
- Capture dans Chromium non réalisée : exécutable absent dans l'environnement. Aucun contrôle pixel revendiqué.
- Figma : 3 collections, 27 variables dont 13 alias sémantiques et 7 styles de texte Inter créés dans le fichier de fondations ; pas encore de refonte d'écran.

Mis à jour le 19 octobre 2026. Les résultats ci-dessous proviennent des exécutions
Codex et des sorties locales partagées par l'utilisatrice. Les dates précises ne
sont pas attribuées lorsque seul l'ordre des échanges est connu.

## Contrôles de référence

| Commande | Dernier résultat observé | Contexte |
| --- | --- | --- |
| `npm run test:memory` | 72 réussis dans Codex ; dernière exécution Windows partagée : 31 réussis | Bases temporaires, sans Ollama |
| `npm run format:check` | Réussi après correctif des fins de ligne | Codex et Windows |
| `npm run typecheck` | Réussi | Codex et Windows |
| `npm run db:check` | Codex : version 6, intégrité `ok`, zéro erreur, 41 tables/vues ; dernière preuve Windows : version 2 | Bases distinctes |
| `npm run chat:prompt -- 1` | Identifiants `[1]`, souvenir présent dans le system prompt | Base Windows de l'utilisatrice |

Ces résultats décrivent les versions testées, pas une garantie automatique sur les
modifications futures. Les bases locales et cloud sont différentes.

## Historique des étapes

### 1. Mise en place du socle cloud

- Node.js 24, dépendances verrouillées, types et SQLite vérifiés.
- Initialisation répétable testée sur une base de démonstration séparée.
- Routes HTTP et validation des entrées vérifiées.
- Ollama absent dans l'environnement cloud ; les téléchargements initialement
  tentés ont rencontré des refus réseau HTTP 403.
- Cela ne décrit pas la machine Windows, où Ollama a ensuite fonctionné.

### 2. Protection des dates — `aea5af9`

Six tests : préférence sans date, date explicite, date différente des sources,
expressions vagues, heure sans invention de jour/secondes/fuseau, timestamp explicite
et valeur null. Formatage et types réussis. Preview conservé.

### 3. Workflow de review — `cd99f52`

La suite passe à 14 tests : migration préservant les anciennes lignes, propositions,
sources, acceptation/correction/refus, historique, déduplication, rollback,
isolation des sources, entrées invalides, lot vide et panne de génération simulée.

Essais réels sur la base Windows, avec `mistral-small3.2:24b` :

| Étape | Observation |
| --- | --- |
| Première proposition | Un souvenir créé, ID 1, pending, source message 5, date null, importance 3 |
| Contenu | Préférence pour les lieux calmes lors de prochains rendez-vous |
| Acceptation | Statut accepted ; décision et textes avant/après conservés |
| Consultation | Souvenir accepté, source et historique retrouvés |
| Nouvelle extraction | `createdCount: 0`, `duplicateCount: 1` ; souvenir accepté conservé |

La première extraction a pris environ 139 secondes et la réextraction environ
123 secondes. Ce sont deux observations locales, pas un benchmark.

**Limite :** correction et refus ont été testés automatiquement, mais aucun essai
manuel correspondant sur la vraie base n'a été partagé.

### 4. Récupération mémoire v1 — `e4a39ba`

La suite passe à 29 tests. Les 15 nouveaux cas couvrent :

- acceptés et corrigés dans le prompt, sans texte original erroné ni métadonnées internes ;
- exclusion de chaque statut non validé et de chaque cycle inactif ;
- isolation de tous les rattachements pour tous les scopes ;
- rattachement obligatoire, relation absente et scopes sans restrictions supplémentaires ;
- accents, apostrophes et recherche titre/contenu/mots-clés ;
- FTS `OR` lorsqu'un seul terme correspond ;
- fallback d'importance 3 sans mot significatif partagé et requêtes vides/inexploitables ;
- déduplication FTS/fallback, classement stable et limites de nombre/caractères ;
- absence de section sans souvenir pertinent ;
- récupération en lecture seule ;
- prompt sortant de l'endpoint streaming avec transport Ollama simulé ;
- identifiants affichés avant le prompt par le script sans Ollama ;
- date et messages récents préservés.

Sur Windows, `chat:prompt -- 1` sélectionne réellement le souvenir 1 et l'inclut
sous `SOUVENIRS VALIDÉS PERTINENTS`.

### 5. Formatage Windows/Linux — `e306d49`

Le premier `format:check` local signalait 13 fichiers, malgré les contrôles réussis
sous Linux. Le problème a été reproduit avec des fins de ligne CRLF. La configuration
Prettier `endOfLine: auto` a été ajoutée ; contrôle réussi ensuite sur Windows.
Aucun changement de base nécessaire.

### 6. Réponse réelle du personnage avec mémoire

Message envoyé à l'endpoint de conversation :

> Tu proposerais quel genre de lieu pour notre prochaine sortie ?

Le modèle a proposé une librairie tranquille avec coin café ou un parc paisible,
sans mentionner le mécanisme mémoire. Le streaming a fonctionné.

**Portée de la preuve :** la réponse est cohérente avec le souvenir validé, mais la
préférence figurait aussi dans les messages récents. Cet essai ne démontre pas à
lui seul un rappel reposant exclusivement sur la mémoire récupérée. Voir V01.

## 17 octobre 2026 — V01 : mémoire hors des messages récents

Deux tests supplémentaires utilisent une base temporaire et une vraie fenêtre de
12 messages : le message source est suivi de 14 messages neutres et n'est donc
plus chargé dans les messages récents.

- Sans récupération, le fait ancien est absent du prompt ; avec récupération,
  le souvenir accepté d'importance 3 revient par fallback.
- Une proposition en attente reste exclue ; après correction explicite, seul le
  contenu corrigé est injecté. Source et review conservent le texte original.

Résultat : 31 tests réussis, formatage et types réussis ; `db:check` confirme la
version 2, l'intégrité correcte et aucune erreur de clé étrangère. Aucun changement
du code applicatif, du schéma ou des données personnelles.

Cela démontre la construction du contexte sans l'appui des messages récents,
mais pas encore l'exploitation du souvenir par un vrai Ollama dans ce scénario.
L'essai local correspondant reste à effectuer ; V01 n'est pas clos entièrement.

## Rejouer les contrôles

Depuis la racine du dépôt :

```sh
npm run test:memory
npm run format:check
npm run typecheck
npm run db:check
npm run chat:prompt -- 1 "Où souhaiterais-tu passer la soirée ?"
```

Les tests automatisés créent leurs propres bases temporaires et ne nécessitent
pas Ollama. `db:check` et `chat:prompt` utilisent la base sélectionnée par
`CHARACTER_CHAT_DB`, ou la base locale par défaut ; la conversation 1 doit exister
pour l'aperçu. Pour les requêtes HTTP réelles, démarrer l'API et Ollama.

Les appels de proposition/review/conversation écrivent dans la base : utiliser une
base de test séparée pour les scénarios expérimentaux. Ne pas supprimer la base
personnelle ni répéter le seed sur celle-ci pour préparer un test.

## Modèle d'entrée pour une prochaine validation

- Date et commit :
- Tâche du backlog :
- Environnement : Codex / Windows / autre ; vraie base ou base temporaire.
- Dépendances : vrai Ollama ou transport simulé ; modèle si applicable.
- Commande ou scénario :
- Attendu :
- Observé :
- Verdict : réussi / échoué / ignoré / non exécuté.
- Limites et action suivante :


## 17 octobre 2026 — première web app

React/Vite ajouté avec deux routes de lecture pour lister les conversations et
leurs messages courants (corrections de messages respectées). La suite compte
32 tests ; le nouveau test HTTP vérifie aussi les accents, une apostrophe,
les caractères japonais et un emoji. Le contrôle TypeScript couvre l'interface.

Parcours Chromium sur base temporaire et transport de génération simulé :
chargement d'une conversation, envoi UTF-8, réponse en streaming, extraction,
correction avec motif, acceptation, refus avec motif, filtres, récupération après
une erreur de génération simulée, consultation de l'historique et affichage mobile sans
débordement horizontal. Aucune erreur JavaScript observée. Compilation web réussie.
Ces essais ne remplacent pas la vérification locale avec le vrai Ollama.

Aucune migration de schéma, aucun seed dans la base personnelle, aucune réécriture
des messages existants. L'encodage des anciennes sources affichées avec `�`
reste à diagnostiquer séparément (V02).


## 17 octobre 2026 — fiches personnage et nouvelles histoires

Six tests supplémentaires, sans Ollama : création HTTP avec accents, restitution
de la fiche et de l'exemple ; versions originales inchangées ; sélection du seul
exemple courant dans le prompt ; persona existant et relations/scènes séparées ;
validation des entrées et existence ; rollback d'une modification de fiche ou de
la création d'histoire après erreur. Total : 38 tests réussis.

Les réponses idéales sont maintenant fournies au modèle comme exemples de style
explicitement fictifs. Les modifications du socle s'appliquent aux prochaines
réponses sans réécrire les messages déjà enregistrés. Aucun changement de schéma.

Parcours Chromium sur base temporaire : création d’Élise avec exemple de dialogue,
modification en version 2, départ d'histoire bloqué avant enregistrement des
modifications, création d'un nouveau persona, relation et scène, ouverture du chat,
envoi et réponse simulée, rechargement et persistance de la fiche. Vue mobile sans
débordement et aucune erreur JavaScript observée. La fidélité de la personnalité
avec le vrai Ollama reste une vérification locale à effectuer.


## 17 octobre 2026 — navigation centrée sur les personnages

Un test HTTP supplémentaire vérifie que chaque échange est associé au personnage
chargé dans le contexte, avec plusieurs histoires pour un même personnage et un
second personnage distinct. Total : 39 tests.

Parcours Chromium sur base temporaire : sélection d'un personnage, choix entre
ses deux histoires, absence des histoires d'un autre personnage, streaming simulé,
souvenirs et retour aux échanges, fiche d'un personnage sans histoire, renommage
répercuté dans la navigation, affichage mobile sans débordement. Au changement de
personnage, les anciens messages/souvenirs sont masqués immédiatement ; les réponses
de chargement annulées ne peuvent pas repeupler le nouvel espace. Aucune erreur
JavaScript observée. Le slogan et le pictogramme de marque ont été retirés.
Aucune migration ni suppression ou réécriture des données existantes.


## 17 octobre 2026 — fiche étendue, galerie et réactivité

Quatre nouveaux tests : genre et apparence avec exemples multiples versionnés,
limite de trois exemples injectés et validation stricte ; images binaires et avatar
isolé par personnage, faux formats/SVG refusés ; modèle transmis à Ollama simulé et
en-têtes reçus avant le premier texte ; migration v2 → v3 répétable préservant les
données et anciens chemins d'avatar. La migration directe v1 → v3 est aussi testée.
Total : 43 tests réussis.

Parcours Chromium : canevas de création présent, sélection Homme, deux exemples,
fiche dépassant 1 000 px de large sur une fenêtre de 1 500 px, import de deux PNG,
choix d'avatar visible dans la navigation, rechargement conservant genre, exemples
et images, absence de débordement mobile et d'erreur JavaScript. Base temporaire.
Aucune génération d'image ni mesure de vitesse réelle sur Ollama effectuée.


## 17 octobre 2026 — création guidée et analyse visuelle

Cinq tests supplémentaires : détection de la vision par capacités avec erreurs
partielles ; envoi multi-images et description proposée ; refus des modèles texte,
entrées invalides et réponses vides ; indisponibilité d'Ollama sans invention de
résultat ; composition contextualisée de la personnalité. Modèle et transport
simulés pour les essais vision. Total : 48 tests réussis.

Parcours Chromium sur base temporaire : ajout de dix PNG avant création, sélection
du cinquième comme avatar, analyse simulée des dix vues, apparence initiale inchangée
avant clic d'application, guide de personnalité appliqué explicitement, sauvegarde
et rechargement des dix images et de la fiche. Aucun débordement mobile ni erreur
JavaScript observé. L'analyse réelle et la qualité de la description restent à
vérifier sur les références de l'utilisatrice et son modèle vision. Aucun changement
de schéma depuis v3. L'analyse ne constitue pas une génération d'image.


## 18 octobre 2026 — apparence détaillée et suppression du doublon

Le canevas copiable n'est plus réaffiché en doublon de l'apparence. Le prompt vision
demande sept rubriques d'observations physiques et une description développée si
les vues le permettent. Budget de sortie augmenté à 1 400 tokens, sans compléter
les détails inconnus. Nouveau test : réponse interrompue par la limite du modèle
refusée comme proposition complète. Total : 49 tests réussis ; formatage, types,
compilation et intégrité SQLite réussis. Aucun essai visuel réel supplémentaire
ni réécriture des descriptions enregistrées.

## Évolution et liste de chats — 18 octobre 2026

- Quatre tests supplémentaires : dernier message effectif du bon personnage, correction et absence de message ; bilans successifs et isolation du prompt ; activité et souvenirs validés ; validation HTTP et rollback transactionnel.
- `test:memory` : 53/53 ; `format:check`, `typecheck`, `web:build` et `db:check` réussis. Schéma inchangé v3, intégrité ok, zéro erreur de clé étrangère.
- Chromium sur base temporaire : aperçu du dernier message, ouverture du suivi, création de deux bilans, affichage de l’historique ; largeur mobile 390 px sans débordement et aucune erreur JavaScript. Aucun appel Ollama dans ce parcours.

Vérification locale : ouvrir Tous les personnages → Évolution, sélectionner une histoire, puis Décrire son évolution. Enregistrer deux bilans et consulter les versions précédentes. Changer d’histoire : son état reste séparé. Les souvenirs acceptés ou corrigés apparaissent après actualisation ; les propositions en attente sont exclues. La fiche de départ reste conservée.

## Historique de fiche et apparence automatique — 18 octobre 2026

- 54 tests passent. Le nouveau test HTTP consulte une ancienne fiche avec son ancien nom et ses exemples, la restaure en version 3 et vérifie la conservation de la version 2, ainsi que les erreurs 400/404/405.
- Formatage, TypeScript, compilation web et intégrité SQLite réussis, sans migration.
- Vérification manuelle locale : enregistrer la fiche et lire la confirmation près du bouton ; analyser une référence, relire Apparence physique puis enregistrer. Ouvrir Versions conservées → Consulter → Restaurer dans le formulaire → Enregistrer. La restauration ne concerne pas la galerie, l’avatar ou les bilans d’évolution.
- Chromium : confirmation visible, analyse simulée remplissant automatiquement le champ, consultation de la version 1 puis restauration enregistrée en version 3 ; aucune erreur JavaScript. Le vrai modèle Ollama reste à tester localement.

## Avatar, archivage et personas — 18 octobre 2026

- 57 tests automatisés réussis. Cadrage : valeurs invalides refusées, réglages conservés et octets de l’image inchangés. Archivage : nom exact requis, disparition des listes actives puis restauration, versions et conversations intactes. Personas : création/édition, défaut unique, description dans le prompt, validation et erreurs sans altération.
- Migration v1/v2 → v4 répétable, données existantes conservées et cadrage centré par défaut. `db:init`, `format:check`, `typecheck`, `web:build` et `db:check` réussis : schéma 4, intégrité ok, zéro erreur de clé étrangère.
- Chromium sur base temporaire : création d’un persona par défaut puis présélection au début d’une histoire ; avatar cadré, enregistré et retrouvé dans la liste ; confirmation de suppression inactive avant saisie du nom ; archivage puis restauration. Écran mobile 390 px sans débordement et aucune erreur JavaScript. Aucun appel Ollama nécessaire.

Parcours local : arrêter les serveurs, récupérer main et lancer `npm run db:init`. Dans la fiche choisir une image comme avatar, régler le cadrage puis enregistrer. Créer sa fiche dans Mes personas et la choisir lors d’une nouvelle histoire. Depuis Tous les personnages, Supprimer demande le nom exact ; Voir les personnages archivés permet de restaurer. L’édition d’un persona modifie ses prochaines réponses dans toutes les histoires qui l’utilisent ; les anciens messages restent inchangés.

## Menu repliable — 19 octobre 2026

- `format:check`, `typecheck` et `web:build` réussis ; changement limité à l’interface, sans écriture SQLite.
- Chromium : nouvelles entrées Personnages/Personas, pied Local & personnel absent ; masquer puis afficher le menu, largeur du contenu augmentée, préférence conservée au rechargement, navigation Personas intacte et écran mobile 390 px sans débordement. Aucune erreur JavaScript.
- Le bouton reste accessible dans l’en-tête lorsque le menu est masqué ; il expose son état via `aria-expanded`. Si le stockage local est bloqué, le bouton reste fonctionnel pendant la session.

## Ajustements de navigation — 19 octobre 2026

- Formatage, TypeScript et compilation web réussis.
- Chromium : icône seule dans la sidebar, réouverture depuis la bande repliée ; bouton Créer un personnage dans l’en-tête uniquement sur la liste ; archives ouvertes, fermées et rouvertes ; ordre des actions Évolution / Modifier / Supprimer ; retour du formulaire à la liste et écran 390 px sans débordement, aucune erreur JavaScript.
- Aucun changement de schéma ou de données.

## Persona détaillé — 19 octobre 2026

- 59 tests automatisés réussis. Nouveaux tests : fiche détaillée relue sans perte, anciennes préférences conservées, anciens clients sans champ profile compatibles, contenu transmis au prompt du bon persona avec règles d’autonomie et de connaissance ; champs invalides refusés et rollback complet sur erreur SQL (y compris le choix par défaut).
- Formatage, TypeScript, compilation web et intégrité SQLite réussis. Schéma inchangé v4, aucune migration. La fiche structurée utilise preferences_json.profile sans remplacer les autres préférences.
- Vérification locale : Personas → choisir une fiche existante, retrouver son ancienne description dans Présentation générale. Compléter passé et présent séparément, utiliser le guide de personnalité, enregistrer, puis retrouver les champs après rechargement. Commencer une histoire avec ce persona et vérifier `chat:prompt` : fiche détaillée présente, champs vides absents. Les mises à jour concernent toutes les histoires utilisant ce même persona.
- Chromium sur base temporaire : passé/présent et apparence remplis, personnalité construite avec le guide, enregistrement puis rechargement sans perte ; annulation du changement de fiche avec brouillon, largeur mobile 390 px sans débordement et aucune erreur JavaScript. Aucun appel Ollama réel dans ce parcours.

## Galerie du persona — 19 octobre 2026

- 62 tests automatisés passent. Nouveaux scénarios : image binaire relue à l’identique, séparation personnages/personas et entre personas, avatar et cadrage retrouvés dans la liste et les messages, images absentes du prompt de chat, formats/identifiants invalides refusés, quota de 20 références, échec SQL annulé.
- Migration v4 → v5 répétable testée avec descriptions, préférences et images de personnages préexistantes ; aucune perte. Les migrations v1/v2 → v5 passent aussi. `db:init`, `db:check`, `format:check`, `typecheck` et `web:build` réussis : schéma 5, intégrité ok, zéro erreur de clé étrangère, 40 tables/vues.
- Chromium sur base temporaire : trois images préparées avant création, avatar choisi et cadré ; panne simulée au deuxième import puis reprise sans doublon ; analyse vision simulée remplissant l’apparence ; rechargement conservant galerie et cadrage ; avatar affiché sur le message du persona, mobile 390 px sans débordement et aucune erreur JavaScript. Aucun Ollama réel utilisé pour cette vérification.

Parcours local : arrêter les serveurs, récupérer main puis lancer `npm run db:init`. Dans Personas, choisir sa fiche, ajouter ses images, choisir l’avatar et régler le cadrage avant Enregistrer mon persona. Les fichiers restent locaux ; l’analyse visuelle est déclenchée uniquement par son bouton. La description générée reste un brouillon à relire et enregistrer. Les images ne sont pas envoyées automatiquement dans les conversations.

## Choix visuel du persona — 19 octobre 2026

- `format:check`, `typecheck` et `web:build` réussis ; interface uniquement, sans migration.
- Chromium sur base temporaire : avatar avec cadrage conservé, initiale sans image, sélection unique et présélection initiale ; option créer un persona et retour à une fiche existante ; création d’histoire transmettant l’identifiant du persona sélectionné. Écran 390 px sans débordement et aucune erreur JavaScript.

## Histoire modifiable et longs échanges — 19 octobre 2026

- 67 tests passent. Nouveaux scénarios : versions du point de départ, correction/restauration sans modifier les messages ni une autre histoire ; récapitulatif conservé au-delà des 12 échanges récents ; scènes versionnées et suivi indépendant ; validation stricte, conflits 409 et annulation des écritures sur échec SQL ; pagination d’une archive de 501 messages avec correction, arrivée d’un nouveau message entre deux pages, absence de doublons et conservation de l’archive.
- Migration v5 → v6 répétable : première scène récupérée comme point de départ, dernière scène et messages conservés. Les migrations depuis v1/v2/v4 passent aussi. `db:init`, `db:check`, `format:check`, `typecheck` et `web:build` réussis : schéma 6, intégrité ok, zéro erreur de clé étrangère, 41 tables/vues.
- Chromium sur base temporaire : accès depuis une fiche puis depuis le chat ; correction, restauration en nouvelle version et conservation du brouillon de l’autre section ; suivi actuel conservé. Archive de 250 messages : 50 affichés initialement, 100 après chargement précédent, puis 102 après envoi et réponse simulée sans perdre les messages chargés. Écran 390 px sans débordement et aucune erreur JavaScript. Aucun appel Ollama réel dans ce parcours.

Parcours local : arrêter les serveurs, récupérer main puis `npm run db:init`. Ouvrir une fiche → Histoires de ce personnage → Histoire, ou le bouton Histoire du chat. Corriger le point de départ et enregistrer. Renseigner lieu actuel et récapitulatif, enregistrer le suivi, vérifier les deux historiques. Recharger une version ne l’applique qu’après enregistrement et crée une nouvelle version. L’archive reste consultable avec Afficher les messages précédents. Le récapitulatif est manuel ; l’archive complète n’est pas automatiquement envoyée au modèle.

## Premier message du personnage — 19 octobre 2026

- 72 tests passent. Cinq scénarios ajoutés : contexte et modèle transmis, un seul message character sans fausse parole du persona ; panne/flux vide ou incomplet/limite de génération sans écriture et nouvelle tentative possible ; double lancement et envoi humain simultané refusés ; conflit avec une écriture externe et rollback SQLite ; identifiants, JSON, modèle, méthode, existence et lecture seule validés avant l’appel au modèle.
- `format:check`, `typecheck`, `web:build` et `db:check` réussis. Schéma inchangé v6, intégrité ok, zéro erreur de clé étrangère.
- Chromium sur base temporaire avec transport Ollama simulé : ouverture automatique d’une histoire vide déjà créée, panne puis relance manuelle, absence de deuxième ouverture après rechargement ; création d’une nouvelle histoire depuis la fiche et ouverture automatique, aucun message persona fabriqué. Mobile 390 px sans débordement et aucune erreur JavaScript. Le modèle réel reste à vérifier localement.

L’ouverture n’est lancée qu’après lecture réussie de l’historique vide d’une conversation active. Les autres histoires et les conversations déjà commencées restent intactes. Le texte complet est enregistré avant la fin du flux HTTP, avec metadata kind=story_opening. Une erreur de génération laisse l’archive vide et propose Lancer le premier message.

## Navigation pendant une ouverture — 29 décembre 2026

- Correctif : le chargement de l’historique et l’ouverture automatique ne verrouillent plus la navigation. Une ouverture continue en arrière-plan et son texte et ses erreurs sont associés à sa conversation. Les autres générations restent protégées par le verrou existant.
- Parcours sur base SQLite temporaire, serveur réel, bundle React de production dans un DOM simulé (Happy DOM) et Ollama simulé : ouverture volontairement retardée ; accès à Personas, changement de personnage et d’histoire ; retour à l’histoire ouverte avec son message enregistré, sans doublon ; deux ouvertures successives non concurrentes ; échec dans une histoire sans erreur dans l’autre ; reprise manuelle réussie.
- À vérifier sur Windows avec Ollama réel : ouvrir une histoire vide, cliquer sur Personnages ou Personas pendant l’attente, puis revenir à l’histoire. Le premier message doit apparaître uniquement dans celle-ci. Le navigateur Chromium n’était pas disponible dans l’environnement de validation ; le test d’interface ci-dessus utilise un DOM simulé.
- Aucun changement de schéma ni de données existantes.
- `format:check`, `typecheck`, `test:memory` (72/72) et `web:build` réussis.

## Lanceur local et mise à jour — 29 décembre 2026

- `npm run test:launcher` : dépôt Git temporaire avec origine locale, API réelle, Ollama et processus Vite simulés. Démarrage, surveillance des fichiers, refus du dépôt modifié, absence de redémarrage si déjà à jour, attente d'une requête lente avant l'avance rapide Git, redémarrage des services, conservation d'une ligne SQLite et intégrité, commandes `r` et `q`.
- Essai complémentaire avec le vrai Vite et l'API sur une base temporaire : index web et requête API via le proxy accessibles, arrêt propre par `q`.
- Aucune migration supplémentaire ni nouvelle dépendance. Utilisation sous Windows/Git Bash à confirmer sur le PC de l'utilisatrice.
- `format:check`, `typecheck`, `test:memory` (72/72), `test:launcher` et `web:build` réussis.

## Diagnostics locaux — 29 décembre 2026

- Tests HTTP avec API Ollama simulée : statistiques de dialogue, d'ouverture et d'extraction mémoire, historique persistant, limite des 200 entrées, calcul des durées et de la vitesse, mesures manquantes non inventées, panne préservant l'historique et absence de contenu privé dans le rapport.
- Parcours du bundle de production dans un DOM simulé : ouverture de Diagnostics, mesure CPU et temps de contexte affichés, téléchargement JSON identique au rapport API, retour au menu précédent.
- Aucun changement de schéma principal ni ajout de dépendance. Les mesures réelles de performance restent à collecter sur le PC Windows.
- `format:check`, `typecheck`, `test:memory` (74/74), `test:launcher` et `web:build` réussis.

## Conventions de dialogue et recherche hybride

- 87 tests passent : indexation BGE-M3 simulée, cache et invalidation, isolation, rappel par sens sans mot commun, indisponibilité du modèle, parcours HTTP et exclusion des pensées et SMS privés du contexte transmis.
- Bundle React vérifié avec un DOM simulé : quatre boutons et leurs libellés accessibles, insertion d'une pensée sans envoi et affichage du statut de l'index.
- Aucun changement de schéma. La pertinence réelle et le coût de chargement de BGE-M3 restent à mesurer sur le PC Windows avec Ollama.

## Vue conversation compacte

- TypeScript, compilation web et parcours DOM simulé réussis : en-tête compact conservant nom, histoire et persona, quatre icônes sous la saisie, infobulles et insertion de pensée sans envoi ; raccourcis clavier préservés. Aucun changement de données ou de génération.

## Autonomie V1

- 92 tests réussis : rythme et échéances fictives, isolation des histoires, conservation des projets anciens, import d'une promesse validée et déduplication, une seule génération par réponse, continuation sans message persona, refus des écritures simultanées, flux incomplet ou tronqué sans message d'initiative enregistré et nouvelle tentative possible.
- TypeScript, compilation web et parcours DOM simulé réussis : changement de rythme, persistance, bouton de continuation et affichage d'un seul nouveau message personnage. Les essais qualitatifs avec Ollama réel restent nécessaires ; les choix d'orientation n'imposent pas de résultat à la génération. Pas de migration : tables et métadonnées existantes.

## Motion V3 — navigation et galeries

- `npm run verify` : 140 tests réussis, typecheck et build web.
- Chromium avec données fictives : galeries, formulaire persona, thèmes clair et sombre, responsive, stabilité du cadre de carte au survol, absence de capture du pointeur par les décorations, sélection et préférences de mouvement. Motion Lab vérifié ; le balayage du header est absent de la navigation réelle.
- La perception des mouvements sur Windows et la recette visuelle finale restent à confirmer par la PO.

## Motion V4 — conversation

- `npm run verify` : format, typecheck, 140 tests réussis, build web.
- Chromium avec serveur et base temporaires, modèle simulé par flux de fragments : attente sans bulle vide, une animation par nouveau message, curseur pendant la génération, aucun doublon lors de la reprise après panne avec message enregistré, brouillon préservé pendant navigation, mouvement réduit et absence de relance d'animations historiques.
- Captures avant/après 1440 × 900, 1280 × 720 et 390 × 844 ; thèmes clair/sombre, portrait, formats narratifs, téléphone et changement de flashback vérifiés. Recette avec moteur réel sur Windows à confirmer.
