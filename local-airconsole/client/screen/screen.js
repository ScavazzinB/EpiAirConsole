// Screen App with State Machine Pattern (Socket.IO version)

// Game States
const GameState = {
  LOBBY: 0,
  PLAYING: 1,
  GAME_OVER: 2
};

/**
 * Space Invaders Game
 */
class SpaceInvadersGame {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;

    // Game state
    this.score = 0;
    this.lives = 3;
    this.players = new Map();

    // Aliens
    this.aliens = [];
    this.alienRows = 4;
    this.alienCols = 8;
    this.alienSize = 30;
    this.alienSpeed = 1;
    this.alienDirection = 1;
    this.alienMoveDown = false;

    // Bullets
    this.bullets = [];
    this.bulletSpeed = 5;

    this.init();
  }

  init() {
    // Create aliens
    for (let row = 0; row < this.alienRows; row++) {
      for (let col = 0; col < this.alienCols; col++) {
        this.aliens.push({
          x: col * (this.alienSize + 20) + 100,
          y: row * (this.alienSize + 15) + 50,
          width: this.alienSize,
          height: this.alienSize,
          alive: true
        });
      }
    }
  }

  addPlayer(deviceId, nickname, color) {
    const playerWidth = 40;
    const playerHeight = 30;
    const numPlayers = this.players.size;

    // Space players evenly at bottom
    const spacing = this.canvas.width / (4 + 1);
    const x = spacing * (numPlayers + 1) - playerWidth / 2;

    this.players.set(deviceId, {
      deviceId,
      nickname,
      color,
      x,
      y: this.canvas.height - 60,
      width: playerWidth,
      height: playerHeight,
      moving: 0, // -1 left, 0 stop, 1 right
      speed: 5
    });
  }

  start() {
    this.running = true;
    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  handleInput(deviceId, input, data) {
    const player = this.players.get(deviceId);
    if (!player) return;

    if (input === 'dpad') {
      if (data.direction === 'left') {
        player.moving = data.pressed ? -1 : 0;
      } else if (data.direction === 'right') {
        player.moving = data.pressed ? 1 : 0;
      }
    } else if (input === 'action' && data.button === 'A' && data.pressed) {
      this.shoot(player);
    }
  }

  shoot(player) {
    this.bullets.push({
      x: player.x + player.width / 2 - 2,
      y: player.y,
      width: 4,
      height: 10,
      speed: this.bulletSpeed,
      playerId: player.deviceId
    });
  }

  update() {
    // Update players
    this.players.forEach(player => {
      if (player.moving !== 0) {
        player.x += player.moving * player.speed;
        // Keep in bounds
        player.x = Math.max(0, Math.min(this.canvas.width - player.width, player.x));
      }
    });

    // Update bullets
    this.bullets = this.bullets.filter(bullet => {
      bullet.y -= bullet.speed;

      // Remove if off screen
      if (bullet.y < 0) return false;

      // Check collision with aliens
      for (let alien of this.aliens) {
        if (alien.alive && this.checkCollision(bullet, alien)) {
          alien.alive = false;
          this.score += 10;
          document.getElementById('game-score').textContent = this.score;
          return false; // Remove bullet
        }
      }

      return true;
    });

    // Update aliens
    let moveDown = false;
    let changeDirection = false;

    this.aliens.forEach(alien => {
      if (!alien.alive) return;

      alien.x += this.alienSpeed * this.alienDirection;

      // Check boundaries
      if (alien.x <= 0 || alien.x + alien.width >= this.canvas.width) {
        changeDirection = true;
        moveDown = true;
      }
    });

    if (changeDirection) {
      this.alienDirection *= -1;
      if (moveDown) {
        this.aliens.forEach(alien => {
          if (alien.alive) alien.y += 20;
        });
      }
    }

    // Check if aliens reached bottom
    const aliveAliens = this.aliens.filter(a => a.alive);
    if (aliveAliens.length === 0) {
      this.win();
    } else if (aliveAliens.some(a => a.y + a.height >= this.canvas.height - 80)) {
      this.lose();
    }
  }

  checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
  }

  draw() {
    // Clear canvas
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw aliens
    this.ctx.fillStyle = '#0f0';
    this.aliens.forEach(alien => {
      if (alien.alive) {
        this.ctx.fillRect(alien.x, alien.y, alien.width, alien.height);
        // Draw alien face
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(alien.x + 8, alien.y + 8, 6, 6);
        this.ctx.fillRect(alien.x + 16, alien.y + 8, 6, 6);
        this.ctx.fillStyle = '#0f0';
      }
    });

    // Draw players
    this.players.forEach(player => {
      this.ctx.fillStyle = player.color;
      this.ctx.fillRect(player.x, player.y, player.width, player.height);
      // Draw player turret
      this.ctx.fillRect(player.x + player.width / 2 - 3, player.y - 5, 6, 5);

      // Draw player name
      this.ctx.fillStyle = '#fff';
      this.ctx.font = '12px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(player.nickname, player.x + player.width / 2, player.y + player.height + 15);
    });

    // Draw bullets
    this.ctx.fillStyle = '#ff0';
    this.bullets.forEach(bullet => {
      this.ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
    });
  }

  gameLoop() {
    if (!this.running) return;

    this.update();
    this.draw();

    requestAnimationFrame(() => this.gameLoop());
  }

  win() {
    this.stop();
    this.onGameOver({ winner: 'all', score: this.score });
  }

  lose() {
    this.stop();
    this.onGameOver({ winner: null, score: this.score });
  }
}

const STATE_NAMES = {
  [GameState.LOBBY]: 'Lobby',
  [GameState.PLAYING]: 'En jeu',
  [GameState.GAME_OVER]: 'Terminé'
};

const GAME_CONFIG = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 4
};

class ScreenApp {
  constructor() {
    this.socket = null;
    this.roomCode = null;
    this.players = new Map();
    this.currentState = GameState.LOBBY;
    this.selectedGame = null;
    this.currentGame = null; // Active game instance

    // Game catalog
    this.games = [
      {
        id: 'space-invaders',
        title: 'Space Invaders',
        icon: '👾',
        players: '1-4 joueurs',
        status: 'available'
      },
      {
        id: 'pong',
        title: 'Pong',
        icon: '🏓',
        players: '2 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'puissance4',
        title: 'Puissance 4',
        icon: '🔴',
        players: '2 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'racing',
        title: 'Course',
        icon: '🏎️',
        players: '2-4 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'platformer',
        title: 'Platformer',
        icon: '🦘',
        players: '1-4 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'battle',
        title: 'Combat',
        icon: '⚔️',
        players: '2-4 joueurs',
        status: 'coming-soon'
      }
    ];

    // Player positions in catalog (grid index)
    this.playerPositions = new Map();

    // State machine transitions
    this.transitions = {
      [GameState.LOBBY]: {
        entryAction: () => this.enterLobby(),
        exitAction: () => this.exitLobby()
      },
      [GameState.PLAYING]: {
        entryAction: () => this.enterGame(),
        exitAction: () => this.exitGame()
      },
      [GameState.GAME_OVER]: {
        entryAction: () => this.enterGameOver()
      }
    };

    this.init();
  }

  init() {
    this.log('Initialisation du Screen...');
    this.updateStatus('Connexion au serveur...');

    // Connect to Socket.IO server
    this.socket = io();

    this.setupSocketHandlers();
    this.joinAsScreen();
  }

  setupSocketHandlers() {
    this.socket.on('connect', () => {
      this.log('✅ Connecté au serveur');
    });

    this.socket.on('disconnect', () => {
      this.log('❌ Déconnecté du serveur');
      this.updateStatus('❌ Déconnecté - Reconnexion...');
    });

    // Player events
    this.socket.on('player:connected', (playerData) => {
      this.onPlayerConnect(playerData);
    });

    this.socket.on('player:disconnected', (deviceId) => {
      this.onPlayerDisconnect(deviceId);
    });

    this.socket.on('player:ready', ({ deviceId, ready }) => {
      this.handlePlayerReady(deviceId, ready);
    });

    // Messages from controllers
    this.socket.on('controller:message', ({ from, playerData, data }) => {
      this.handleMessage(from, playerData, data);
    });
  }

  joinAsScreen() {
    this.socket.emit('screen:join', (response) => {
      if (response.error) {
        this.log(`❌ Erreur: ${response.error}`);
        this.updateStatus(`❌ ${response.error}`);
        return;
      }

      this.roomCode = response.roomCode;
      this.log(`✅ Room créée: ${this.roomCode}`);

      // Show room code
      document.getElementById('code-display').textContent = this.roomCode;
      document.getElementById('room-code').style.display = 'block';

      // Start in lobby
      this.transitionToState(GameState.LOBBY);

      // Add already connected controllers
      if (response.controllers) {
        response.controllers.forEach(player => this.onPlayerConnect(player));
      }
    });
  }

  /**
   * State Machine: Transition to new state
   */
  transitionToState(newState) {
    if (this.currentState === newState) return;

    this.log(`État: ${STATE_NAMES[this.currentState]} → ${STATE_NAMES[newState]}`);

    // Exit current state
    if (this.transitions[this.currentState].exitAction) {
      this.transitions[this.currentState].exitAction();
    }

    // Update state
    this.currentState = newState;

    // Enter new state
    this.transitions[newState].entryAction();

    // Sync state to server
    this.socket.emit('screen:state', newState);
  }

  /**
   * LOBBY State: Entry
   */
  enterLobby() {
    this.log('Entrée dans le LOBBY');
    this.updateStatus('🎮 En attente de joueurs - Naviguez dans le catalogue');

    // Show lobby UI
    this.showLobbyUI();
    this.renderGameCatalog();
    this.updatePlayersList();
    this.setupStartButton();

    // Send state update to all controllers
    this.broadcast({
      type: 'state_update',
      gameState: GameState.LOBBY
    });
  }

  exitLobby() {
    this.log('Sortie du LOBBY');
  }

  /**
   * PLAYING State: Entry
   */
  enterGame() {
    this.log('Démarrage du jeu');
    this.updateStatus(`🎮 Jeu en cours (${this.players.size} joueurs)`);

    // Show game UI
    this.showGameUI();

    // Update game title
    if (this.selectedGame) {
      document.getElementById('game-title').textContent = `${this.selectedGame.icon} ${this.selectedGame.title}`;
    }

    // Initialize game based on selected game
    if (this.selectedGame && this.selectedGame.id === 'space-invaders') {
      this.startSpaceInvaders();
    }

    // Notify controllers
    this.broadcast({ type: 'game_started' });
  }

  startSpaceInvaders() {
    const canvas = document.getElementById('game-canvas');
    this.currentGame = new SpaceInvadersGame(canvas, (result) => {
      this.handleGameOver(result);
    });

    // Add all players to game
    this.players.forEach(player => {
      this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
    });

    // Start game
    this.currentGame.start();
    this.log('Space Invaders démarré!');
  }

  exitGame() {
    this.log('Fin du jeu');
  }

  /**
   * GAME_OVER State: Entry
   */
  enterGameOver() {
    this.log('Game Over');
    this.updateStatus('🏁 Partie terminée');
    this.showGameOverUI();
  }

  /**
   * Player Management: Connect
   */
  onPlayerConnect(playerData) {
    this.players.set(playerData.deviceId, playerData);
    this.log(`✅ ${playerData.nickname} connecté (${playerData.deviceId})`);

    // Initialize player position in catalog (start at index 0)
    this.playerPositions.set(playerData.deviceId, 0);

    this.updatePlayersList();
    this.updateGameCatalogCursors();
    this.checkStartGame();
    this.sendPlayerListToAll();
  }

  /**
   * Player Management: Disconnect
   */
  onPlayerDisconnect(deviceId) {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`❌ ${player.nickname} déconnecté`);
    this.players.delete(deviceId);
    this.playerPositions.delete(deviceId);

    // If in game and someone leaves, return to lobby
    if (this.currentState === GameState.PLAYING) {
      this.log('Joueur parti pendant le jeu - retour au lobby');
      this.transitionToState(GameState.LOBBY);
    }

    this.updatePlayersList();
    this.updateGameCatalogCursors();
    this.checkStartGame();
    this.sendPlayerListToAll();
  }

  /**
   * Message Handler
   */
  handleMessage(from, playerData, data) {
    this.log(`📥 Message de ${playerData.nickname}: ${JSON.stringify(data)}`);

    switch (data.type) {
      case 'ready':
        this.handlePlayerReady(from, data.ready);
        break;

      case 'start_game':
        if (this.currentState === GameState.LOBBY) {
          this.handleStartGame();
        }
        break;

      case 'move':
        if (this.currentState === GameState.PLAYING) {
          this.log(`🎮 ${playerData.nickname} bouge: ${data.direction}`);
          // TODO: Implement game logic
        }
        break;

      case 'action':
        if (this.currentState === GameState.PLAYING) {
          this.log(`🎯 ${playerData.nickname} action: ${data.action}`);
          // TODO: Implement game logic
        }
        break;

      case 'gamepad':
        if (this.currentState === GameState.PLAYING) {
          this.handleGamepadInput(playerData, data);
        } else if (this.currentState === GameState.LOBBY) {
          this.handleLobbyNavigation(playerData, data);
        }
        break;

      default:
        this.log(`⚠️ Type de message inconnu: ${data.type}`);
    }
  }

  /**
   * Handle Gamepad Input
   */
  handleGamepadInput(playerData, data) {
    // Send input to current game
    if (this.currentGame && this.currentGame.handleInput) {
      this.currentGame.handleInput(playerData.deviceId, data.input, data);
    }
  }

  /**
   * Handle Game Over
   */
  handleGameOver(result) {
    this.log(`Game Over! Score: ${result.score}`);

    // Stop current game
    if (this.currentGame) {
      this.currentGame.stop();
      this.currentGame = null;
    }

    // Return to lobby after 3 seconds
    setTimeout(() => {
      this.transitionToState(GameState.LOBBY);
    }, 3000);
  }

  /**
   * Game Logic: Player Ready
   */
  handlePlayerReady(deviceId, ready) {
    const player = this.players.get(deviceId);
    if (!player) return;

    player.ready = ready;
    this.log(`${player.nickname} ${ready ? '✅ prêt' : '❌ pas prêt'}`);

    this.updatePlayersList();
    this.checkStartGame();
    this.sendPlayerListToAll();
  }

  /**
   * Game Logic: Start Game
   */
  handleStartGame() {
    if (this.players.size < GAME_CONFIG.MIN_PLAYERS) {
      this.log(`⚠️ Pas assez de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`);
      return;
    }

    if (!this.selectedGame) {
      this.log(`⚠️ Aucun jeu sélectionné`);
      return;
    }

    if (this.selectedGame.status !== 'available') {
      this.log(`⚠️ ${this.selectedGame.title} n'est pas encore disponible`);
      return;
    }

    this.log(`🎮 Démarrage de ${this.selectedGame.title} avec ${this.players.size} joueurs`);
    this.transitionToState(GameState.PLAYING);
  }

  /**
   * Setup Start Button
   */
  setupStartButton() {
    const startBtn = document.getElementById('start-btn');
    if (!startBtn) return;

    // Remove old listeners
    const newBtn = startBtn.cloneNode(true);
    startBtn.parentNode.replaceChild(newBtn, startBtn);

    // Add new listener
    newBtn.addEventListener('click', () => {
      this.handleStartGame();
    });
  }

  /**
   * Communication: Broadcast to all controllers
   */
  broadcast(message) {
    this.socket.emit('screen:message', { to: 'all', data: message });
  }

  /**
   * Communication: Send to specific controller
   */
  sendTo(deviceId, message) {
    this.socket.emit('screen:message', { to: deviceId, data: message });
  }

  /**
   * Send player list to all controllers
   */
  sendPlayerListToAll() {
    const playerList = Array.from(this.players.values());
    this.broadcast({
      type: 'player_list',
      players: playerList
    });
  }

  /**
   * UI: Show Lobby
   */
  showLobbyUI() {
    document.body.setAttribute('data-state', 'lobby');
    this.log('UI: Lobby affiché');
  }

  /**
   * UI: Show Game
   */
  showGameUI() {
    document.body.setAttribute('data-state', 'playing');
    this.log('UI: Game affiché');
  }

  /**
   * UI: Show Game Over
   */
  showGameOverUI() {
    document.body.setAttribute('data-state', 'game-over');
    this.log('UI: Game Over affiché');
  }

  /**
   * UI: Update players list
   */
  updatePlayersList() {
    const countEl = document.getElementById('player-count');
    const listEl = document.getElementById('players-list');

    if (countEl) {
      countEl.textContent = `${this.players.size}`;
    }

    if (!listEl) return;

    if (this.players.size === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; opacity: 0.7;">
          En attente de joueurs...<br>
          <small>Code: ${this.roomCode || '------'}</small>
        </div>
      `;
    } else {
      listEl.innerHTML = Array.from(this.players.values())
        .map(player => `
          <div class="player">
            <div class="player-color" style="background: ${player.color}"></div>
            <div style="flex: 1;">
              <strong>${player.nickname}</strong>
              <div style="font-size: 0.9rem; opacity: 0.8;">ID: ${player.deviceId.substring(0, 8)}...</div>
            </div>
            ${player.ready ? '<span style="color: #10b981;">✓ Prêt</span>' : '<span style="opacity: 0.5;">En attente</span>'}
          </div>
        `)
        .join('');
    }
  }

  /**
   * UI: Update status
   */
  updateStatus(message) {
    const statusEl = document.getElementById('status');
    if (statusEl) {
      statusEl.textContent = message;
    }
  }

  /**
   * GAME CATALOG: Render
   */
  renderGameCatalog() {
    const gamesGrid = document.getElementById('games-grid');
    if (!gamesGrid) return;

    if (this.games.length === 0) {
      gamesGrid.innerHTML = `
        <div class="empty-catalog">
          <div class="empty-catalog-icon">🎮</div>
          <h3>Aucun jeu disponible</h3>
          <p>Les jeux seront ajoutés prochainement...</p>
        </div>
      `;
      return;
    }

    gamesGrid.innerHTML = this.games
      .map((game, index) => `
        <div class="game-card" data-game-index="${index}" data-game-id="${game.id}">
          <div class="player-cursors" id="cursors-${index}"></div>
          <div class="game-icon">${game.icon}</div>
          <div class="game-title">${game.title}</div>
          <div class="game-players">${game.players}</div>
          ${game.status === 'coming-soon' ? '<div class="game-status coming-soon">Bientôt disponible</div>' : ''}
          ${game.status === 'available' ? '<div class="game-status available">✅ Disponible</div>' : ''}
        </div>
      `)
      .join('');

    // Initial cursor update
    this.updateGameCatalogCursors();
  }

  /**
   * GAME CATALOG: Update player cursors
   */
  updateGameCatalogCursors() {
    // Clear all cursors first
    document.querySelectorAll('.player-cursors').forEach(el => {
      el.innerHTML = '';
    });

    // Add cursor for each player
    this.playerPositions.forEach((position, deviceId) => {
      const player = this.players.get(deviceId);
      if (!player) return;

      const cursorsContainer = document.getElementById(`cursors-${position}`);
      if (!cursorsContainer) return;

      const cursor = document.createElement('div');
      cursor.className = 'player-cursor';
      cursor.style.background = player.color;
      cursor.title = player.nickname;
      cursorsContainer.appendChild(cursor);
    });

    // Highlight selected game if all players on same game
    this.updateSelectedGame();
  }

  /**
   * GAME CATALOG: Update selected game
   */
  updateSelectedGame() {
    // Remove all selected states
    document.querySelectorAll('.game-card').forEach(card => {
      card.classList.remove('selected');
    });

    // Check if all players are on the same game
    if (this.players.size === 0) return;

    const positions = Array.from(this.playerPositions.values());
    const allSame = positions.every(pos => pos === positions[0]);

    if (allSame) {
      const position = positions[0];
      const card = document.querySelector(`[data-game-index="${position}"]`);
      if (card) {
        card.classList.add('selected');
        this.selectedGame = this.games[position];
        this.log(`✅ Jeu sélectionné: ${this.selectedGame.title}`);
      }
    } else {
      this.selectedGame = null;
    }
  }

  /**
   * GAME CATALOG: Handle lobby navigation
   */
  handleLobbyNavigation(playerData, data) {
    // Handle D-pad for navigation
    if (data.input === 'dpad' && data.pressed) {
      const currentPos = this.playerPositions.get(playerData.deviceId) || 0;
      let newPos = currentPos;

      const cols = 3; // Grid columns (from CSS)
      const totalGames = this.games.length;

      switch (data.direction) {
        case 'left':
          if (currentPos % cols !== 0) newPos = currentPos - 1;
          break;
        case 'right':
          if ((currentPos + 1) % cols !== 0 && currentPos < totalGames - 1) newPos = currentPos + 1;
          break;
        case 'up':
          if (currentPos >= cols) newPos = currentPos - cols;
          break;
        case 'down':
          if (currentPos + cols < totalGames) newPos = currentPos + cols;
          break;
      }

      if (newPos !== currentPos) {
        this.playerPositions.set(playerData.deviceId, newPos);
        this.updateGameCatalogCursors();

        // Send feedback to controller
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 20
        });

        this.log(`🕹️ ${playerData.nickname}: ${this.games[newPos].title}`);
      }
    }

    // Handle button A to start game
    else if (data.input === 'action' && data.button === 'A' && data.pressed) {
      this.log(`🎮 ${playerData.nickname} a pressé A pour lancer le jeu`);

      // Check if can start game
      if (this.players.size < GAME_CONFIG.MIN_PLAYERS) {
        this.log(`⚠️ Pas assez de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100  // Short error vibration
        });
        return;
      }

      if (!this.selectedGame) {
        this.log(`⚠️ Aucun jeu sélectionné (tous les joueurs doivent être sur le même jeu)`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100
        });
        return;
      }

      if (this.selectedGame.status !== 'available') {
        this.log(`⚠️ ${this.selectedGame.title} n'est pas encore disponible`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100
        });
        return;
      }

      // All checks passed - start the game!
      this.log(`✅ Lancement de ${this.selectedGame.title} par ${playerData.nickname}`);

      // Send success vibration to all players
      this.players.forEach(player => {
        this.sendTo(player.deviceId, {
          type: 'vibrate',
          duration: 200
        });
      });

      this.handleStartGame();
    }
  }

  /**
   * GAME CATALOG: Check if can start selected game
   */
  checkStartGame() {
    const hasEnoughPlayers = this.players.size >= GAME_CONFIG.MIN_PLAYERS;
    const hasSelectedGame = this.selectedGame !== null;
    const isGameAvailable = hasSelectedGame && this.selectedGame.status === 'available';
    const canStart = hasEnoughPlayers && hasSelectedGame && isGameAvailable;
    const startBtn = document.getElementById('start-btn');

    if (startBtn) {
      startBtn.style.display = 'block'; // Always show button in lobby

      if (canStart) {
        startBtn.textContent = `🎮 Démarrer ${this.selectedGame.title}`;
        startBtn.disabled = false;
        startBtn.style.opacity = '1';
        startBtn.style.cursor = 'pointer';
      } else if (!hasEnoughPlayers) {
        startBtn.textContent = `⏳ En attente de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      } else if (!hasSelectedGame) {
        startBtn.textContent = `📚 Sélectionnez un jeu (tous les joueurs sur le même)`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      } else if (!isGameAvailable) {
        startBtn.textContent = `⚠️ ${this.selectedGame.title} - Bientôt disponible`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      }
    }
  }

  /**
   * UI: Log message
   */
  log(message) {
    console.log(`[SCREEN] ${message}`);

    const messagesEl = document.getElementById('messages');
    if (!messagesEl) return;

    const time = new Date().toLocaleTimeString();
    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    messageEl.innerHTML = `<span class="message-time">[${time}]</span> ${message}`;

    messagesEl.insertBefore(messageEl, messagesEl.firstChild);

    // Keep only last 50 messages
    while (messagesEl.children.length > 51) { // +1 for h3
      messagesEl.removeChild(messagesEl.lastChild);
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ScreenApp());
} else {
  new ScreenApp();
}
