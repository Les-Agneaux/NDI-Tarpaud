# SPEC.md — Musée 2006–2046 (NDI 2026)

## 1. Objectif du projet

Construire une application web complète pour la Nuit de l'Info 2026 (Sujet 1 : « Musée des réussites de l'Humanité 2006–2046 »).
Le projet comporte deux services indépendants déployables via Docker :

1. **`src/web/`** : Page web de présentation du jeu (existante, à réviser et relier au jeu).
2. **`src/game/`** : Jeu web 2D en pixel art inspiré du musée d'_Animal Crossing_, avec une transition vers un futur **solarpunk** optimiste après 2026.

## 2. Structure stricte du dépôt

Respecter impérativement cette arborescence :

```text
/
├── docker-compose.yml
├── SPEC.md
└── src/
    ├── web/
    │   ├── Dockerfile
    │   └── ... (fichiers existants du site de présentation)
    └── game/
        ├── Dockerfile
        ├── nginx.conf
        ├── package.json
        ├── tsconfig.json
        ├── vite.config.ts
        ├── index.html
        └── src/
            ├── main.ts
            ├── config/
            │   └── gameConfig.ts
            ├── data/
            │   └── exhibits.json
            ├── scenes/
            │   ├── BootScene.ts
            │   └── MuseumScene.ts
            ├── ui/
            │   ├── ModalManager.ts
            │   └── styles.css
            └── utils/
                ├── pixelSprites.ts
                └── storage.ts
```

## 3. Stack technique imposée (`src/game/`)

- **Moteur de jeu :** Phaser 3 (`phaser`)
- **Langage & Bundler :** TypeScript + Vite (`vite`, `typescript`)
- **UI & Accessibilité :** Overlay HTML5 / CSS3 natif au-dessus du `<canvas>` (ne pas dessiner les longs textes dans le canvas Phaser).
- **Persistance :** `localStorage` uniquement (aucune base de données requise).
- **Assets graphiques :** Génération procédurale de textures pixel art via `scene.textures.generate()` ou Canvas 2D dans `pixelSprites.ts` (format 16x16 et 32x32) afin que le jeu fonctionne immédiatement sans dépendance à des PNG externes. Prévoir des clés de textures claires pour permettre un remplacement ultérieur par des spritesheets.

## 4. Direction artistique et ambiance

- **Rendu :** `pixelArt: true`, `antialias: false`, `roundPixels: true`, zoom caméra x3. Triangular pixels rendering ? CF incandescent game's planetsmith (https://planetsmith.world) (And youtube)
- **Hall d'accueil (2026) :** Ambiance chaleureuse et nostalgique façon musée _Animal Crossing_ (parquet bois chaud `#8c5a3c`, murs crème `#f4ead5`, tapis bordeaux `#8e2a3b`, vitrines éclairées).
- **Aile Ouest (2006–2026 : Les Fondations) :** Tons ambrés, bois sombre, pierre muséale, éclairage doux.
- **Aile Est (2026–2046 : L'Horizon Solarpunk) :** Tons lumineux et optimistes. Verrières dorées, murs blancs et bois clair, lianes pixelisées, canaux d'eau turquoise (`#4ecdc4`), feuillage dense (`#2d6a4f`, `#52b788`, `#95d5b2`), reflets solaires (`#ffd166`).
- **Progression visuelle :** Plus le joueur restaure d'œuvres dans l'aile 2026–2046, plus la salle passe d'un filtre légèrement désaturé/brumeux à un éclairage solarpunk éclatant avec particules de pollen doré.

## 5. Spécifications de gameplay

### 5.1 Contrôles

- Déplacement 4 directions : Flèches directionnelles ou `Z/Q/S/D` (et `W/A/S/D`).
- Interaction : `Espace`, `Entrée` ou `E` à proximité d'un socle ou du conservateur.
- Fermeture de modale : `Échap` ou bouton dédié.
- Support tactile / souris optionnel : clic sur les boutons de l'interface.

### 5.2 Topologie de la carte (1 seule scène fluide ou 3 zones reliées)

Construire une carte en tuiles (_tilemap_ en tableau 2D) de `45 x 20` tuiles (16x16 px par tuile) divisée en 3 salles reliées par deux larges arches ouvertes :

- **Salle Ouest (`x: 1..14`) :** Aile 2006–2026 (4 socles intacts).
- **Salle Centrale (`x: 15..29`) :** Hall d'accueil + PNJ Conservateur au centre + panneau d'avancement.
- **Salle Est (`x: 30..43`) :** Aile 2026–2046 Solarpunk (5 socles à restaurer).

### 5.3 Boucle de jeu

1. **Accueil :** Au premier lancement, le Conservateur (hibou-automate nommé _Archibald_) présente la mission en 2 bulles courtes.
2. **Observation (2006–2026) :** Approcher un socle affiche une icône flottante `[E]`. Interagir ouvre une plaque muséale (année, titre, description, commentaire du conservateur) et marque l'œuvre comme « consultée ».
3. **Restauration (2026–2046) :** Les socles solarpunk non restaurés clignotent légèrement (effet mémoire qui s'efface). Interagir ouvre un court quiz narratif à 3 choix.
    - Bonne réponse : le socle passe à l'état `restored`, une animation de particules vert/or se joue, la plaque complète s'affiche, l'état est sauvé dans `localStorage`.
    - Mauvaise réponse : Archibald donne un indice bienveillant. Le joueur peut réessayer immédiatement.
4. **Fin de parcours :** Lorsque les 5 œuvres solarpunk sont restaurées, un bandeau de célébration s'affiche et Archibald remet le « Certificat de Conservateur du Futur » (affichable en modale).

### 5.4 Schéma de données (`src/game/src/data/exhibits.json`)

Respecter cette structure JSON exacte :

```json
[
	{
		"id": "exhibit-2006-ndi",
		"wing": "past",
		"year": 2006,
		"title": "Première Nuit de l'Info & Essor de l'Open Source",
		"tileX": 5,
		"tileY": 6,
		"spriteKey": "art_computer",
		"summary": "L'intelligence collective et le partage libre du code deviennent les moteurs de l'innovation mondiale.",
		"curatorNote": "Hoo-hoo ! C'est ici que tout a commencé : des étudiants, du café et l'envie de résoudre des défis ensemble."
	},
	{
		"id": "exhibit-2034-ocean",
		"wing": "future",
		"year": 2034,
		"title": "Récifs Bio-Imprimés & Océans Régénérés",
		"tileX": 35,
		"tileY": 6,
		"spriteKey": "art_coral",
		"summary": "Des bioréacteurs flottants alimentés par la houle neutralisent les microplastiques et reconstruisent les récifs coralliens.",
		"curatorNote": "Splendide ! Grâce aux biologistes et ingénieurs ouverts, la mer respire à nouveau.",
		"restorePrompt": "Mes souvenirs de 2034 s'effacent... Comment l'Humanité a-t-elle guéri les océans ?",
		"choices": [
			"Des récifs bio-imprimés et bioréacteurs marins autonomes",
			"Le pompage de l'eau vers l'espace",
			"La congélation artificielle des mers"
		],
		"correctIndex": 0,
		"hint": "Indice d'Archibald : la solution s'appuie sur le biomimétisme et l'énergie des vagues."
	}
]
```

**Contenu à pré-remplir dans `exhibits.json` :**

- **4 œuvres `past` (2006–2026) :**
    1. `2006` — Essor du logiciel libre & naissance de la Nuit de l'Info.
    2. `2012` — Ciseaux génétiques CRISPR (révolution médicale).
    3. `2020` — Vaccins à ARNm et collaboration scientifique ouverte.
    4. `2025` — Énergies renouvelables dépassant le charbon au niveau mondial.
- **5 œuvres `future` (2026–2046, Solarpunk optimiste) :**
    1. `2029` — Micro-réseaux solaires de quartier & stockage sur batteries organiques sans métaux rares.
    2. `2032` — Architecture myco-végétale : des immeubles refroidis naturellement par des façades vivantes.
    3. `2034` — Récifs bio-imprimés & dépollution complète des microplastiques océaniques.
    4. `2039` — Sobriété numérique heureuse : datacenters à calcul optique chauffant les serres urbaines.
    5. `2046` — Le Réseau des Communs : une gouvernance ouverte où technologie et biodiversité coexistent en équilibre.

## 6. Accessibilité (Exigence clé du sujet NDI 2026)

- Ajouter une barre discrète en haut de l'écran (HTML) avec :
    - Compteur d'avancement (`Œuvres restaurées : X / 5`).
    - Bouton **« Mode Lecture Facile »** (remplace la police pixel par une police sans-serif haute lisibilité, augmente le contraste et la taille du texte).
    - Bouton **« Guide / Visite rapide »** permettant de parcourir toutes les fiches du musée directement au clavier/lecteur d'écran sans obligation de déplacer le personnage (accessibilité motrice et visuelle).
    - Bouton **« Réinitialiser la progression »**.
- Toutes les modales doivent gérer `role="dialog"`, `aria-modal="true"` et le focus clavier automatique.

## 7. Conteneurisation Docker (2 conteneurs distincts)

### 7.1 Conteneur `game` (`src/game/Dockerfile`)

Build multi-stage :

1. Stage `builder` (`node:20-alpine`) : `npm ci && npm run build`.
2. Stage `runner` (`nginx:alpine`) : copie `dist/` dans `/usr/share/nginx/html` et utilise `src/game/nginx.conf` (écoute sur le port 80, fallback SPA).

### 7.2 Conteneur `web` (`src/web/Dockerfile`)

- Créer ou vérifier le `Dockerfile` dans `src/web/` pour servir le site de présentation existant (ex: `nginx:alpine` pour un site statique, ou build Node -> Nginx si un framework est présent dans `src/web/`).
- Mettre à jour le bouton « Jouer » sur `src/web/` pour pointer vers l'URL du jeu (configurable ou par défaut `http://localhost:8081`).

### 7.3 Orchestration (`docker-compose.yml` à la racine)

```yaml
services:
    web:
        build:
            context: ./src/web
        ports:
            - "8080:80"
        restart: unless-stopped

    game:
        build:
            context: ./src/game
        ports:
            - "8081:80"
        restart: unless-stopped
```

## 8. Plan d'exécution pour l'agent IDE

Exécuter ces étapes dans l'ordre, en vérifiant que chaque étape compile sans erreur :

1. **Inspection :** Examiner le contenu actuel de `src/web/` pour identifier sa stack, préparer son `Dockerfile` et l'adapter a l'ambiance du projet.
2. **Initialisation du jeu :** Créer le projet Vite + TypeScript + Phaser 3 dans `src/game/`.
3. **Données :** Créer `src/game/src/data/exhibits.json` avec les 9 œuvres (4 passées, 5 solarpunk).
4. **Sprites procéduraux :** Implémenter `pixelSprites.ts` pour générer le joueur, Archibald le conservateur, les tuiles (bois, pierre, verrière solarpunk, plantes, eau, murs), et les socles (intacts, effacés, restaurés).
5. **Scène du musée :** Implémenter `MuseumScene.ts` (tilemap 45x20, collisions, déplacements, suivi caméra, détection de proximité, effets de particules solarpunk).
6. **UI & Accessibilité :** Implémenter `ModalManager.ts` et `styles.css` (plaques muséales, quiz de restauration, barre HUD, mode Lecture Facile, mode Visite rapide accessible).
7. **Persistance :** Implémenter `storage.ts` pour sauvegarder les œuvres consultées et restaurées dans `localStorage`.
8. **Docker & Intégration :** Créer `src/game/Dockerfile`, `src/game/nginx.conf`, `src/web/Dockerfile` et `docker-compose.yml`. Relier le bouton de lancement de `src/web/` vers le service `game`.
9. **Vérification :** Lancer `npm run build` dans `src/game/` et vérifier la validité de `docker compose config`.
