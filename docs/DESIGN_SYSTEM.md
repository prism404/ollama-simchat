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

## Fondations Soulframe V2 — 30 décembre 2026

La palette Monochrome & Citrus est validée dans le prototype HTML V5. La source technique est `web/src/tokens.css`. Le premier lot remplace la palette commune, la marque, le menu et les en-têtes ; certains composants historiques gardent encore leurs styles locaux jusqu'à leur intégration dédiée.

Référence Figma historique : [Simchat · Design system](https://www.figma.com/design/frBiNIYz54L8T3CHrsmCna) — variables et styles Inter. Synchronisation avec la version HTML V5 encore à faire.

| Rôle | Token | Valeur |
| --- | --- | --- |
| Fond principal | canvas | #F4F4F4 |
| Papier narratif | paper | #FCFCFC |
| Surface | surface | #FFFFFF |
| Navigation | sidebar | #191919 |
| Encre | ink | #191919 |
| Texte secondaire | muted | #626262 |
| Action standard | brand | #242424 |
| Action survolée | brand-hover | #3A3A3A |
| Sélection douce | soft | #E9EDCF |
| Bordures | line | #D4D4D4 |
| Accent profond (alias historique) | forest | #191919 |
| Accent Citrus | citrus / brass (alias historique) | #D7EF45 |
| Focus sur fond clair | focus | #687300 |
| Texte du menu | rail-ink / rail-muted | #E9E9E9 / #B7B7B7 |

- Typographie : Inter si disponible, Segoe UI puis Arial. Corps narratif 15–16 px, interligne 1,65–1,75 ; labels 12–13 px ; titres de section 20–24 px ; titres de page 28–32 px, contraste de poids plutôt que tailles excessives.
- Grille cible : 4, 8, 12, 16, 24, 32 px ; rayon courant 8 px ; coins asymétriques réservés aux éléments identitaires. Cibles interactives au moins 40 px, idéalement 44 px sur tactile.
- Mouvement cible : transitions 120–200 ms ; aucun mouvement permanent hors retour explicite de chargement, respect de `prefers-reduced-motion`.
- Contraste cible : WCAG AA pour texte et contrôles ; Citrus reçoit du texte graphite, pas du blanc. Le focus sur graphite est Citrus. Les formes obliques sont appliquées aux accents et aux actions principales, pas aux paragraphes.

## Composants à standardiser

Lot 2 : `CastingHero` partage la composition éditoriale entre les deux galeries, avec portraits réellement enregistrés (ou silhouette anonyme SVG originale Monochrome & Citrus via `Avatar`), actions contextuelles et bandeaux Citrus. Les personas ont une galerie sans recherche ni filtre, un indicateur du rôle par défaut et un éditeur distinct. La navigation retire le séparateur sous le logo.

Lot 3 : bandeau Contexte et temps (date fictive, type de récit, lieu et présence enregistrés), sélecteur groupé par type de récit, portrait à droite en mode immersif et réduit sur mobile, pensées privées et SMS distingués dans le même message. Le composer et le fil restent montés lors de la bascule ; le portrait utilise une transition CSS courte désactivée en mouvement réduit. Le contenu SMS reste dans le fil tant que le téléphone interactif n'est pas implémenté.

Lot 4 : navigation Histoire compacte en six rubriques ; horloge graphite et Citrus, compteurs dérivés des engagements ouverts, états textuels et accents distincts (ambre pour une échéance atteinte, Citrus pour les 24 h suivantes). Les réglages et repères historiques se replient pour privilégier l'agenda. Les flashbacks emploient un accent lavande (#E6DDFA) et une indication textuelle de l'épisode actif ; les dates fictives sont affichées sans conversion de fuseau. Aucun événement n'est déclaré réalisé à la seule échéance.

| Composant | Règle UX |
| --- | --- |
| Button / IconButton | Action primaire unique par zone ; secondaires discrètes ; tooltip, aria-label, focus visible |
| Header / Navigation | Compact, titre et contexte distincts ; navigation utilisable pendant streaming |
| CharacterCard / PersonaPicker | Portrait, nom, aperçu court et accès immédiat ; archives séparées ; recherche pour grandes collections |
| FormStep / TraitChip | Une rubrique active ; brouillon conservé ; choix incompatibles explicites ; champ libre facultatif |
| Message / Composer | Paroles, actions, pensées et téléphone visuellement distincts ; texte brut = paroles ; saisie visible et stable |
| Timeline / Flashback | Date fictive et période visibles ; contexte passé séparé du présent ; édition sans perte d'historique |
| Toast / Alert / Loading | Succès temporaire, erreur persistante et récupérable ; ne pas masquer le contexte de lecture |

## Directions historiques avant la refonte

Les nouveaux arbitrages et le processus de validation sont tenus dans [DESIGN_WORKFLOW.md](DESIGN_WORKFLOW.md). Les directions ci-dessous décrivent l'exploration initiale ; elles sont remplacées par Narrative Chat et Visual Novel Studio avec Monochrome & Citrus.

**A — Roman graphique (recommandée).** Canvas clair, navigation forêt compacte, bandeau éditorial fin, portraits dans une colonne optionnelle, dialogue au centre ; accents angulaires laiton et badges de scène. La structure reste légère au quotidien.

**B — Écran cinéma.** Conversation claire au centre, cadre forêt plus immersif autour de la scène, portrait plus présent et repère de chapitre ; bascule vers la lecture compacte lorsque la résolution ou la conversation l'exige. Pas de fond chargé derrière les messages.

Les deux directions utilisent les mêmes tokens et contrats métier. Les maquettes utilisent des personnages fictifs et aucun historique privé. Pas d'ajout de dépendance UI ni de récriture du backend avant validation.

## Contrôle avant livraison

Motion V1 : Motion for React anime uniquement le titre, GSAP (chargé à la demande) les fragments du bandeau sur changement de récit ; CSS pour le sélecteur, la sélection de menu et le portrait. Les effets ne retardent pas les actions, ne remontent pas les formulaires et ne bloquent pas le pointeur. Durées nominales 120–180 ms, exception narrative 160–340 ms ; accent lavande pour le passé. Trois intensités persistantes localement, mouvement réduit système prioritaire. Motion Lab dans Diagnostics avec démos sans IA. Pas de rendu 3D continu.

Chapter Reveal : repère compact intégré au sous-titre (Citrus pour le récit principal, lavande pour le flashback). Date fictive au format JJ.MM.AAAA et HH:mm sans conversion de fuseau ; aucune date inventée en l'absence d'horloge. L'heure apparaît brièvement ; le balayage du repère est remplacé par Editorial Cut en Motion V2 pour ne pas superposer les effets. Le fil reste monté et utilisable.

Motion V2 — Editorial Cut : trois aplats obliques (accent du récit, graphite, blanc) traversent uniquement le header lors d'un changement de récit ou de date fictive, en 319 ms nominaux (140 ms en minimal). Les fragments s'effacent et leur timeline est annulée si l'onglet est masqué, si la navigation change ou si le mouvement est désactivé. Aucun canvas, aucune 3D, aucun nouvel appel IA ni dépendance. Préférences et aperçu conservés dans Motion Lab.

Motion Lab : le mouvement réduit système reste appliqué par défaut. Une dérogation explicite, locale et réversible permet de réactiver les effets dans Soulframe uniquement ; Désactivé reste prioritaire. Le mode effectif pilote CSS, Motion et GSAP. Le diagnostic indique la cause du mode statique et inclut les préférences de mouvement dans l'export local.

Creator Studio (concept A V2) : quatre chapitres — Identité, Apparence, Personnalité, Univers — avec aperçu en direct, progression indicative et sauvegarde accessible. Les champs anciens restent présents dans les détails. Le sélecteur de traits partagé préserve le texte libre et bloque les opposés ; les archétypes ne modifient les traits existants qu’après confirmation. Transition CSS discrète, désactivée si le mouvement réduit est demandé. Sur écran étroit, navigation horizontale et portrait compact.

Révision conversation : la carte « Récit en cours » ouvre un dialogue de sélection groupé (histoires principales et flashbacks). Le bandeau de scène au-dessus du fil est supprimé ; lieu et présence restent dans le portrait immersif et les détails de l'histoire. La navigation est compacte ; seuls les contenus longs nécessitent un défilement. Le thème sombre est initial et le choix clair/sombre est mémorisé localement. Les couleurs Citrus et lavande gardent un texte graphite dans les deux thèmes.

Largeur de lecture : le fil et la saisie occupent toute la largeur utile ; les bulles restent ajustées à leur contenu et peuvent atteindre 94 % du fil (96 % sur mobile). Le portrait immersif conserve son espace propre. Les icônes de formatage au survol et au focus utilisent l'accent Citrus et une encre graphite, avec infobulles intactes dans les deux thèmes.

Smartphone V1 validé : fenêtre native modale accessible par icône de header et de composer, ouverture latérale de 420 ms (140 ms en minimal), inclinaison -2° sur bureau, droite et sans animation sur mobile, fermeture Échap. Fils privés distincts, notification sans extrait et accès direct depuis le récit via une trace alignée à droite. Le chat conserve sa largeur et son brouillon ; pas de Three.js. Les anciens SMS en syntaxe textuelle restent affichés comme avant.

Correctif de recette Motion V2 : Editorial Cut s'active également lors des changements d'écran, dure 530 ms en cinématique et 160 ms en minimal, avec aplats plus lisibles. Le bandeau seul est animé ; toujours aucun blocage de la navigation et mouvement réduit prioritaire.

Motion V3 — direction éditoriale : remplace le balayage du header en usage courant par une révélation du titre masquée, un repère de navigation glissant de 5 px, une arrivée échelonnée des cartes et une révélation des blocs de contenu. Les portraits et textes des galeries ont des mouvements distincts. Durées nominales 340–390 ms (130 ms en minimal), décalage des cartes plafonné à 105 ms. Aucun aplat blanc traversant l'écran. Les zones de clic restent fixes au survol : le mouvement du portrait est interne au cadre, la flèche reste ancrée au coin supérieur droit et la bordure basse est réservée. Les effets respectent la préférence de mouvement ; le fil de conversation ne rejoue pas ses animations à chaque token. Les démonstrations de fragments restent disponibles dans Motion Lab.

Motion V4 — conversation : envoi depuis la droite, révélation diagonale de la réponse à son premier texte, accent de bordure et nom animé une seule fois (340 ms, 130 ms en minimal). Les anciens messages et la confirmation SQLite ne déclenchent pas ces effets. Trois fragments obliques et le temps écoulé indiquent l'attente dans une ligne compacte au-dessus du composer ; curseur fixe pendant le streaming, état textuel en mode statique. Le composer conserve le brouillon et les cibles de clic. Les infobulles restent ancrées, alignées à gauche sur mobile. En cas d'échec, la reprise explicite de la scène est disponible uniquement si le message persona a été retrouvé dans l'historique et si aucun brouillon ne serait perdu. Pas de nouvel appel IA, de migration ou de dépendance.

- Capturer un état identique avant/après sur navigateur réel, à 1440 × 900, 1280 × 720 et 390 × 844 lorsque pertinent ; vérifier focus, débordements, contrastes et réduction du mouvement.
- Vérifier navigation et génération lente simulée ; page vide, chargement, erreurs, conservation des brouillons et des données.
- Exécuter `npm run verify` ; distinguer un test DOM simulé d'une validation pixel.
- Ne pas publier de captures contenant des conversations ou images privées. Maintenir les règles et les tokens à jour ici ; les futures maquettes Figma servent de référence visuelle, pas de réécriture automatique.
