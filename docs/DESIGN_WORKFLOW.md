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

**Étape actuelle : exploration.** Brief validé, deux directions à comparer. Pas encore de maquette finale approuvée.

Scénario commun : lire et poursuivre une conversation longue, en présence d'un personnage, pendant une génération lente ; accéder à la continuité ou aux souvenirs sans perdre le brouillon. Utiliser uniquement des fixtures fictives.

- A : Narrative Chat, lecture et rédaction d'abord, portrait compact, navigation secondaire escamotable.
- B : Visual Novel Studio, portrait et ambiance dans un espace dédié, lecture et saisie stables ; portrait rétractable sur écran étroit.
- Hypothèse recommandée : A comme mode quotidien, B comme mode immersif facultatif, même historique et même composer. Valider cette hypothèse après les maquettes, pas avant.
- Comparer les deux à 1440 × 900, puis vérifier 1280 × 720, et prévoir un comportement mobile à 390 × 844. Apprécier surface de lecture, actions atteignables, lisibilité, fatigue, confidentialité et impact de l'attente.
- Produire une critique avec points forts/faiblesses, recommandation et une notion pédagogique (hiérarchie visuelle, charge cognitive ou affordance). Soumettre une décision claire : A, B, combinaison ou nouvelle itération.
- Après accord, livrer une maquette finale haute fidélité éditable, états vide, streaming, erreur, flashback et responsive ; prototype des interactions clés. Approuver explicitement cette version avant toute modification frontend.

## Parcours suivants

Galerie personnages/personas → création et personnalité → histoire/chronologie/flashbacks → souvenirs et évolution → finition. Réutiliser les décisions et les composants approuvés. À chaque atelier, annoncer la phase, les décisions déjà prises, le livrable et la prochaine validation. Conserver les anciens concepts et les versions finales distincts dans Figma.
