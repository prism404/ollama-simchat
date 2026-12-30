# Simchat — Atelier de design

## Décisions validées

| Décision | Statut |
| --- | --- |
| Trois piliers : Persona 5 Royal (énergie graphique), visual novel (immersion), chatbot IA (lecture et efficacité) | Validé |
| Monochrome & Citrus : graphite #191919, citron #D7EF45, fond #F4F4F4, blanc #FFFFFF, gris #E5E5E5 | Retenu pour exploration, pas pour intégration |
| Narrative Chat et Visual Novel Studio | Deux concepts retenus pour comparaison |
| Story RPG | Écarté |
| Mobbin gratuit | Pas de nouvel abonnement ; pas d'appel MCP refusé ni de contournement |
| Maquettes finales Figma avant intégration | Obligatoire |
| Soulframe | Nom retenu pour l'application personnelle, malgré l'homonyme existant ; pas de décision de diffusion publique |
| Fragments | Concept de logo retenu : deux panneaux décalés, blanc et citron sur graphite ; dessin final à valider |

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

**Étape actuelle : exploration.** Deux directions retenues, brief enrichi par la PO. La PO a validé le brief fonctionnel, le nom Soulframe pour son usage personnel et le concept Fragments. Le logo final et les maquettes restent à approuver.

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

Galerie personnages/personas → création et personnalité → histoire/chronologie/flashbacks → souvenirs et évolution → finition. Réutiliser les décisions et les composants approuvés. À chaque atelier, annoncer la phase, les décisions déjà prises, le livrable et la prochaine validation. Conserver les anciens concepts et les versions finales distincts dans Figma.
