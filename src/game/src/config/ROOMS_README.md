# Architecture des salles — première étape

Cette première modification introduit les identifiants stables des trois salles et leurs métadonnées partagées dans `gameConfig.ts`.

- `informatique` : collection technologique actuelle, avec une orientation Solarpunk pour les éléments futurs.
- `inventions` : salle à remplir avec les inventions loufoques.
- `pizza` : salle à remplir avec les objets de l'exposition pizza.

Chaque entrée de `exhibits.json` porte désormais un `roomId`. Les objets déjà présents dans les sources ont été affectés à `informatique` sans modifier leur contenu.

**Important :** cette étape prépare la séparation des cartes, mais ne change pas encore l'affichage du jeu. La prochaine étape consistera à créer les scènes/cartes indépendantes, le retour au hall et la roulette qui choisira un `RoomId`.
