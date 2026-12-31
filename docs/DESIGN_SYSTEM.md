# Soulframe — design system

## Identité

Monochrome & Citrus : graphite #191919, citron #D7EF45, fond clair #F4F4F4, blanc, gris et lavande #E6DDFA pour le passé. Logo Fragments, wordmark italique de graisse 700 avec espacement modéré. Personnel, immersif, inspiré de Persona 5 Royal (énergie graphique), visual novel (portrait) et chatbot IA (lecture), sans reproduction d'assets. Thème sombre par défaut, clair disponible.

Source des valeurs : `web/src/tokens.css` ; CSS existant (`graphic-theme.css`, `interface.css`, `motion.css`, etc.). Inter/Segoe UI/Arial ; corps narratif 15–16 px, interligne 1,65–1,75 ; grille 4–32 px. Accents obliques réservés aux actions et repères. Texte graphite sur Citrus/lavande ; contraste et focus visibles dans les deux thèmes.

## UX

- Header/sidebar compacts, pas de défilement global inutile. Une action primaire, icônes avec libellés accessibles et tooltips. Succès en toast temporaire, erreur récupérable.
- Galeries éditoriales et portraits ; persona sans filtres superflus. Personnages : aperçu compact pleine largeur, description limitée à deux lignes, recherche/tri/modes repliés et masqués avec un seul personnage (sauf filtre/mode actif). Archives discrètes.
- Formulaires par étapes, détails facultatifs, traits compatibles sans plafond artificiel, opposés bloqués. Brouillon et sauvegarde accessibles.
- Chat pleine largeur, bulles adaptées aux messages longs, portrait immersif optionnel et compact. Paroles (texte brut ou guillemets), actions, pensées et SMS distincts dans un même message.
- Sélection groupée de récit depuis la sidebar, badge/date fictive dans le header. Présence/environnement dans le portrait ou l'histoire, pas de bandeau volumineux au-dessus du fil.
- Téléphone latéral fin, légèrement incliné sur bureau, droit sur mobile, fermeture Échap ; notification sans extrait, brouillon conservé.

## Mouvement et recette

CSS + Motion + GSAP existants. Révélations obliques, cartes échelonnées, survols internes sans déplacement des zones de clic, repère de navigation aligné sur la découpe oblique ; pas de flash blanc, pas de Three.js. Animation des nouveaux messages une seule fois, jamais par token ni au rechargement. Intensités Cinématique/Minimal/Désactivé ; respect du mouvement réduit sauf dérogation locale explicite, Désactivé prioritaire. Motion Lab pour les essais.

Contrôler clavier, focus, contrastes, responsive (1440/1280/390 px selon portée), navigation pendant streaming, brouillons, erreurs et absence de débordements. Utiliser des données fictives.
