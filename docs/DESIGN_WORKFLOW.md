# Simchat — Atelier de design

## Décisions validées

| Décision | Statut |
| --- | --- |
| Trois piliers : Persona 5 Royal (énergie graphique), visual novel (immersion), chatbot IA (lecture et efficacité) | Validé |
| Monochrome & Citrus : graphite #191919, citron #D7EF45, fond #F4F4F4, blanc #FFFFFF, gris #E5E5E5 | Validé pour intégration (prototype V5) |
| Narrative Chat et Visual Novel Studio | Deux modes validés, même conversation |
| Story RPG | Écarté |
| Mobbin gratuit | Pas de nouvel abonnement ; pas d'appel MCP refusé ni de contournement |
| Référence finale | Prototype HTML interactif V5 explicitement approuvé par la PO ; Figma reste à synchroniser |
| Soulframe | Nom retenu pour l'application personnelle, malgré l'homonyme existant ; pas de décision de diffusion publique |
| Fragments | Logo validé : deux panneaux décalés, blanc et citron sur graphite |

Figma : [Simchat · Design system](https://www.figma.com/design/frBiNIYz54L8T3CHrsmCna), espace Solo Project. Les fondations vertes représentent encore le code livré.

## Équipe et livrables

La PO est Véronique. L'équipe est simulée par Codex ; annoncer les éventuelles passes indépendantes réellement effectuées. Le Design Lead coordonne les rôles en fonction de l'atelier, sans exiger une réunion de chaque rôle ni mobiliser tous les agents à chaque demande.

| Rôle | Livrable |
| --- | --- |
| Design Lead | Brief, recommandation, registre d'arbitrages, état d'avancement |
| UX Researcher | Références autorisées, observations et hypothèses distinguées |
| Creative Director | Concepts et identité originale |
| UX Designer | Parcours, critères et critique ergonomique |
| UI Designer | Maquettes éditables, composants et états |
| Interaction Designer | Comportements, prototype et transitions |
| Design QA | Contrastes, lisibilité, responsive, critique indépendante |
| Frontend | Intégration de la version approuvée et recette |

## Atelier 01 — Conversation

**Étape actuelle : intégration.** La PO a validé l'ensemble du prototype interactif V5 le 30 décembre 2026. La référence finale est `soulframe-studio-v5.html` (fichier privé conservé dans Library). Le présent document conserve l'historique des explorations ci-dessous ; la validation HTML fait foi pour cette intégration. Elle n'implique pas que toutes les interactions simulées soient déjà implémentées.

### Séquence d'intégration

1. Fondations : tokens, marque, navigation, en-têtes et actions principales ; aucune modification d'API ou de données.
2. Galeries : portrait mis en avant, cartes, formulaire persona séparé, actions et archives réelles.
3. Conversation et contexte : portrait rétractable, navigation chronologique et formats narratifs, en gardant les garanties de streaming.
4. Autres écrans et mouvement ; téléphone et nouveaux univers nécessitent une spécification métier distincte. Figma à synchroniser dans les pages existantes.

Lots 1 à 3 intégrés : fondations, galeries, conversation et mode immersif avec portrait rétractable, contexte de scène et formats narratifs distincts. Prochaine étape : autres écrans et mouvement. Le smartphone interactif et les univers supplémentaires restent des lots métier séparés.

### Arbitrage PO — deuxième exploration de marque

- Soulframe : nom choisi par la PO pour son app personnelle, simple à prononcer et mémoriser. Un jeu de Digital Extremes utilise déjà ce nom ; avant toute diffusion publique, réexaminer la distinctivité et la disponibilité. Ne pas utiliser l'identité visuelle du jeu.
- Fragments : concept validé. Affiner les deux panneaux superposés, le lettrage et les déclinaisons en Figma (clair, sombre, monochrome et petite taille). Le dessin final reste à approuver.
- Exigences de portrait immersif, distinction des communications, smartphone intégré et séparation des contextes narratifs ci-dessous validées comme point de départ. Le détail des interactions et les maquettes restent à approuver.

### Brief enrichi — marque, immersion et univers

- Utiliser Soulframe dans les prochaines explorations Figma et conserver le nom actuel du dépôt, des données et de l'application livrée jusqu'à la validation de la refonte. Le logo Fragments doit être original et indépendant de l'homonyme vidéoludique.
- Faire du portrait du personnage un élément central de l'expérience, avec une place dédiée dans les deux explorations ; le rendre rétractable pour les écrans étroits et les longues lectures. Ne pas conditionner la conversation à des images générées ou à un service externe.
- Distinguer visuellement dialogue (texte libre ou guillemets), actions/narration (astérisques simples), pensées privées (parenthèses) et SMS (doubles astérisques). Ajouter une exploration de téléphone intégré : contacts, notifications discrètes, historique par interlocuteur, fermeture sans perte du brouillon. Une trace de SMS dans le fil conserve sa place chronologique sans dupliquer le contenu; les SMS privés ne deviennent pas des paroles publiques.
- Distinguer **mode d'affichage** (chat / immersion, sans changement des données) et **contexte narratif** (histoire principale, flashback canonique, side story canonique, univers alternatif). Ne pas traiter une fiction parallèle comme un flashback. Le flashback respecte les dates et connaissances de l'époque; les side stories canoniques peuvent être rattachées à la continuité selon date et validation; les univers alternatifs isolent souvenirs, relations, versions évolutives, événements et règles du monde. Aucun transfert automatique d'un univers alternatif vers le canon.
- Montrer le contexte actif dans le header et lors du retour/changement de récit avec un libellé et un repère visuel (ne pas dépendre de la couleur seule). Proposer dates fictives et règles propres à chaque univers. Les nouvelles catégories au-delà des flashbacks existants nécessiteront une spécification métier et des tests d'isolation distincts, après validation UX.

Ces éléments sont des exigences de conception, pas des fonctionnalités déclarées livrées. Le nom, le logo, la composition des deux modes, le téléphone et les parcours de création/changement de récit doivent être validés visuellement dans Figma avant intégration.

Scénario commun : lire et poursuivre une conversation longue, en présence d'un personnage, pendant une génération lente ; accéder à la continuité ou aux souvenirs sans perdre le brouillon. Utiliser uniquement des fixtures fictives.

- A : Narrative Chat, lecture et rédaction d'abord, portrait compact, navigation secondaire escamotable.
- B : Visual Novel Studio, portrait et ambiance dans un espace dédié, lecture et saisie stables ; portrait rétractable sur écran étroit.
- Hypothèse recommandée : A comme mode quotidien, B comme mode immersif facultatif, même historique et même composer. Valider cette hypothèse après les maquettes, pas avant.
- Comparer les deux à 1440 × 900, puis vérifier 1280 × 720, et prévoir un comportement mobile à 390 × 844. Apprécier surface de lecture, actions atteignables, lisibilité, fatigue, confidentialité et impact de l'attente.
- Produire une critique avec points forts/faiblesses, recommandation et une notion pédagogique (hiérarchie visuelle, charge cognitive ou affordance). Soumettre une décision claire : A, B, combinaison ou nouvelle itération.
- Après accord, livrer une maquette finale haute fidélité éditable, états vide, streaming, erreur, flashback et responsive ; prototype des interactions clés. Approuver explicitement cette version avant toute modification frontend.

## Parcours suivants

Motion V1 : reprise du langage graphique et des trois intensités du prototype V5 validé. Intégration de Motion for React, GSAP à la demande et CSS ; réglages et aperçus dans Diagnostics. Recette PO du mouvement réel à effectuer. Three.js n’est pas chargé dans cette version : son intérêt doit être démontré sur un effet ponctuel, sans concurrencer le moteur IA.

Chapter Reveal : recette Motion V1 validée par la PO ; ajout du repère temporel animé issu du prototype V5, directement dans l'en-tête. Aperçu « Chapitre / époque » dans Motion Lab et rafraîchissement lors d'un saut temporel confirmé. Aucun nouvel écran ni dépendance.

Motion V2 : concept A « Editorial Cut » approuvé par la PO, à partir de la maquette interactive `soulframe-motion-atelier-v2.html`. Le concept B « Fragment Depth » et Three.js sont explicitement reportés pour préserver les ressources locales. Intégration du concept A uniquement ; prochaine étape de conception : smartphone interactif, avec validation distincte des parcours et règles métier avant développement.

Smartphone V1 — prototype approuvé par la PO, intégré : interface latérale étroite et inclinée sur bureau, droite sur mobile, respect du mouvement réduit, contacts de l'époque active, trace SMS sans contenu dans le récit et notification discrète. Identifiants stables, stockage séparé par conversation et date fictive, rappel privé limité à chaque destinataire, un appel de génération à la demande. Les contenus SMS ne sont pas fournis aux extracteurs de souvenirs et synthèses communs. Aucun transfert automatique entre récits ; import historique et SMS spontanés reportés. Recette avec modèle réel à effectuer.

Creator Studio : concept A, prototype V2 validé puis intégré au formulaire persona. La prochaine recette PO porte sur une fiche réelle (édition, image, traits, sauvegarde) ; ensuite, atelier mouvement et transitions globales. Synchronisation Figma toujours à effectuer.

Motion V3 : direction éditoriale approuvée avec demande de mouvements plus perceptibles et de survols mieux alignés. Première intégration : navigation, titres, galeries et blocs des pages de suivi, sans flash blanc ni déplacement des zones de clic. Recette PO du mouvement dans l'application à effectuer avant de poursuivre les transitions narratives de la conversation.

Motion V4 : prototype `soulframe-conversation-motion.html` approuvé par la PO le 31 décembre 2026, puis intégré au chat réel. Envoi, attente, premier texte, erreur et reprise ; aucun effet rejoué sur l'historique. Prochaine exploration : transitions entre histoire principale et flashbacks, puis téléphone et immersion. Recette Windows et synchronisation Figma à effectuer.

Intégration V5 : lots 1–4 livrés (fondations, galeries, conversation/immersion, histoire et continuité). Prochain lot : souvenirs et évolution ; reprendre les composants existants, leurs états de validation et leurs sources. Téléphone interactif et synchronisation Figma restent distincts.

Galerie personnages/personas → création et personnalité → histoire/chronologie/flashbacks → souvenirs et évolution → finition. Réutiliser les décisions et les composants approuvés. À chaque atelier, annoncer la phase, les décisions déjà prises, le livrable et la prochaine validation. Conserver les anciens concepts et les versions finales distincts dans Figma.
