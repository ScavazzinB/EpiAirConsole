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
    this.sessionToken = null;
    this.currentState = null;
    this.isReady = false;
    this.isJoined = false;
    this.gamepadActive = false;
    this.pressedButtons = new Set();

    // Reconnection state
    this.reconnecting = false;
    this.connectionStatus = 'disconnected'; // 'connected', 'disconnected', 'reconnecting'
    this.lastPingTime = 0;
    this.pingInterval = null;

    // Gyroscope state
    this.gyroEnabled = false;
    this.gyroPermissionGranted = false;
    this.gyroReceivingData = false;
    this.gyroTestTimeout = null;
    this.gyroData = { alpha: 0, beta: 0, gamma: 0 };
    this.gyroSendInterval = null;
    this.lastGyroSend = 0;
    this.gyroThrottleMs = 33; // Send gyro data every 33ms (30 Hz)
    this.gyroCalibration = { gamma: 0, beta: 0 }; // For zero-point calibration
    this.orientationHandler = null;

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
    this.socket = io({
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000
    });

    this.setupSocketHandlers();
    this.setupJoinForm();
    this.setupOrientationDetection();
    this.setupGamepad();
    this.loadStoredSession();
  }

  // Load stored session from localStorage
  loadStoredSession() {
    try {
      const stored = localStorage.getItem('airconsole_session');
      if (stored) {
        const session = JSON.parse(stored);
        // Check if session is not too old (max 30 minutes)
        if (Date.now() - session.timestamp < 30 * 60 * 1000) {
          this.sessionToken = session.token;
          this.roomCode = session.roomCode;
          this.log(`Session trouvée: ${session.roomCode}`);
        } else {
          this.clearStoredSession();
        }
      }
    } catch (e) {
      this.clearStoredSession();
    }
  }

  // Save session to localStorage
  saveSession() {
    if (this.sessionToken && this.roomCode) {
      localStorage.setItem('airconsole_session', JSON.stringify({
        token: this.sessionToken,
        roomCode: this.roomCode,
        timestamp: Date.now()
      }));
    }
  }

  // Clear stored session
  clearStoredSession() {
    localStorage.removeItem('airconsole_session');
    this.sessionToken = null;
  }

  // Start ping/keep-alive
  startPing() {
    if (this.pingInterval) return;
    this.pingInterval = setInterval(() => {
      if (this.socket.connected && this.isJoined) {
        this.socket.emit('ping', (response) => {
          this.lastPingTime = Date.now();
        });
      }
    }, 10000); // Ping every 10 seconds
  }

  // Stop ping
  stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  setupSocketHandlers() {
    this.socket.on('connect', () => {
      this.log('✅ Connecté au serveur');
      this.connectionStatus = 'connected';
      this.updateConnectionIndicator();

      // Try to reconnect with stored session
      if (this.sessionToken && !this.isJoined) {
        this.tryReconnect();
      } else if (!this.isJoined) {
        this.updateStatus('✅ Connecté - Entrez le code');
      }
    });

    this.socket.on('disconnect', (reason) => {
      this.log(`❌ Déconnecté du serveur: ${reason}`);
      this.connectionStatus = 'disconnected';
      this.updateConnectionIndicator();
      this.updateStatus('❌ Déconnecté - Reconnexion...');
      this.stopPing();
    });

    this.socket.on('reconnect_attempt', (attemptNumber) => {
      this.log(`🔄 Tentative de reconnexion ${attemptNumber}...`);
      this.connectionStatus = 'reconnecting';
      this.updateConnectionIndicator();
    });

    this.socket.on('reconnect', () => {
      this.log('✅ Reconnecté!');
      this.connectionStatus = 'connected';
      this.updateConnectionIndicator();
      if (this.sessionToken) {
        this.tryReconnect();
      }
    });

    // Screen events
    this.socket.on('screen:disconnected', (data) => {
      this.log('⚠️ Screen déconnecté');
      if (data?.temporary) {
        this.updateStatus(`⚠️ Screen déconnecté (${data.reconnectWindow}s pour reconnecter)`);
        this.addMessage(`⚠️ L'écran s'est déconnecté. Reconnexion possible pendant ${data.reconnectWindow}s...`);
      } else {
        this.updateStatus('⚠️ Screen déconnecté');
        this.isJoined = false;
        this.clearStoredSession();
        this.showJoinSection();
      }
    });

    // Screen reconnected
    this.socket.on('screen:reconnected', () => {
      this.log('✅ Screen reconnecté!');
      this.updateStatus('✅ Screen reconnecté!');
      this.addMessage('✅ L\'écran s\'est reconnecté!');
      this.vibrate(100);
    });

    // Room closed
    this.socket.on('room:closed', (data) => {
      this.log(`🚫 Room fermée: ${data?.reason}`);
      this.updateStatus('🚫 Salle fermée');
      this.addMessage(`🚫 La salle a été fermée: ${data?.reason || 'Raison inconnue'}`);
      this.isJoined = false;
      this.clearStoredSession();
      this.stopPing();
      this.showJoinSection();
    });

    // Kicked from room
    this.socket.on('kicked', (data) => {
      this.log(`👢 Expulsé: ${data?.reason}`);
      this.updateStatus('👢 Expulsé de la salle');
      this.addMessage(`👢 Vous avez été expulsé: ${data?.reason || 'Par l\'hôte'}`);
      this.isJoined = false;
      this.clearStoredSession();
      this.stopPing();
      this.vibrate(500);
      this.showJoinSection();
    });

    // Game paused
    this.socket.on('game:paused', (data) => {
      this.log(`⏸️ Jeu en pause: ${data?.reason}`);
      this.updateStatus(`⏸️ Jeu en pause`);
      this.addMessage(`⏸️ Jeu en pause: ${data?.reason || 'Déconnexion temporaire'}`);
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

  // Try to reconnect with stored session token
  tryReconnect() {
    if (!this.sessionToken || this.reconnecting) return;

    this.reconnecting = true;
    this.log(`🔄 Tentative de reconnexion avec session...`);
    this.updateStatus('🔄 Reconnexion en cours...');

    // Pre-fill the room code if we have it
    const roomCodeInput = document.getElementById('room-code-input');
    if (roomCodeInput && this.roomCode) {
      roomCodeInput.value = this.roomCode;
    }

    // Try to reconnect with stored session
    this.socket.emit('controller:join', {
      roomCode: this.roomCode,
      sessionToken: this.sessionToken
    }, (response) => {
      this.reconnecting = false;

      if (response.error) {
        this.log(`❌ Reconnexion échouée: ${response.error}`);
        this.clearStoredSession();
        this.updateStatus('✅ Connecté - Entrez le code');
        return;
      }

      this.isJoined = true;
      this.playerData = response.playerData;
      this.sessionToken = response.sessionToken;
      this.saveSession();
      this.startPing();

      this.log(`✅ Reconnecté à ${this.roomCode} en tant que ${response.playerData.nickname}`);
      this.addMessage(`✅ Reconnecté! Bienvenue ${response.playerData.nickname}`);
      this.vibrate(100);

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

  // Update connection status indicator
  updateConnectionIndicator() {
    let indicator = document.getElementById('connection-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'connection-indicator';
      indicator.style.cssText = `
        position: fixed;
        top: 10px;
        right: 10px;
        padding: 8px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: bold;
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 6px;
        font-family: system-ui, sans-serif;
      `;
      document.body.appendChild(indicator);
    }

    const statusConfig = {
      connected: { color: '#10b981', bg: 'rgba(16, 185, 129, 0.2)', text: '●', label: 'Connecté' },
      disconnected: { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.2)', text: '●', label: 'Déconnecté' },
      reconnecting: { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.2)', text: '◌', label: 'Reconnexion...' }
    };

    const status = statusConfig[this.connectionStatus] || statusConfig.disconnected;
    indicator.style.background = status.bg;
    indicator.style.color = status.color;
    indicator.style.border = `1px solid ${status.color}`;
    indicator.innerHTML = `<span style="font-size: 16px;">${status.text}</span> ${status.label}`;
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
      this.sessionToken = response.sessionToken;
      this.saveSession();
      this.startPing();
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

      case 'enable_gyro':
        this.log('🎮 Activation du gyroscope demandée');
        // Show activation button (required for iOS - needs user gesture)
        this.showGyroActivationButton();
        break;

      case 'disable_gyro':
        this.log('🎮 Désactivation du gyroscope');
        this.disableGyroscope();
        break;

      case 'state_update':
        // If returning to lobby, disable gyro
        if (data.gameState === GameState.LOBBY) {
          this.disableGyroscope();
        }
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
   * Gyroscope: Show activation button (required for iOS user gesture)
   */
  showGyroActivationButton() {
    // Remove existing button if any
    this.hideGyroActivationButton();

    // Check if HTTPS
    const isSecure = window.isSecureContext;
    const httpsWarning = !isSecure ? `
      <div class="gyro-warning">
        ⚠️ <b>HTTPS requis</b> pour le gyroscope sur la plupart des navigateurs.
        <br>Utilisez <code>ngrok</code> ou un tunnel HTTPS.
      </div>
    ` : '';

    const overlay = document.createElement('div');
    overlay.id = 'gyro-activation-overlay';
    overlay.innerHTML = `
      <div class="gyro-activation-content">
        <h2>🏎️ Gyro Racing</h2>
        <p>Tenez votre téléphone en mode paysage comme un volant!</p>
        ${httpsWarning}
        <div class="gyro-activation-buttons">
          <button id="btn-activate-gyro" class="gyro-btn primary">
            🎮 Activer Gyroscope
          </button>
          <button id="btn-skip-gyro" class="gyro-btn secondary">
            ⌨️ Utiliser D-Pad
          </button>
        </div>
        <div class="gyro-controls-info">
          <h3>Contrôles :</h3>
          <ul>
            <li><b>Gyro / D-Pad ←→</b> : Direction</li>
            <li><b>A / D-Pad ↑</b> : Accélérer</li>
            <li><b>B</b> : Freiner</li>
            <li><b>Y / D-Pad ↓</b> : Marche arrière</li>
          </ul>
        </div>
      </div>
    `;
    overlay.style.cssText = `
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.95);
      z-index: 20000;
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-family: system-ui, sans-serif;
    `;

    const style = document.createElement('style');
    style.id = 'gyro-activation-style';
    style.textContent = `
      .gyro-activation-content {
        text-align: center;
        padding: 30px;
        max-width: 400px;
      }
      .gyro-activation-content h2 {
        font-size: 28px;
        margin-bottom: 15px;
        color: #fbbf24;
      }
      .gyro-activation-content p {
        font-size: 16px;
        margin-bottom: 25px;
        opacity: 0.9;
      }
      .gyro-activation-buttons {
        display: flex;
        flex-direction: column;
        gap: 15px;
        margin-bottom: 25px;
      }
      .gyro-btn {
        padding: 18px 30px;
        font-size: 20px;
        font-weight: bold;
        border: none;
        border-radius: 12px;
        cursor: pointer;
        transition: transform 0.1s, box-shadow 0.1s;
      }
      .gyro-btn:active {
        transform: scale(0.95);
      }
      .gyro-btn.primary {
        background: linear-gradient(135deg, #10b981, #059669);
        color: white;
        box-shadow: 0 4px 15px rgba(16, 185, 129, 0.4);
      }
      .gyro-btn.secondary {
        background: linear-gradient(135deg, #6366f1, #4f46e5);
        color: white;
        box-shadow: 0 4px 15px rgba(99, 102, 241, 0.4);
      }
      .gyro-controls-info {
        background: rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 15px;
        text-align: left;
      }
      .gyro-controls-info h3 {
        margin: 0 0 10px 0;
        font-size: 16px;
        color: #fbbf24;
      }
      .gyro-controls-info ul {
        margin: 0;
        padding-left: 20px;
        font-size: 14px;
        line-height: 1.8;
      }
      .gyro-controls-info li b {
        color: #10b981;
      }
      .gyro-warning {
        background: rgba(239, 68, 68, 0.2);
        border: 1px solid #ef4444;
        border-radius: 8px;
        padding: 12px;
        margin-bottom: 20px;
        font-size: 14px;
        color: #fca5a5;
      }
      .gyro-warning code {
        background: rgba(255,255,255,0.1);
        padding: 2px 6px;
        border-radius: 4px;
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(overlay);

    // Activate gyroscope button
    document.getElementById('btn-activate-gyro').addEventListener('click', async () => {
      await this.enableGyroscope();
      this.hideGyroActivationButton();
    });

    // Skip gyroscope button (use D-Pad only)
    document.getElementById('btn-skip-gyro').addEventListener('click', () => {
      this.hideGyroActivationButton();
      this.addMessage('⌨️ Mode D-Pad activé');
    });
  }

  /**
   * Gyroscope: Hide activation button
   */
  hideGyroActivationButton() {
    const overlay = document.getElementById('gyro-activation-overlay');
    const style = document.getElementById('gyro-activation-style');
    if (overlay) overlay.remove();
    if (style) style.remove();
  }

  /**
   * Gyroscope: Enable gyroscope controls
   */
  async enableGyroscope() {
    if (this.gyroEnabled) return;

    this.log('🔄 Tentative activation gyroscope...');
    this.addMessage('🔄 Activation gyroscope...');

    // Check secure context (HTTPS required for gyroscope)
    if (!window.isSecureContext) {
      this.log('⚠️ Contexte non sécurisé (HTTP) - Gyroscope peut ne pas fonctionner');
      this.addMessage('⚠️ HTTPS requis pour le gyroscope - Test en cours...');
    }

    // Check if DeviceOrientationEvent is available
    if (!window.DeviceOrientationEvent) {
      this.log('❌ DeviceOrientationEvent non supporté');
      this.addMessage('❌ Gyroscope non supporté sur ce navigateur');
      return;
    }

    // Try iOS permission first (DeviceOrientationEvent.requestPermission)
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      this.log('📱 iOS détecté - Demande de permission...');
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        this.log(`📱 Permission: ${permission}`);
        if (permission !== 'granted') {
          this.addMessage('❌ Permission gyroscope refusée');
          return;
        }
        this.gyroPermissionGranted = true;
      } catch (error) {
        this.log(`❌ Erreur permission iOS: ${error.message}`);
        this.addMessage(`❌ Erreur: ${error.message}`);
        return;
      }
    }
    // Try DeviceMotionEvent permission (some browsers)
    else if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      this.log('📱 DeviceMotionEvent permission requise...');
      try {
        const permission = await DeviceMotionEvent.requestPermission();
        this.log(`📱 Permission: ${permission}`);
        if (permission !== 'granted') {
          this.addMessage('❌ Permission mouvement refusée');
          return;
        }
        this.gyroPermissionGranted = true;
      } catch (error) {
        this.log(`❌ Erreur permission: ${error.message}`);
        this.addMessage(`❌ Erreur: ${error.message}`);
        return;
      }
    } else {
      // Android and older browsers don't need permission
      this.log('📱 Pas de permission requise (Android/Desktop)');
      this.gyroPermissionGranted = true;
    }

    // Bind the orientation handler
    this.orientationHandler = (event) => this.handleDeviceOrientation(event);
    window.addEventListener('deviceorientation', this.orientationHandler, true);

    // Also try 'deviceorientationabsolute' for some Android devices
    window.addEventListener('deviceorientationabsolute', this.orientationHandler, true);

    // Test if we receive events
    this.gyroTestTimeout = setTimeout(() => {
      if (!this.gyroReceivingData) {
        this.log('⚠️ Aucune donnée gyroscope reçue après 2s');
        this.addMessage('⚠️ Gyroscope ne répond pas - Utilisez D-Pad');
      }
    }, 2000);

    this.gyroReceivingData = false;
    this.gyroEnabled = true;
    this.log('✅ Listeners gyroscope ajoutés');
    this.addMessage('🎮 Gyroscope activé - Inclinez le téléphone!');
    this.vibrate(100);

    // Show gyro indicator
    this.showGyroIndicator();

    // Calibrate after a short delay
    setTimeout(() => {
      if (this.gyroReceivingData) {
        this.calibrateGyroscope();
      }
    }, 1000);
  }

  /**
   * Gyroscope: Disable gyroscope controls
   */
  disableGyroscope() {
    // Hide activation overlay if visible
    this.hideGyroActivationButton();

    // Clear test timeout
    if (this.gyroTestTimeout) {
      clearTimeout(this.gyroTestTimeout);
      this.gyroTestTimeout = null;
    }

    if (!this.gyroEnabled) return;

    if (this.orientationHandler) {
      window.removeEventListener('deviceorientation', this.orientationHandler, true);
      window.removeEventListener('deviceorientationabsolute', this.orientationHandler, true);
      this.orientationHandler = null;
    }

    this.gyroEnabled = false;
    this.gyroReceivingData = false;
    this.gyroData = { alpha: 0, beta: 0, gamma: 0 };
    this.log('🎮 Gyroscope désactivé');

    // Hide gyro indicator
    this.hideGyroIndicator();
  }

  /**
   * Gyroscope: Handle device orientation event
   */
  handleDeviceOrientation(event) {
    if (!this.gyroEnabled) return;

    // Check if we have valid data
    if (event.gamma === null && event.beta === null && event.alpha === null) {
      return; // No data available
    }

    // Mark that we're receiving data
    if (!this.gyroReceivingData) {
      this.gyroReceivingData = true;
      this.log(`✅ Données gyroscope reçues! (beta: ${event.beta?.toFixed(1)}, gamma: ${event.gamma?.toFixed(1)})`);
      this.addMessage('✅ Gyroscope fonctionne!');
      this.vibrate(50);

      // Clear the timeout
      if (this.gyroTestTimeout) {
        clearTimeout(this.gyroTestTimeout);
        this.gyroTestTimeout = null;
      }
    }

    // Update gyro data
    this.gyroData.alpha = event.alpha || 0;
    this.gyroData.beta = event.beta || 0;
    this.gyroData.gamma = event.gamma || 0;

    // En mode PAYSAGE (téléphone horizontal comme un volant):
    // - beta contrôle l'inclinaison gauche/droite (rotation du volant)
    // - gamma contrôle l'inclinaison avant/arrière
    //
    // On utilise BETA pour la direction car le téléphone est tenu horizontalement
    let steerValue = this.gyroData.beta;

    // Apply calibration offset
    steerValue = steerValue - this.gyroCalibration.beta;

    // Clamp to -45 to 45 degrees for comfortable steering range
    steerValue = Math.max(-45, Math.min(45, steerValue));

    // Throttle sending to server
    const now = Date.now();
    if (now - this.lastGyroSend >= this.gyroThrottleMs) {
      this.lastGyroSend = now;

      // Send gyro data to screen (use steerValue as "gamma" for compatibility)
      this.sendMessage({
        type: 'gamepad',
        input: 'gyro',
        gamma: steerValue,  // La valeur de direction (maintenant basée sur beta)
        beta: this.gyroData.beta,
        alpha: this.gyroData.alpha
      });

      // Update visual indicator
      this.updateGyroIndicator(steerValue);
    }
  }

  /**
   * Gyroscope: Calibrate zero point
   */
  calibrateGyroscope() {
    // Set current position as center/neutral
    // En mode paysage, on calibre BETA (inclinaison gauche/droite du volant)
    this.gyroCalibration.beta = this.gyroData.beta;
    this.gyroCalibration.gamma = this.gyroData.gamma;
    this.log(`🎯 Gyroscope calibré (beta: ${this.gyroCalibration.beta.toFixed(1)}°)`);
    this.addMessage('🎯 Calibré! Tenez le téléphone droit.');
    this.vibrate(50);
  }

  /**
   * Gyroscope: Show visual indicator
   */
  showGyroIndicator() {
    // Create gyro indicator overlay if it doesn't exist
    let indicator = document.getElementById('gyro-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'gyro-indicator';
      indicator.innerHTML = `
        <div class="gyro-container">
          <div class="gyro-title">🎮 GYROSCOPE</div>
          <div class="gyro-bar">
            <div class="gyro-center"></div>
            <div class="gyro-cursor"></div>
          </div>
          <div class="gyro-value">0°</div>
          <button class="gyro-calibrate-btn" id="gyro-calibrate">🎯 Recalibrer</button>
        </div>
      `;
      indicator.style.cssText = `
        position: fixed;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.8);
        padding: 15px 20px;
        border-radius: 12px;
        z-index: 10000;
        text-align: center;
        color: white;
        font-family: monospace;
      `;

      const style = document.createElement('style');
      style.textContent = `
        .gyro-container { display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .gyro-title { font-size: 14px; font-weight: bold; color: #fbbf24; }
        .gyro-bar {
          width: 200px; height: 20px;
          background: rgba(255,255,255,0.2);
          border-radius: 10px;
          position: relative;
          overflow: hidden;
        }
        .gyro-center {
          position: absolute;
          left: 50%; top: 0;
          width: 2px; height: 100%;
          background: rgba(255,255,255,0.5);
          transform: translateX(-50%);
        }
        .gyro-cursor {
          position: absolute;
          left: 50%; top: 50%;
          width: 16px; height: 16px;
          background: #10b981;
          border-radius: 50%;
          transform: translate(-50%, -50%);
          transition: left 0.05s ease-out;
          box-shadow: 0 0 10px #10b981;
        }
        .gyro-value { font-size: 18px; font-weight: bold; }
        .gyro-calibrate-btn {
          background: #6366f1;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 8px;
          font-size: 14px;
          cursor: pointer;
          margin-top: 5px;
        }
        .gyro-calibrate-btn:active { background: #4f46e5; }
      `;
      document.head.appendChild(style);
      document.body.appendChild(indicator);

      // Add calibrate button handler
      document.getElementById('gyro-calibrate').addEventListener('click', () => {
        this.calibrateGyroscope();
      });
    }
    indicator.style.display = 'block';
  }

  /**
   * Gyroscope: Hide visual indicator
   */
  hideGyroIndicator() {
    const indicator = document.getElementById('gyro-indicator');
    if (indicator) {
      indicator.style.display = 'none';
    }
  }

  /**
   * Gyroscope: Update visual indicator
   */
  updateGyroIndicator(gamma) {
    const cursor = document.querySelector('.gyro-cursor');
    const value = document.querySelector('.gyro-value');
    if (cursor && value) {
      // Map gamma (-45 to 45) to position (0% to 100%)
      const clampedGamma = Math.max(-45, Math.min(45, gamma));
      const percent = ((clampedGamma + 45) / 90) * 100;
      cursor.style.left = `${percent}%`;

      // Update color based on position
      if (Math.abs(clampedGamma) < 5) {
        cursor.style.background = '#10b981'; // Green - centered
      } else if (Math.abs(clampedGamma) < 25) {
        cursor.style.background = '#fbbf24'; // Yellow - turning
      } else {
        cursor.style.background = '#ef4444'; // Red - hard turn
      }
      cursor.style.boxShadow = `0 0 10px ${cursor.style.background}`;

      value.textContent = `${gamma.toFixed(1)}°`;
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

    // Disable gyroscope when returning to lobby
    this.disableGyroscope();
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

    // Disable gyroscope on game over
    this.disableGyroscope();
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
