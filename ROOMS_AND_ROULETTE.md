# Première refonte jouable — hall, portes et roulette

Cette version ajoute une première navigation visible au musée existant.

## Dans le hall
- Une roulette à trois secteurs est dessinée en Phaser : Informatique, Inventions et Pizzas.
- Approchez-vous de la roue et appuyez sur **E** (ou **Entrée / Espace**) pour la lancer.
- La roue effectue cinq tours, ralentit, puis transporte le joueur dans la zone correspondante.
- Trois portes colorées permettent aussi de choisir directement une salle sans passer par le hasard.

## Dans les salles
- Une porte de retour est matérialisée dans chaque zone.
- Approchez-vous du marqueur **RETOUR AU HALL** et appuyez sur **E**.
- Les transitions utilisent un fondu sombre puis un fondu de retour.

## Limite volontaire de cette première étape
Les trois salles sont pour le moment trois zones distinctes de la carte Phaser existante, et non trois scènes/cartes autonomes. Cela permet de tester immédiatement la roulette, les portes et les retours sans casser les systèmes déjà présents (objets, quiz, sauvegarde, Archibald et effets visuels). La séparation en véritables cartes indépendantes pourra être faite dans une étape suivante, après validation de cette navigation.

## Lancer le projet
Depuis `src/game` :

```bash
npm install
npm run dev
```

Puis ouvrez l'adresse locale affichée par Vite.
