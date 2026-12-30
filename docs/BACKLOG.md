# Backlog — Ollama SimChat

Mis à jour le 29 décembre 2026 à partir du dépôt et des résultats partagés dans le chat.

**Statuts :** livré = implémenté ; à vérifier = validation complémentaire ;
proposé = idée non encore engagée. Les priorités proposées restent à arbitrer.

## Livré

- Motion Lab : cause du mode statique affichée, dérogation locale volontaire au mouvement réduit, mode Désactivé toujours prioritaire. Effets de navigation rejouables et préférences incluses dans l'export des diagnostics sans contenu narratif.

- Correctif recette : contexte allégé déterministe pour fiches et continuité très longues (originaux conservés, limites et traits prioritaires), reprise sans renvoi si le message est déjà enregistré, Editorial Cut déclenché également par la navigation avec durée plus perceptible. À mesurer avec Nemotron sur Windows ; aucun changement de schéma.

- Soulframe : Smartphone V2, initiatives du personnage principal après un saut temporel confirmé. Autonomie, échéances, délai fictif, SMS non lus et réservation unique par saut limitent les appels IA. Migration v16. Les initiatives secondaires, l’import des anciens SMS et l’apprentissage durable privé restent à développer.
- Soulframe : Smartphone V1 intégré après validation. Contacts du récit (principal et secondaires non archivés, même absents), échanges privés persistés, trace chronologique cliquable, notification sur réponse reçue téléphone fermé, compteur, lecture et brouillons locaux. Génération à la demande et rappel réservé au destinataire, migration v15.

- Soulframe : conversation pleine largeur (bulles longues jusqu'à 94 %, saisie sans plafond) et icônes de formatage contrastées en Citrus/graphite dans les deux thèmes. Aucun changement de données ou de génération.

- Soulframe : Motion V2 — Editorial Cut (concept A validé). Balayage diagonal 2D limité au header, 320 ms en cinématique, 140 ms en minimal, sans mouvement si désactivé. Aucune dépendance supplémentaire. Three.js / Fragment Depth explicitement reporté à une éventuelle phase ultérieure, non prioritaire.

- Soulframe : Chapter Reveal, repère compact du type de récit et de son horloge fictive dans l'en-tête. Transition sur changement de récit ou saut temporel, aperçu dans Motion Lab et respect du mouvement réduit. Aucun changement de données ni d'appel IA.

- Soulframe : Motion Lab et animation V1 (direction du prototype V5 approuvé). Navigation, titre, popup, portrait et changement de récit en fragments Citrus/lavande ; intensité locale Cinématique / Minimal / Désactivé, mouvement réduit prioritaire. Three.js reste à évaluer en aperçu facultatif, hors du chat.

- Soulframe : Creator Studio, concept A V2 approuvé. Formulaire persona en quatre chapitres, aperçu du brouillon et de l’avatar, traits compatibles sans plafond artificiel, détails facultatifs repliables, navigation et transitions légères. Aucun changement de schéma ni de moteur.

- Soulframe : statuts des souvenirs harmonisés avec la palette Citrus et indication explicite de leur éligibilité au rappel (sans modifier la sélection effective).

- Soulframe, lot 4 (30 décembre 2026) : horloge narrative et indicateurs d'échéances, agenda priorisé avec états explicites, réglages et sauts temporels repliables, épisodes du passé triés par date avec accent lavande et indication de l'épisode actif. Menu replié sur mobile dans Histoire. Contrats et données conservés.

- Soulframe, lot 3 (30 décembre 2026) : bandeau de scène et changement de récit groupé, portrait immersif compact et rétractable, formats narratifs distincts, saisie compacte et repli automatique du menu sur mobile. Lecture du contexte existant, aucun changement de stockage ou de génération. Téléphone interactif et nouveaux univers non inclus.

- Soulframe, lots 1 et 2 (30 décembre 2026) : palette Monochrome & Citrus, logo Fragments, navigation graphite sans séparateur sous le logo, contexte du récit, en-têtes et boutons. Galeries éditoriales, portrait sélectionnable, bascule Casting/Collection des personnages, édition séparée des personas et choix du rôle par défaut. Prototype V5 approuvé ; pas de migration, de changement de moteur ou de dépendances.

- Fondations UI : audit du code, design system V1, règles de contribution et centralisation sans changement intentionnel de la palette effective. Maquettes et refonte visuelle restent à valider.

- F45 : budget de contexte estimé pour les dialogues, compaction JSON, réduction optionnelle des exemples/souvenirs et diagnostic des omissions.
- F46 : synthèses cumulatives à la demande dans Histoire, sources, validation/correction/refus, versions conservées et invalidation après correction d’un message ; migration v7 et sauvegarde SQLite préalable. L'exécution hebdomadaire et la consolidation transversale restent à développer.

- F44 : politique locale de modèle unique pour dialogue, extraction et vision, libération des autres modèles avant génération, conservation du cache du modèle actif et sérialisation des flux ; désactivable par `SIMCHAT_SINGLE_MODEL=0`.

- F43 : harmonisation visuelle (contraste, typographie et navigation), recherche locale des personnages, chat à défilement indépendant avec saisie visible et actions narratives en italique ; aucune modification des messages stockés ni du backend.

- F42 : diagnostics locaux, historique des 200 dernières générations et export JSON technique explicite, sans données narratives ; comparaison des délais de lecture du contexte et de génération, allocation CPU/GPU estimée.

- F41 : lanceur local unique, surveillance du backend et actualisation Vite ; mise à jour Git à la demande par `u`, redémarrage après les requêtes en cours, protection des modifications locales et migrations au démarrage.

- F40 : navigation disponible pendant le chargement de l’historique et l’ouverture automatique ; texte, erreurs et rechargement isolés par conversation. Une seule ouverture à la fois, sans écriture de chat concurrente.

- F39 : ouverture automatique d’une conversation vide par le personnage, fondée sur les fiches et la scène ; streaming, reprise manuelle après panne, aucun faux message du persona, protection contre les doubles lancements et conservation après rechargement.

- F36 : accès Histoire depuis la fiche du personnage, le chat et sa navigation ; point de départ consultable, modifiable et restaurable avec versions conservées, sans réécriture des messages.
- F37 : suivi actuel par histoire (lieu, situation, atmosphère, récapitulatif manuel versionné) transmis au prompt ; ouverture historique distincte de la scène actuelle.
- F38 : longues conversations chargées par pages de 50, curseur stable et chargement des messages précédents ; messages déjà chargés conservés après streaming.

- F35 : choix du persona au départ d’une histoire par cartes avec avatar cadré, nom et sélection explicite ; initiale sans image et création de persona conservée.

- F34 : galerie et avatar du persona dans sa fiche, import avant création, cadrage position/zoom, description visuelle explicite et avatar dans la messagerie ; migration v5 non destructive, reprise des imports partiels et galeries isolées.

- F33 : persona détaillé (présentation, apparence, passé/présent séparés, personnalité guidée, valeurs, objectifs, fragilités, relations, limites, voix, habitudes et informations publiques/privées). Champs facultatifs, anciennes descriptions conservées et profil transmis uniquement aux histoires de ce persona, sans migration.

- F32 : repli du menu par icône près du nom de l’app, bande de réouverture, création dans l’en-tête, archives ouvrables/refermables et actions Évolution → Modifier → Supprimer.

- F31 : menu raccourci (« Personnages », « Personas »), retrait de Local & personnel, bouton masquer/afficher conservé après rechargement ; espace récupéré dans la messagerie, sans migration.

- F28 : avatars agrandis, cadrage position/zoom avec aperçu, image originale conservée, migration v4 non destructive.
- F29 : suppression par archivage avec nom exact obligatoire, liste des archives et restauration ; fiches, images, conversations et souvenirs conservés.
- F30 : Mes personas (création, édition, description, défaut), choix au départ d’une histoire et description incluse dans le contexte ; création en ligne conservée dans la transaction de l’histoire.

- F27 : confirmation d’enregistrement près du bouton, analyse visuelle appliquée directement au brouillon, consultation des anciennes fiches et restauration par nouvel enregistrement ; avatar et galerie restent séparés.

- F26 : liste de chats avec avatar agrandi et dernier message effectif ; évolution par histoire, activité, souvenirs validés et bilans manuels versionnés. Dernier bilan validé utilisé dans le contexte, sans modifier le socle initial.

| ID | Tâche | Preuve / référence |
| --- | --- | --- |
| F01 | Serveur TypeScript et API de conversation en streaming | Socle `702a5da` ; réponse réelle observée avec Ollama |
| F02 | Base SQLite, initialisation et inspection | Schéma v2, intégrité correcte et zéro erreur de clé étrangère |
| F03 | Extraction de souvenirs en preview | Script `memory:propose`, exécuté avec Mistral 24B |
| F04 | Empêcher les dates d'événement sans preuve dans les sources | `aea5af9` ; six tests automatisés dédiés |
| F05 | Enregistrer les propositions et leurs messages sources | `cd99f52` ; endpoint testé avec Ollama sur Windows |
| F06 | Lister les souvenirs avec filtre de statut | `cd99f52` ; consultation du souvenir accepté 1 confirmée |
| F07 | Accepter, corriger, refuser et historiser les décisions | `cd99f52` ; automatisé pour les trois décisions, acceptation réelle confirmée |
| F08 | Déduplication exacte, y compris après validation | `cd99f52` ; réextraction réelle : zéro création, un doublon |
| F09 | Migration non destructive v1 → v2 | `cd99f52` ; tests de conservation et migration locale réussie |
| F10 | Recherche FTS `OR`, fallback importance ≥ 3, classement et limites | `e4a39ba` ; tests et aperçu local du souvenir 1 |
| F11 | Isolation stricte et exclusion des souvenirs non validés/inactifs | `e4a39ba` ; tests par scope et rattachement |
| F12 | Injecter les souvenirs sélectionnés dans le prompt de conversation | `e4a39ba` ; aperçu local et test HTTP avec transport simulé |
| F13 | Afficher les identifiants dans `chat:prompt`, sans Ollama | `e4a39ba` ; sortie locale `[1]` confirmée |
| F14 | Compatibilité du formatage Windows/Linux | `e306d49` ; `format:check` confirmé sur Windows après correction |
| F15 | Fiche projet, backlog et journal de tests | Documents du dossier `docs/` |
| F16 | Web app React/Vite locale : chat, historique, souvenirs, connexion | Compilation, tests API et parcours Chromium avec génération simulée |
| F17 | Création/édition manuelle de personnage et départ d’une histoire depuis la web app | Fiches versionnées, exemples de style, persona existant ou nouveau, histoire/relations/scène transactionnelles ; P02 livré pour ce périmètre |
| F18 | Navigation par personnage, histoires regroupées et habillage allégé | Suppression du slogan et du pictogramme ; historique chargé uniquement pour le personnage sélectionné |
| F19 | Fiche pleine largeur, choix homme/femme, modèle de description et exemples multiples | Données versionnées ; compatibilité avec les fiches existantes |
| F20 | Avatar et galerie de références locales | Migration v3 non destructive ; import et avatar vérifiés dans Chromium |
| F21 | Choix du modèle de dialogue et retour de streaming plus précoce | Modèles installés ; délai affiché ; effet réel sur la vitesse à mesurer sur Windows |
| F22 | Images préparées dans la fiche avant création et choix d’avatar à l’enregistrement | Dix références vérifiées dans Chromium ; reprise des ajouts après erreur partielle |
| F23 | Description physique proposée depuis les références | Détection des capacités vision, analyse explicite et application manuelle ; vrai Ollama à vérifier localement |
| F24 | Guide de personnalité contextualisé | Quatre dimensions, proposition éditable et application explicite, sans appel IA |
| F25 | Apparence détaillée en rubriques et suppression de l’affichage en doublon | Nouveau prompt vision ; descriptions actuelles conservées, qualité à vérifier sur les images réelles |

## À vérifier

| ID | Priorité proposée | Tâche | Critère de réussite |
| --- | --- | --- | --- |
| V01 | Haute | Isoler l'effet de la mémoire hors des messages récents | Deux tests automatisés réussis le 17 octobre : rappel hors fenêtre et correction ; essai réel Ollama hors fenêtre encore à faire |
| V02 | Haute | Diagnostiquer les caractères `�` dans les sources | Distinguer saisie, encodage HTTP, stockage et affichage ; nouvel échange accentué intact, sans réécrire les anciens messages |
| V03 | Moyenne | Tester correction et refus manuellement sur Windows | Propositions de test dédiées : historique avant/après correct et souvenir refusé exclu du prompt |
| V04 | Moyenne | Vérifier le style réel des réponses | Réponse naturelle respectant les consignes de longueur et d'actions ; l'essai actuel contient plusieurs actions |

## Proposé — pas encore implémenté

| ID | Priorité proposée | Tâche | Critère à préciser avant développement |
| --- | --- | --- | --- |
| P03 | Moyenne | Déduplication des reformulations | Détecter les propositions équivalentes sans fusionner des faits distincts |
| P04 | Moyenne | Sauvegarde et restauration de la base | Sauvegarde automatique avant migration et copie lisible testées ; interface de sauvegarde/restauration à définir |
| P05 | À définir | Statistiques de rappel | Définir quand comptabiliser une utilisation avant d'écrire `recall_count`/`last_recalled_at` |
| P10 | À définir | Génération d’images fidèle au personnage | Choisir le moteur, ses références d’identité et le passage conversation → scène visuelle ; aucune intégration IA image actuellement |
| P06 | Livré, à tester avec Ollama | Embeddings BGE-M3 et recherche hybride | Indexation locale manuelle ; comparer qualité et latence à FTS + fallback sur des scénarios reproductibles |
| P07 | Livré, à tester | Synthèses automatiques et contradictions | Synthèses cumulatives et rapports de contradictions versionnés ; comparaison locale en arrière-plan et décisions manuelles |
| P08 | À définir | Propositions automatiques d’évolution | V1 manuelle livrée ; définir les preuves, contradictions et validation avant toute synthèse IA |
| P09 | À définir | Souvenirs persona transversaux | Réévaluer explicitement les règles d'isolation avant tout assouplissement |

## Prochaine étape suggérée

Motion V3 : navigation et galeries animées, survols stabilisés et blocs de suivi révélés. Après recette PO, poursuivre les transitions narratives (changement de récit, arrivée d'un message, ouverture du téléphone), sans perturber la lecture ni ajouter de rendu 3D.

Motion V4 : animations conversationnelles et état de génération compact livrés. Recette PO sur Windows, puis transitions entre histoires et flashbacks ; smartphone et immersion ensuite. Aucune modification du moteur IA.

Priorité 1 : autonomie. V1 livrée : rythme par histoire, relance sans message persona, projets ouverts et horloge fictive manuelle. À tester avec Ollama réel ; à compléter ensuite par l'extraction/évolution automatique des engagements et le déclenchement d'événements sans intervention.

Priorité 2 : secondaires et apprentissage individuel durable livrés — observations filtrées, extraction incrémentale, maintenance inactive, sources, validation, historique, rappel lexical propre à chaque secondaire et détection approfondie des contradictions. À tester avec Ollama ; restent les scènes privées et les bilans périodiques individuels.

Priorité 3 : téléphone virtuel V2 livré ; recette qualitative avec les modèles locaux, import des SMS historiques, initiatives des secondaires et apprentissage durable spécifique restent à étudier. Tester également le budget de contexte et les embeddings sur Windows.
