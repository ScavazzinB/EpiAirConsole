# EpiAirConsole

Une adaptation d'AirConsole : console de jeux en ligne qui s'exécute dans le navigateur et utilise les smartphones comme manettes.

## Technologies

- **Frontend**: TypeScript, HTML5, CSS3
- **SDK**: AirConsole SDK
- **Build**: Webpack, ts-loader
- **Backend** (à venir): Node.js, Express, Socket.IO

## Installation

```bash
# Installer les dépendances
npm install
```

## Développement

```bash
# Lancer le serveur de développement
npm run dev:client

# Le serveur démarre sur http://localhost:3000
```

## User Stories Implémentées

### US#1: Intégration SDK AirConsole
- Le SDK se charge automatiquement depuis le CDN AirConsole
- Les appareils connectés sont détectés et loggés dans la console
- Affichage du deviceId et de l'état de connexion

### US#2: Écran principal responsive
- Code de salle affiché en temps réel
- Liste des joueurs avec mise à jour automatique
- Interface responsive (desktop, tablette, mobile)
- Journal des événements en temps réel

## Utilisation

1. Démarrer l'application avec `npm run dev:client`
2. Ouvrir http://localhost:3000 dans un navigateur (l'écran principal)
3. Sur un smartphone, aller sur **airconsole.com**
4. Entrer le code de salle affiché
5. Le smartphone devient une manette

## Structure du projet

```
EpiAirConsole/
├── src/
│   ├── client/           # Code client (écran principal)
│   │   ├── index.html    # Page principale
│   │   ├── index.ts      # Logique AirConsole
│   │   └── styles.css    # Styles responsive
│   ├── server/           # Backend (à venir)
│   └── shared/           # Code partagé
├── public/               # Build output
├── assets/               # Ressources statiques
├── package.json
├── tsconfig.json
└── webpack.config.js
```

## Fonctionnalités

- Connexion/déconnexion d'appareils en temps réel
- Affichage du code de salle AirConsole
- Liste des joueurs avec avatars
- Journal des événements détaillé
- Interface responsive et moderne
- Logging console pour debug

## Critères d'acceptation validés

**US#1:**
- ✅ Le SDK se charge sans erreurs dans la console
- ✅ Les appareils connectés affichent leur deviceId dans l'interface et les logs

**US#2:**
- ✅ Code de salle visible et lisible
- ✅ Liste des joueurs mise à jour en temps réel
- ✅ Design responsive (desktop/tablette/mobile)

## Prochaines étapes

- Ajouter un lobby avec matchmaking
- Créer des mini-jeux (2-3)
- Implémenter le système de score
- Ajouter le backend avec Socket.IO
- Déploiement Docker
