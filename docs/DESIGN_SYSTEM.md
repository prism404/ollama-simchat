# Simchat — Direction artistique et design system

## Intention

Une expérience narrative personnelle et mature, entre roman graphique et visual novel. Inspiration : l'énergie des compositions de Persona 5 Royal et l'ergonomie des galeries de roleplay, sans reproduire leurs ressources ou interfaces. La conversation reste l'élément principal. Le design doit aider à écrire, pas attirer continuellement l'attention sur lui-même.

## Audit initial (code, 30 décembre 2026)

| Constat | Priorité | Correction proposée |
| --- | --- | --- |
| Trois CSS se superposent (environ 3 800 lignes), les mêmes tokens ont deux valeurs | Critique | Centraliser les valeurs effectives dans `web/src/tokens.css` ; migrer progressivement les valeurs locales restantes |
| Une partie des boutons, icônes, styles de focus et panneaux est définie par écran | Haute | Définir les primitives partagées avant de redessiner les écrans |
| Chat déjà compact, mode immersif avec portrait et messages distincts | Haute | Préserver le défilement et l'écriture ; améliorer lisibilité, états de génération et rythme |
| Fiches par rubriques, liste de personnages en cartes, archives et toasts existent | Haute | Harmoniser ces solutions, ne pas recréer les parcours |
| Navigation Histoire en six onglets, nombreux sous-panneaux | Moyenne | Une hiérarchie visuelle commune, actions contextuelles et états chronologiques explicites |
| Styles responsive et mouvement réduit présents | Haute | Contrôler les états avec captures réelles et tests clavier |

Audit du code, pas une certification visuelle. Les usages réels à vérifier sont listés ci-dessous.

## Fondations V1

La palette actuelle est conservée à l'identique pendant la consolidation. La source technique est `web/src/tokens.css`.

Référence Figma : [Simchat · Design system](https://www.figma.com/design/frBiNIYz54L8T3CHrsmCna) — variables de couleur et rayon liées aux noms CSS, styles de texte Inter, fondations claires. La refonte d'écran reste à valider.

| Rôle | Token | Valeur |
| --- | --- | --- |
| Fond principal | canvas | #F3F5EF |
| Papier narratif | paper | #FCFCF7 |
| Surface | surface | #FFFFFF |
| Navigation | sidebar | #E8EEE7 |
| Encre | ink | #203B32 |
| Texte secondaire | muted | #59695E |
| Action principale | brand | #315D4B |
| Action survolée | brand-hover | #234537 |
| Sélection douce | soft | #DBE9DF |
| Bordures | line | #CDD9CF |
| Accent profond | forest | #173C30 |
| Accent décoratif | brass | #AD8752 |
| Focus | focus | #527D66 |

- Typographie : Inter si disponible, Segoe UI puis Arial. Corps narratif 15–16 px, interligne 1,65–1,75 ; labels 12–13 px ; titres de section 20–24 px ; titres de page 28–32 px, contraste de poids plutôt que tailles excessives.
- Grille cible : 4, 8, 12, 16, 24, 32 px ; rayon courant 8 px ; coins asymétriques réservés aux éléments identitaires. Cibles interactives au moins 40 px, idéalement 44 px sur tactile.
- Mouvement cible : transitions 120–200 ms ; aucun mouvement permanent hors retour explicite de chargement, respect de `prefers-reduced-motion`.
- Contraste cible : WCAG AA pour texte et contrôles ; le laiton est décoratif, pas la seule indication d'un état, et ne sert pas au petit texte sur ivoire.

## Composants à standardiser

| Composant | Règle UX |
| --- | --- |
| Button / IconButton | Action primaire unique par zone ; secondaires discrètes ; tooltip, aria-label, focus visible |
| Header / Navigation | Compact, titre et contexte distincts ; navigation utilisable pendant streaming |
| CharacterCard / PersonaPicker | Portrait, nom, aperçu court et accès immédiat ; archives séparées ; recherche pour grandes collections |
| FormStep / TraitChip | Une rubrique active ; brouillon conservé ; choix incompatibles explicites ; champ libre facultatif |
| Message / Composer | Paroles, actions, pensées et téléphone visuellement distincts ; texte brut = paroles ; saisie visible et stable |
| Timeline / Flashback | Date fictive et période visibles ; contexte passé séparé du présent ; édition sans perte d'historique |
| Toast / Alert / Loading | Succès temporaire, erreur persistante et récupérable ; ne pas masquer le contexte de lecture |

## Directions à valider avant la refonte

Les nouveaux arbitrages et le processus de validation sont tenus dans [DESIGN_WORKFLOW.md](DESIGN_WORKFLOW.md). Les directions ci-dessous décrivent l'exploration initiale ; elles sont remplacées pour les prochaines maquettes par Narrative Chat et Visual Novel Studio avec Monochrome & Citrus. Les tokens V1 ci-dessus restent les couleurs effectivement livrées.

**A — Roman graphique (recommandée).** Canvas clair, navigation forêt compacte, bandeau éditorial fin, portraits dans une colonne optionnelle, dialogue au centre ; accents angulaires laiton et badges de scène. La structure reste légère au quotidien.

**B — Écran cinéma.** Conversation claire au centre, cadre forêt plus immersif autour de la scène, portrait plus présent et repère de chapitre ; bascule vers la lecture compacte lorsque la résolution ou la conversation l'exige. Pas de fond chargé derrière les messages.

Les deux directions utilisent les mêmes tokens et contrats métier. Les maquettes utilisent des personnages fictifs et aucun historique privé. Pas d'ajout de dépendance UI ni de récriture du backend avant validation.

## Contrôle avant livraison

- Capturer un état identique avant/après sur navigateur réel, à 1440 × 900, 1280 × 720 et 390 × 844 lorsque pertinent ; vérifier focus, débordements, contrastes et réduction du mouvement.
- Vérifier navigation et génération lente simulée ; page vide, chargement, erreurs, conservation des brouillons et des données.
- Exécuter `npm run verify` ; distinguer un test DOM simulé d'une validation pixel.
- Ne pas publier de captures contenant des conversations ou images privées. Maintenir les règles et les tokens à jour ici ; les futures maquettes Figma servent de référence visuelle, pas de réécriture automatique.
