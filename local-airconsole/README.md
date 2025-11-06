# 🎮 Local AirConsole

Une implémentation locale du système AirConsole permettant de transformer des smartphones en manettes pour jouer à des jeux sur un écran principal, le tout en réseau local sans dépendre des serveurs officiels AirConsole.

## 📋 Table des matières

- [Technologies](#-technologies)
- [Architecture](#-architecture)
- [Installation](#-installation)
- [Utilisation](#-utilisation)
- [Fonctionnalités](#-fonctionnalités)
- [Structure du projet](#-structure-du-projet)
- [Protocole de communication](#-protocole-de-communication)
- [Développement](#-développement)
- [Jeux disponibles](#-jeux-disponibles)
- [Troubleshooting](#-troubleshooting)

## 🛠️ Technologies

### Backend
- **Node.js** - Runtime JavaScript serveur
- **Express.js** - Framework web pour servir les fichiers statiques
- **Socket.IO** (v4.6.1) - Communication temps réel WebSocket entre screen et controllers
- **fs-extra** - Gestion des fichiers (copie automatique des assets)

### Frontend
- **HTML5/CSS3** - Interface utilisateur
- **Vanilla JavaScript** - Logique côté client (pas de framework)
- **Canvas API** - Rendu des jeux 2D
- **Touch Events API** - Gestion des contrôles tactiles
- **Vibration API** - Feedback haptique sur mobile
- **Orientation API** - Détection du mode paysage/portrait

### Patterns & Architecture
- **State Machine Pattern** - Gestion des états du jeu (LOBBY → PLAYING → GAME_OVER)
- **Event-driven Architecture** - Communication par événements Socket.IO
- **Room-based System** - Système de salles avec codes à 6 caractères
- **Responsive Design** - Interface adaptative mobile/desktop

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                       ARCHITECTURE                           │
└─────────────────────────────────────────────────────────────┘

    📺 SCREEN (PC/TV)                🎮 CONTROLLERS (Smartphones)
         │                                      │
         │                                      │
         └──────────────┬───────────────────────┘
                        │
                   Socket.IO
                        │
              ┌─────────▼─────────┐
              │   Node.js Server  │
              │   (Port 3000)     │
              │                   │
              │  • Express        │
              │  • Socket.IO      │
              │  • Room Manager   │
              └───────────────────┘
```

### Flux de données

```
1. CRÉATION DE SALLE
   Screen → Server: screen:join
   Server → Screen: roomCode (ex: "ABC123")

2. CONNEXION CONTROLLER
   Controller → Server: controller:join + roomCode + nickname
   Server → Controller: playerData (deviceId, color, etc.)
   Server → Screen: player:connected

3. NAVIGATION LOBBY
   Controller → Server: gamepad input (D-pad)
   Server → Screen: controller:message
   Screen: Update UI (cursors, selection)

4. LANCEMENT JEU
   Controller → Server: gamepad input (button A)
   Server → Screen: controller:message
   Screen: Validate & start game
   Screen → Server → All: game_started

5. GAMEPLAY
   Controller → Server: gamepad input (movement, actions)
   Server → Screen: controller:message
   Screen: Update game state & render
```

## 📦 Installation

### Prérequis

- **Node.js** v14+ et npm
- Réseau local WiFi (même réseau pour tous les appareils)

### Installation

```bash
# Cloner le repository
git clone <repository-url>
cd local-airconsole

# Installer les dépendances
npm install

# Démarrer le serveur
npm run dev
```

Le serveur démarre sur :
- **Local**: http://localhost:3000
- **Network**: http://192.168.x.x:3000 (affiché au démarrage)

## 🚀 Utilisation

### 1. Lancer le Screen (PC/TV)

```bash
npm run dev
```

Ouvrir dans le navigateur : http://localhost:3000/screen

Un code de salle à 6 caractères s'affiche (ex: "ABC123")

### 2. Connecter les Controllers (Smartphones)

Sur chaque smartphone, ouvrir : http://192.168.x.x:3000/controller

1. Entrer un pseudo
2. Entrer le code de salle affiché sur le screen
3. Appuyer sur "Rejoindre"

### 3. Naviguer dans la bibliothèque

**En mode portrait :**
- Interface classique avec boutons

**En mode paysage (horizontal) :**
- 🎮 La manette tactile s'active automatiquement !
- **D-Pad** (croix directionnelle) : Naviguer dans le catalogue de jeux
- Chaque joueur voit un curseur coloré sur le screen

### 4. Lancer un jeu

1. Tous les joueurs naviguent vers le même jeu
2. Le jeu devient **sélectionné** (bordure verte sur le screen)
3. N'importe quel joueur appuie sur **bouton A** pour lancer
4. Le jeu démarre ! 🎉

### 5. Jouer

**Space Invaders :**
- **D-Pad gauche/droite** : Déplacer le vaisseau
- **Bouton A** : Tirer
- Mode coopératif : tous les joueurs partagent le score

## ✨ Fonctionnalités

### Système de Rooms
- ✅ Codes de salle uniques à 6 caractères (MAJUSCULES)
- ✅ 1 screen par salle
- ✅ Jusqu'à 4 controllers par salle
- ✅ Reconnexion automatique en cas de déconnexion
- ✅ Attribution automatique de couleurs aux joueurs

### Manette Tactile
- ✅ **D-Pad** : 4 directions (haut, bas, gauche, droite)
- ✅ **Boutons d'action** : A (vert), B (rouge), X (bleu), Y (jaune)
- ✅ **Gâchettes** : L et R (shoulder buttons)
- ✅ **Feedback visuel** : Animation au toucher
- ✅ **Vibration** : Retour haptique (si supporté)
- ✅ **Multi-touch** : Plusieurs boutons simultanés

### Détection d'orientation
- ✅ **Portrait** → Interface normale (menus, lobby)
- ✅ **Paysage** → Manette tactile (mode jeu)
- ✅ Transition automatique et fluide

### State Machine
```
LOBBY (0)
  ↓ (tous les joueurs sur le même jeu + bouton A)
PLAYING (1)
  ↓ (fin de partie)
GAME_OVER (2)
  ↓ (retour automatique après 3s)
LOBBY (0)
```

### Catalogue de jeux
- ✅ Interface grid responsive (3 colonnes)
- ✅ Navigation avec curseurs multi-joueurs
- ✅ Sélection collaborative (tous sur le même jeu)
- ✅ Statuts : "Disponible" / "Bientôt disponible"
- ✅ Validation des prérequis avant lancement

## 📁 Structure du projet

```
local-airconsole/
├── server/
│   ├── index.js                 # Serveur Express + Socket.IO
│   ├── roomManager.js           # Gestion des rooms et codes
│   └── public/                  # Fichiers servis (auto-générés)
│       ├── screen/
│       │   ├── index.html
│       │   └── screen.js
│       └── controller/
│           ├── index.html
│           └── controller.js
│
├── client/
│   ├── screen/
│   │   ├── index.html           # Interface screen (TV/PC)
│   │   └── screen.js            # Logique screen + jeux
│   └── controller/
│       ├── index.html           # Interface controller (mobile)
│       └── controller.js        # Logique controller + gamepad
│
├── package.json
└── README.md
```

### Fichiers clés

#### `server/index.js`
- Serveur Express sur port 3000
- Socket.IO pour WebSockets
- Copie automatique de `client/` vers `server/public/`
- Gestion des événements screen/controller

#### `server/roomManager.js`
- Génération de codes de salle aléatoires
- Validation des codes
- Gestion du mapping room ↔ devices

#### `client/screen/screen.js`
- State machine (LOBBY/PLAYING/GAME_OVER)
- Gestion du catalogue de jeux
- Logique de navigation multi-joueurs
- Implémentation des jeux (Space Invaders)
- Rendu Canvas

#### `client/controller/controller.js`
- Connexion aux salles
- Détection d'orientation
- Gamepad tactile (D-pad, boutons, gâchettes)
- Envoi des inputs au screen via Socket.IO

## 🔌 Protocole de communication

### Événements Socket.IO

#### Screen → Server

```javascript
// Créer une room
socket.emit('screen:join', (response) => {
  // response: { roomCode: "ABC123", controllers: [...] }
});

// Broadcast message à tous les controllers
socket.emit('screen:message', {
  to: 'all',  // ou deviceId spécifique
  data: { type: 'game_started' }
});

// Update game state
socket.emit('screen:state', GameState.PLAYING);
```

#### Controller → Server

```javascript
// Rejoindre une room
socket.emit('controller:join', { roomCode, nickname }, (response) => {
  // response: { playerData: {...}, gameState: 0 }
});

// Envoyer un input gamepad
socket.emit('controller:message', {
  type: 'gamepad',
  input: 'dpad',
  direction: 'left',
  pressed: true
});
```

#### Server → Screen

```javascript
// Nouveau joueur connecté
socket.on('player:connected', (playerData) => {
  // playerData: { deviceId, nickname, color }
});

// Joueur déconnecté
socket.on('player:disconnected', (deviceId) => {});

// Message d'un controller
socket.on('controller:message', ({ from, playerData, data }) => {
  // data: gamepad input
});
```

#### Server → Controller

```javascript
// Screen déconnecté
socket.on('screen:disconnected', () => {});

// Changement d'état
socket.on('screen:state', (newState) => {
  // newState: 0 (LOBBY), 1 (PLAYING), 2 (GAME_OVER)
});

// Message du screen
socket.on('screen:message', (data) => {
  // data: { type: 'game_started', ... }
});
```

### Messages Gamepad

```javascript
// D-Pad
{
  type: 'gamepad',
  input: 'dpad',
  direction: 'up' | 'down' | 'left' | 'right',
  pressed: true | false
}

// Action buttons (A/B/X/Y)
{
  type: 'gamepad',
  input: 'action',
  button: 'A' | 'B' | 'X' | 'Y',
  pressed: true | false
}

// Shoulder buttons (L/R)
{
  type: 'gamepad',
  input: 'shoulder',
  button: 'L' | 'R',
  pressed: true | false
}
```

## 🎮 Jeux disponibles

### Space Invaders (Disponible)

**Type** : Shoot'em up coopératif
**Joueurs** : 1-4
**Contrôles** :
- **D-Pad gauche/droite** : Déplacer le vaisseau
- **Bouton A** : Tirer

**Objectif** : Éliminer tous les aliens avant qu'ils atteignent le bas de l'écran

**Implémentation** : `client/screen/screen.js` (lignes 13-241)

### Jeux à venir

- 🏓 **Pong** (2 joueurs)
- 🔴 **Puissance 4** (2 joueurs)
- 🏎️ **Course** (2-4 joueurs)
- 🦘 **Platformer** (1-4 joueurs)
- ⚔️ **Combat** (2-4 joueurs)

## 💻 Développement

### Ajouter un nouveau jeu

#### 1. Créer la classe du jeu

```javascript
// Dans client/screen/screen.js
class MonJeu {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;
    this.players = new Map();

    this.init();
  }

  init() {
    // Initialiser le jeu
  }

  addPlayer(deviceId, nickname, color) {
    // Ajouter un joueur
    this.players.set(deviceId, { deviceId, nickname, color });
  }

  start() {
    this.running = true;
    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  handleInput(deviceId, input, data) {
    // Gérer les inputs gamepad
    const player = this.players.get(deviceId);
    if (!player) return;

    if (data.input === 'dpad' && data.pressed) {
      // Mouvement
    }

    if (data.input === 'action' && data.button === 'A' && data.pressed) {
      // Action
    }
  }

  update() {
    // Logique du jeu
  }

  draw() {
    // Rendu graphique
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Dessiner les éléments
  }

  gameLoop() {
    if (!this.running) return;

    this.update();
    this.draw();

    requestAnimationFrame(() => this.gameLoop());
  }
}
```

#### 2. Ajouter au catalogue

```javascript
// Dans ScreenApp.constructor()
this.games = [
  // ...
  {
    id: 'mon-jeu',
    title: 'Mon Jeu',
    icon: '🎲',
    players: '1-4 joueurs',
    status: 'available'  // ou 'coming-soon'
  }
];
```

#### 3. Ajouter la logique de lancement

```javascript
// Dans enterGame()
if (this.selectedGame && this.selectedGame.id === 'mon-jeu') {
  this.startMonJeu();
}

startMonJeu() {
  const canvas = document.getElementById('game-canvas');
  this.currentGame = new MonJeu(canvas, (result) => {
    this.handleGameOver(result);
  });

  this.players.forEach(player => {
    this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
  });

  this.currentGame.start();
  this.log('Mon Jeu démarré!');
}
```

### Scripts disponibles

```bash
# Démarrer le serveur en mode dev (avec watch)
npm run dev

# Démarrer seulement le serveur
npm start

# Copier manuellement les fichiers client
npm run copy:client
```

### Cache navigateur

**Attention** : Pendant le développement, le cache du navigateur peut empêcher de voir les changements.

**Solutions** :
1. **Navigation privée** (CTRL+SHIFT+N)
2. **Hard refresh** : F12 → clic droit sur refresh → "Vider le cache et actualiser"
3. **URL avec version** : `?v=2` (ex: `http://localhost:3000/screen?v=2`)

## 🐛 Troubleshooting

### Le serveur ne démarre pas

```bash
# Tuer le processus sur le port 3000
lsof -ti:3000 | xargs kill -9

# Relancer
npm run dev
```

### Les controllers ne se connectent pas

1. ✅ Vérifier que tous les appareils sont sur le même réseau WiFi
2. ✅ Utiliser l'IP réseau (192.168.x.x), pas localhost
3. ✅ Vérifier que le firewall autorise le port 3000
4. ✅ Vérifier les logs du serveur

### La manette ne s'affiche pas

1. ✅ Vérifier que vous êtes bien **connecté** à une salle (pas juste sur la page de connexion)
2. ✅ Tourner le téléphone en **mode paysage** (horizontal)
3. ✅ Vérifier dans la console JavaScript (F12)
4. ✅ Recharger la page si nécessaire

### Les boutons ne répondent pas

1. ✅ Vérifier que le jeu est bien en état **PLAYING** (pas LOBBY)
2. ✅ Vérifier les logs dans la console
3. ✅ Tester avec la souris sur desktop
4. ✅ Vérifier que `handleGamepadInput()` est bien appelé

### Le jeu ne se lance pas

Conditions requises :
- ✅ Au moins **2 joueurs** connectés (configurable dans `GAME_CONFIG.MIN_PLAYERS`)
- ✅ Tous les joueurs sur le **même jeu** (sélection collaborative)
- ✅ Le jeu a le statut **"available"** (pas "coming-soon")

Vérifier les logs du screen pour voir les messages d'erreur.

### Latence élevée

- ✅ Utiliser une connexion WiFi 5GHz si possible
- ✅ Rapprocher les appareils du routeur
- ✅ Réduire le nombre d'appareils sur le réseau
- ✅ La latence normale est de 5-20ms en réseau local

## 📚 Documentation complémentaire

- **Socket.IO docs** - https://socket.io/docs/v4/
- **Canvas API** - https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API

## 🎯 Roadmap

- [ ] Ajouter les 5 jeux restants
- [ ] Système de scores persistants
- [ ] Replay de parties
- [ ] Personnalisation des couleurs joueurs
- [ ] Mode spectateur
- [ ] Chat intégré
- [ ] Enregistrement de parties
- [ ] Support des joysticks virtuels (analog stick)
- [ ] Support PWA (Progressive Web App)
- [ ] Mode tournoi

## 📄 License

MIT

## 👥 Auteur

Baptiste - Projet EpiAirConsole

---

**Prêt à jouer !** 🚀

Pour toute question, consultez les logs du serveur et la console du navigateur (F12).
