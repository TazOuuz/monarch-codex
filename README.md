<p align="center"><img src="docs/banner.png" alt="Monarch, les outils du clan"></p>

# Monarch

**Les outils du clan Monarch [MRCH]**, avec une barre de jeux façon lanceur. Premier jeu : **Rob Run**.
Ouvre un coffre ou ton inventaire, appuie sur le raccourci : l'appli te dit, objet par objet, quoi **garder** pour la table de collection et quoi **vendre**, avec le prix.

> Outil non officiel, non affilié aux créateurs de Rob Run. Il lit seulement l'image de l'écran, comme un logiciel de stream : il ne touche jamais au jeu, et tout se passe sur ton PC.

## Télécharger

Va dans **[Releases](../../releases/latest)** et télécharge `Monarch-x.y.z.exe`. Pas d'installation : on le lance directement.

Au premier lancement, Windows peut afficher « Windows a protégé votre PC » (le programme n'est pas signé) : *Informations complémentaires* › *Exécuter quand même*.

## Ce qu'il fait

- Accueil récapitulatif, espace Clan, 3 thèmes (Néon, Couronne de verre, Bannière).
- Rob Run : salle de culture et laboratoire avec timers sauvegardés et notifications, n° de serveur, bouton Wipe.

- Reconnaissance des objets par l'image, en 2 à 3 secondes.
- **Bleu** : à garder pour une collection · **Orange** : palier pas encore débloqué · **Blanc** : utile · **Rose** : à vendre, avec le prix · **Halo doré** : objet de grande valeur · **« ? »** : objet pas reconnu, clic pour l'identifier.
- Calage automatique sur la grille du jeu (720p à 4K, ultra-large, 16:10).
- Onglets Collections (les 34 recettes) et Objets (tous les objets, triables par rareté et prix).
- Bouton « Signaler un problème » pour améliorer la reconnaissance.

## Pour les mainteneurs

- `app/` : l'appli (une page web autonome, la même que la version Claude).
- `main.js`, `preload.js` : le programme Windows (Electron).
- Nouvelle version : mettre à jour `app/`, changer `version` dans `package.json`, puis envoyer sur `main`. GitHub fabrique le `.exe` et publie la version tout seul (onglet Actions).
- Fabriquer sur son PC : `Creer le programme.bat` (Node.js requis).

Polices : Anton, Fira Sans et Inter, licence SIL Open Font (voir `app/fonts`).
