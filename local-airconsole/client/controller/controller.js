// Controller App with State Machine Pattern (Socket.IO version)

// Game States
const GameState = {
  LOBBY: 0,
  PLAYING: 1,
  GAME_OVER: 2
};

const STATE_NAMES = {
  [GameState.LOBBY]: 'Lobby',
  [GameState.PLAYING]: 'En jeu',
  [GameState.GAME_OVER]: 'Terminé'
};

class ControllerApp {
  constructor() {
    this.socket = null;
    this.roomCode = null;
    this.playerData = null;
    this.currentState = null;
    this.isReady = false;
    this.isJoined = false;
    this.gamepadActive = false;
    this.pressedButtons = new Set();

    // State machine transitions
    this.transitions = {
      [GameState.LOBBY]: {
        entryAction: () => this.showLobbyUI()
      },
      [GameState.PLAYING]: {
        entryAction: () => this.showGameUI()
      },
      [GameState.GAME_OVER]: {
        entryAction: () => this.showGameOverUI()
      }
    };

    this.init();
  }

  init() {
    this.log('Initialisation du Controller...');
    this.updateStatus('Connexion au serveur...');

    // Connect to Socket.IO server
    this.socket = io();

    this.setupSocketHandlers();
    this.setupJoinForm();
    this.setupOrientationDetection();
    this.setupGamepad();
  }

  setupSocketHandlers() {
    this.socket.on('connect', () => {
      this.log('✅ Connecté au serveur');
      if (!this.isJoined) {
        this.updateStatus('✅ Connecté - Entrez le code');
      }
    });

    this.socket.on('disconnect', () => {
      this.log('❌ Déconnecté du serveur');
      this.updateStatus('❌ Déconnecté - Reconnexion...');
    });

    // Screen events
    this.socket.on('screen:disconnected', () => {
      this.log('⚠️ Screen déconnecté');
      this.updateStatus('⚠️ Screen déconnecté');
      this.isJoined = false;
      this.showJoinSection();
    });

    // State changes
    this.socket.on('screen:state', (newState) => {
      this.log(`État: ${STATE_NAMES[newState]}`);
      this.transitionToState(newState);
    });

    // Messages from screen
    this.socket.on('screen:message', (data) => {
      this.handleMessage(data);
    });
  }

  setupJoinForm() {
    const btnJoin = document.getElementById('btn-join');
    const nicknameInput = document.getElementById('nickname-input');
    const roomCodeInput = document.getElementById('room-code-input');

    // Auto-uppercase room code
    roomCodeInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.toUpperCase();
    });

    // Join button handler
    const joinHandler = () => {
      const nickname = nicknameInput.value.trim() || 'Player';
      const roomCode = roomCodeInput.value.trim().toUpperCase();

      if (roomCode.length !== 6) {
        this.addMessage('❌ Code de salle invalide (6 caractères)');
        return;
      }

      this.joinRoom(roomCode, nickname);
    };

    btnJoin.addEventListener('click', joinHandler);

    // Enter key on inputs
    [nicknameInput, roomCodeInput].forEach(input => {
      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          joinHandler();
        }
      });
    });
  }

  joinRoom(roomCode, nickname) {
    this.log(`Tentative de connexion à ${roomCode} en tant que ${nickname}`);
    this.updateStatus('Connexion à la salle...');

    this.socket.emit('controller:join', { roomCode, nickname }, (response) => {
      if (response.error) {
        this.log(`❌ Erreur: ${response.error}`);
        this.addMessage(`❌ ${response.error}`);
        this.updateStatus('❌ Erreur - Réessayez');
        return;
      }

      this.isJoined = true;
      this.roomCode = roomCode;
      this.playerData = response.playerData;
      this.log(`✅ Connecté à ${roomCode}`);

      // Hide join section, show player info
      document.getElementById('join-section').style.display = 'none';
      this.updatePlayerInfo();

      // Transition to current game state
      this.transitionToState(response.gameState);

      this.setupButtons();

      // Check orientation to activate gamepad if needed
      setTimeout(() => {
        const isLandscape = window.innerWidth > window.innerHeight;
        const isMobile = window.innerWidth < 926;
        if (isLandscape && isMobile) {
          this.activateGamepad();
        }
      }, 100);
    });
  }

  /**
   * State Machine: Transition to new state
   */
  transitionToState(newState) {
    if (this.currentState === newState) return;

    if (this.currentState !== null) {
      this.log(`État: ${STATE_NAMES[this.currentState]} → ${STATE_NAMES[newState]}`);
    } else {
      this.log(`État initial: ${STATE_NAMES[newState]}`);
    }

    this.currentState = newState;

    // Enter new state
    this.transitions[newState].entryAction();
  }

  /**
   * Handle Messages from Screen
   */
  handleMessage(data) {
    this.log(`📥 Message: ${JSON.stringify(data)}`);

    switch (data.type) {
      case 'game_started':
        this.log('🎮 Le jeu démarre!');
        this.addMessage('🎮 Le jeu démarre!');
        break;

      case 'game_over_menu':
        this.log('🏁 Menu de fin de partie');
        this.addMessage('⬅️ ➡️ pour naviguer, A pour valider');
        this.updateStatus('🏁 Fin de partie - Choisissez une option');
        this.vibrate(200);
        break;

      case 'your_turn':
        this.log('🎯 Votre tour!');
        this.addMessage('🎯 Votre tour!');
        this.vibrate(200);
        break;

      case 'vibrate':
        this.vibrate(data.duration);
        break;

      case 'game_result':
        this.handleGameResult(data.winner, data.reason);
        break;

      case 'player_list':
        this.updatePlayerCount(data.players.length);
        break;

      default:
        this.log(`⚠️ Type de message inconnu: ${data.type}`);
    }
  }

  /**
   * Handle Game Result
   */
  handleGameResult(winner, reason) {
    if (winner === null) {
      this.addMessage('🤝 Égalité!');
    } else if (winner === this.playerData?.deviceId) {
      this.addMessage('🏆 Vous avez gagné!');
      this.vibrate(500);
    } else {
      this.addMessage('😔 Vous avez perdu');
    }

    if (reason) {
      this.addMessage(`Raison: ${reason}`);
    }
  }

  /**
   * Setup Buttons
   */
  setupButtons() {
    // Ready Button
    const btnReady = document.getElementById('btn-ready');
    if (btnReady) {
      const readyHandler = () => {
        this.isReady = !this.isReady;
        this.socket.emit('controller:ready', this.isReady);
        btnReady.textContent = this.isReady ? '✓ Prêt' : '⏸ Pas prêt';
        btnReady.style.background = this.isReady ? '#10b981' : '#ef4444';
        this.addMessage(this.isReady ? '✅ Prêt!' : '⏸ Pas prêt');
      };

      btnReady.addEventListener('touchstart', (e) => {
        e.preventDefault();
        readyHandler();
      });
      btnReady.addEventListener('click', readyHandler);
    }

    // Start Game Button
    const btnStart = document.getElementById('btn-start');
    if (btnStart) {
      const startHandler = () => {
        this.sendMessage({ type: 'start_game' });
        this.addMessage('🎮 Demande de démarrage...');
      };

      btnStart.addEventListener('touchstart', (e) => {
        e.preventDefault();
        startHandler();
      });
      btnStart.addEventListener('click', startHandler);
    }

    // Game Buttons
    this.setupGameButton('btn-left', { type: 'move', direction: 'left' }, { type: 'move', direction: 'stop' });
    this.setupGameButton('btn-right', { type: 'move', direction: 'right' }, { type: 'move', direction: 'stop' });

    const btnAction = document.getElementById('btn-action');
    if (btnAction) {
      const actionHandler = () => {
        this.sendMessage({ type: 'action', action: 'button_pressed' });
        this.addMessage('🎯 Action envoyée');
      };

      btnAction.addEventListener('touchstart', (e) => {
        e.preventDefault();
        actionHandler();
      });
      btnAction.addEventListener('click', actionHandler);
    }
  }

  setupGameButton(buttonId, pressMessage, releaseMessage) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;

    // Touch events
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sendMessage(pressMessage);
    });
    btn.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (releaseMessage) this.sendMessage(releaseMessage);
    });

    // Mouse events (for testing)
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.sendMessage(pressMessage);
    });
    btn.addEventListener('mouseup', (e) => {
      e.preventDefault();
      if (releaseMessage) this.sendMessage(releaseMessage);
    });
  }

  /**
   * Send Message to Screen
   */
  sendMessage(data) {
    this.log(`📤 Envoi: ${JSON.stringify(data)}`);
    this.socket.emit('controller:message', data);
  }

  /**
   * Vibrate (if supported)
   */
  vibrate(duration) {
    if ('vibrate' in navigator) {
      navigator.vibrate(duration);
    }
  }

  /**
   * UI: Show Join Section
   */
  showJoinSection() {
    document.getElementById('join-section').style.display = 'flex';
    document.getElementById('lobby').style.display = 'none';
    document.getElementById('game').style.display = 'none';
    document.getElementById('game-over').style.display = 'none';
  }

  /**
   * UI: Show Lobby
   */
  showLobbyUI() {
    this.log('Affichage du Lobby');
    document.getElementById('join-section').style.display = 'none';
    document.getElementById('lobby').style.display = 'flex';
    document.getElementById('game').style.display = 'none';
    document.getElementById('game-over').style.display = 'none';
    this.updateStatus('🎮 Lobby - En attente');
  }

  /**
   * UI: Show Game
   */
  showGameUI() {
    this.log('Affichage du Jeu');
    document.getElementById('join-section').style.display = 'none';
    document.getElementById('lobby').style.display = 'none';
    document.getElementById('game').style.display = 'flex';
    document.getElementById('game-over').style.display = 'none';
    this.updateStatus('🎮 En jeu');
  }

  /**
   * UI: Show Game Over
   */
  showGameOverUI() {
    this.log('Affichage Game Over');
    document.getElementById('join-section').style.display = 'none';
    document.getElementById('lobby').style.display = 'none';
    document.getElementById('game').style.display = 'none';
    document.getElementById('game-over').style.display = 'flex';
    this.updateStatus('🏁 Partie terminée');
  }

  /**
   * UI: Update player info
   */
  updatePlayerInfo() {
    if (!this.playerData) return;

    const playerInfoEl = document.getElementById('player-info');
    if (playerInfoEl) {
      playerInfoEl.innerHTML = `
        <div style="display: flex; align-items: center; gap: 1rem;">
          <div style="width: 30px; height: 30px; border-radius: 50%; background: ${this.playerData.color};"></div>
          <div>
            <strong>${this.playerData.nickname}</strong>
            <div style="font-size: 0.8rem; opacity: 0.8;">Room: ${this.roomCode}</div>
          </div>
        </div>
      `;
    }
  }

  /**
   * UI: Update player count
   */
  updatePlayerCount(count) {
    const playerCountEl = document.getElementById('player-count');
    if (playerCountEl) {
      playerCountEl.textContent = `${count} joueur(s) connecté(s)`;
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
   * UI: Add message
   */
  addMessage(message) {
    const messagesEl = document.getElementById('messages');
    if (!messagesEl) return;

    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    const time = new Date().toLocaleTimeString();
    messageEl.textContent = `[${time}] ${message}`;

    messagesEl.insertBefore(messageEl, messagesEl.firstChild);

    // Keep only last 20 messages
    while (messagesEl.children.length > 20) {
      messagesEl.removeChild(messagesEl.lastChild);
    }
  }

  /**
   * UI: Log message
   */
  log(message) {
    console.log(`[CONTROLLER] ${message}`);
  }

  /**
   * Setup Orientation Detection
   */
  setupOrientationDetection() {
    const checkOrientation = () => {
      const isLandscape = window.innerWidth > window.innerHeight;
      const isMobile = window.innerWidth < 926;

      if (this.isJoined && isLandscape && isMobile) {
        this.activateGamepad();
      } else if (this.isJoined && !isLandscape && isMobile) {
        this.deactivateGamepad();
        // Show rotate message if in game
        if (this.currentState === GameState.PLAYING) {
          document.getElementById('rotate-message').classList.add('show');
        }
      } else {
        document.getElementById('rotate-message').classList.remove('show');
      }
    };

    // Check on load and orientation change
    window.addEventListener('orientationchange', () => {
      setTimeout(checkOrientation, 100);
    });
    window.addEventListener('resize', checkOrientation);
    checkOrientation();
  }

  /**
   * Activate Gamepad Mode
   */
  activateGamepad() {
    if (this.gamepadActive) return;

    this.gamepadActive = true;
    const gamepadMode = document.getElementById('gamepad-mode');
    gamepadMode.classList.add('active');

    // Update gamepad header with player info
    if (this.playerData) {
      document.getElementById('gamepad-player-name').textContent = this.playerData.nickname;
      document.getElementById('gamepad-player-color').style.background = this.playerData.color;
    }

    this.log('🎮 Gamepad mode activé');
    document.getElementById('rotate-message').classList.remove('show');
  }

  /**
   * Deactivate Gamepad Mode
   */
  deactivateGamepad() {
    if (!this.gamepadActive) return;

    this.gamepadActive = false;
    const gamepadMode = document.getElementById('gamepad-mode');
    gamepadMode.classList.remove('active');

    // Release all pressed buttons
    this.pressedButtons.forEach(btn => {
      this.handleButtonRelease(btn);
    });
    this.pressedButtons.clear();

    this.log('🎮 Gamepad mode désactivé');
  }

  /**
   * Setup Gamepad Controls
   */
  setupGamepad() {
    // D-Pad buttons
    document.querySelectorAll('.dpad-btn').forEach(btn => {
      const dir = btn.dataset.dir;
      if (!dir) return;

      // Touch events
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.handleDPadPress(dir, btn);
      });
      btn.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.handleDPadRelease(dir, btn);
      });

      // Mouse events (for testing)
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.handleDPadPress(dir, btn);
      });
      btn.addEventListener('mouseup', (e) => {
        e.preventDefault();
        this.handleDPadRelease(dir, btn);
      });
    });

    // Action buttons (A/B/X/Y)
    document.querySelectorAll('.action-btn').forEach(btn => {
      const button = btn.dataset.btn;
      if (!button) return;

      // Touch events
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.handleActionPress(button, btn);
      });
      btn.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.handleActionRelease(button, btn);
      });

      // Mouse events (for testing)
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.handleActionPress(button, btn);
      });
      btn.addEventListener('mouseup', (e) => {
        e.preventDefault();
        this.handleActionRelease(button, btn);
      });
    });

    // Shoulder buttons (L/R)
    document.querySelectorAll('.shoulder-btn').forEach(btn => {
      const button = btn.dataset.btn;
      if (!button) return;

      // Touch events
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.handleShoulderPress(button, btn);
      });
      btn.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.handleShoulderRelease(button, btn);
      });

      // Mouse events (for testing)
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.handleShoulderPress(button, btn);
      });
      btn.addEventListener('mouseup', (e) => {
        e.preventDefault();
        this.handleShoulderRelease(button, btn);
      });
    });
  }

  /**
   * D-Pad Handlers
   */
  handleDPadPress(direction, element) {
    const key = `dpad-${direction}`;
    if (this.pressedButtons.has(key)) return;

    this.pressedButtons.add(key);
    element.classList.add('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'dpad',
      direction,
      pressed: true
    });

    this.vibrate(20);
    this.log(`D-Pad: ${direction} pressed`);
  }

  handleDPadRelease(direction, element) {
    const key = `dpad-${direction}`;
    this.pressedButtons.delete(key);
    element.classList.remove('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'dpad',
      direction,
      pressed: false
    });
  }

  /**
   * Action Button Handlers (A/B/X/Y)
   */
  handleActionPress(button, element) {
    const key = `action-${button}`;
    if (this.pressedButtons.has(key)) return;

    this.pressedButtons.add(key);
    element.classList.add('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'action',
      button,
      pressed: true
    });

    this.vibrate(30);
    this.log(`Action: ${button} pressed`);
  }

  handleActionRelease(button, element) {
    const key = `action-${button}`;
    this.pressedButtons.delete(key);
    element.classList.remove('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'action',
      button,
      pressed: false
    });
  }

  /**
   * Shoulder Button Handlers (L/R)
   */
  handleShoulderPress(button, element) {
    const key = `shoulder-${button}`;
    if (this.pressedButtons.has(key)) return;

    this.pressedButtons.add(key);
    element.classList.add('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'shoulder',
      button,
      pressed: true
    });

    this.vibrate(40);
    this.log(`Shoulder: ${button} pressed`);
  }

  handleShoulderRelease(button, element) {
    const key = `shoulder-${button}`;
    this.pressedButtons.delete(key);
    element.classList.remove('pressed');

    this.sendMessage({
      type: 'gamepad',
      input: 'shoulder',
      button,
      pressed: false
    });
  }

  /**
   * Handle button release (cleanup)
   */
  handleButtonRelease(key) {
    const element = document.querySelector(`[data-dir="${key.split('-')[1]}"], [data-btn="${key.split('-')[1]}"]`);
    if (element) {
      element.classList.remove('pressed');
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ControllerApp());
} else {
  new ControllerApp();
}
