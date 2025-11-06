/**
 * Screen Logic with State Machine Pattern
 * Based on AirConsole best practices from research
 */

declare const AirConsole: any;

import {
  GameState,
  PlayerData,
  ControllerMessage,
  ScreenMessage,
  ScreenDeviceState,
} from './shared/types';
import { PLAYER_COLORS, GAME_CONFIG, STATE_NAMES } from './shared/constants';

// State transition actions
interface StateTransition {
  entryAction: () => void;
  exitAction?: () => void;
}

class ScreenApp {
  private airconsole: any = null;
  private players: Map<number, PlayerData> = new Map();
  private currentState: GameState = GameState.LOBBY;
  private transitions: Record<GameState, StateTransition>;

  constructor() {
    // Initialize state machine transitions
    this.transitions = {
      [GameState.LOBBY]: {
        entryAction: () => this.enterLobby(),
        exitAction: () => this.exitLobby(),
      },
      [GameState.PLAYING]: {
        entryAction: () => this.enterGame(),
        exitAction: () => this.exitGame(),
      },
      [GameState.GAME_OVER]: {
        entryAction: () => this.enterGameOver(),
      },
    };

    this.init();
  }

  private init(): void {
    this.log('Initialisation du Screen...');

    if (typeof AirConsole === 'undefined') {
      this.log('❌ SDK AirConsole non trouvé');
      this.updateStatus('❌ Erreur: SDK AirConsole non chargé');
      return;
    }

    this.airconsole = new AirConsole({
      synchronize_time: true,
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    // Entry point - AirConsole is ready
    this.airconsole.onReady = (code: string) => {
      this.log(`✅ AirConsole prêt! Code de salle: ${code}`);

      // Start in LOBBY state
      this.transitionToState(GameState.LOBBY);

      // Check for already connected controllers
      const connected = this.airconsole.getControllerDeviceIds();
      this.log(`Contrôleurs déjà connectés: ${connected.length}`);
      connected.forEach((deviceId: number) => this.onPlayerConnect(deviceId));
    };

    // Player connects
    this.airconsole.onConnect = (deviceId: number) => {
      if (deviceId !== AirConsole.SCREEN) {
        this.onPlayerConnect(deviceId);
      }
    };

    // Player disconnects
    this.airconsole.onDisconnect = (deviceId: number) => {
      if (deviceId !== AirConsole.SCREEN) {
        this.onPlayerDisconnect(deviceId);
      }
    };

    // Message from controller
    this.airconsole.onMessage = (from: number, data: ControllerMessage) => {
      this.handleMessage(from, data);
    };
  }

  /**
   * State Machine: Transition to new state
   */
  private transitionToState(newState: GameState): void {
    if (this.currentState === newState) return;

    this.log(`État: ${STATE_NAMES[this.currentState]} → ${STATE_NAMES[newState]}`);

    // Exit current state
    if (this.transitions[this.currentState].exitAction) {
      this.transitions[this.currentState].exitAction!();
    }

    // Update state
    this.currentState = newState;

    // Enter new state
    this.transitions[newState].entryAction();

    // Sync state to controllers
    this.syncDeviceState();
  }

  /**
   * Sync state to all controllers via Custom Device State
   */
  private syncDeviceState(): void {
    if (!this.airconsole) return;

    const state: ScreenDeviceState = {
      view: this.currentState,
      playerCount: this.players.size,
      gameStarted: this.currentState === GameState.PLAYING,
      minPlayers: GAME_CONFIG.MIN_PLAYERS,
      maxPlayers: GAME_CONFIG.MAX_PLAYERS,
    };

    this.airconsole.setCustomDeviceState(state);
    this.log(`Sync state: ${STATE_NAMES[this.currentState]}`);
  }

  /**
   * LOBBY State: Entry
   */
  private enterLobby(): void {
    this.log('Entrée dans le LOBBY');
    this.updateStatus('🎮 En attente de joueurs');

    // Reset active players
    if (this.airconsole) {
      this.airconsole.setActivePlayers(0);
    }

    // Show lobby UI
    this.showLobbyUI();
    this.updatePlayersList();

    // Setup start button handler
    this.setupStartButton();

    // Send state update to all controllers
    this.broadcastMessage({
      type: 'state_update',
      gameState: GameState.LOBBY,
    });
  }

  /**
   * Setup Start Button Handler
   */
  private setupStartButton(): void {
    const startBtn = document.getElementById('start-btn');
    if (startBtn) {
      // Remove any existing listeners
      const newBtn = startBtn.cloneNode(true) as HTMLElement;
      startBtn.parentNode?.replaceChild(newBtn, startBtn);

      // Add new listener
      newBtn.addEventListener('click', () => {
        this.handleStartGame();
      });
    }
  }

  /**
   * LOBBY State: Exit
   */
  private exitLobby(): void {
    this.log('Sortie du LOBBY');
  }

  /**
   * PLAYING State: Entry
   */
  private enterGame(): void {
    this.log('Démarrage du jeu');
    this.updateStatus(`🎮 Jeu en cours (${this.players.size} joueurs)`);

    // Set active players
    if (this.airconsole) {
      this.airconsole.setActivePlayers(this.players.size);
    }

    // Show game UI
    this.showGameUI();

    // Notify all controllers
    this.broadcastMessage({
      type: 'game_started',
    });
  }

  /**
   * PLAYING State: Exit
   */
  private exitGame(): void {
    this.log('Fin du jeu');
  }

  /**
   * GAME_OVER State: Entry
   */
  private enterGameOver(): void {
    this.log('Game Over');
    this.updateStatus('🏁 Partie terminée');

    // Show game over UI
    this.showGameOverUI();
  }

  /**
   * Player Management: Connect
   */
  private onPlayerConnect(deviceId: number): void {
    const nickname = this.airconsole.getNickname(deviceId) || `Joueur ${deviceId}`;
    const color = PLAYER_COLORS[this.players.size % PLAYER_COLORS.length];

    const player: PlayerData = {
      deviceId,
      nickname,
      color,
      ready: false,
    };

    this.players.set(deviceId, player);
    this.log(`✅ ${nickname} connecté (Device ${deviceId})`);

    // Update UI
    this.updatePlayersList();
    this.checkStartGame();

    // Sync state
    this.syncDeviceState();

    // Send player list to all controllers
    this.sendPlayerListToAll();
  }

  /**
   * Player Management: Disconnect
   */
  private onPlayerDisconnect(deviceId: number): void {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`❌ ${player.nickname} déconnecté`);
    this.players.delete(deviceId);

    // If in game and someone leaves, return to lobby
    if (this.currentState === GameState.PLAYING) {
      this.log('Joueur parti pendant le jeu - retour au lobby');
      this.transitionToState(GameState.LOBBY);
    }

    // Update UI
    this.updatePlayersList();
    this.checkStartGame();

    // Sync state
    this.syncDeviceState();

    // Send player list to all controllers
    this.sendPlayerListToAll();
  }

  /**
   * Message Handler
   */
  private handleMessage(from: number, data: ControllerMessage): void {
    this.log(`📥 Message de Device ${from}: ${JSON.stringify(data)}`);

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
          this.handlePlayerMove(from, data.direction);
        }
        break;

      case 'action':
        if (this.currentState === GameState.PLAYING) {
          this.handlePlayerAction(from, data.action);
        }
        break;

      case 'select_column':
        if (this.currentState === GameState.PLAYING) {
          this.handleSelectColumn(from, data.column);
        }
        break;

      default:
        this.log(`⚠️ Type de message inconnu: ${(data as any).type}`);
    }
  }

  /**
   * Game Logic: Player Ready
   */
  private handlePlayerReady(deviceId: number, ready: boolean): void {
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
  private handleStartGame(): void {
    if (this.players.size < GAME_CONFIG.MIN_PLAYERS) {
      this.log(`⚠️ Pas assez de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`);
      return;
    }

    this.log(`🎮 Démarrage du jeu avec ${this.players.size} joueurs`);
    this.transitionToState(GameState.PLAYING);
  }

  /**
   * Game Logic: Player Move (example)
   */
  private handlePlayerMove(deviceId: number, direction: string): void {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`🎮 ${player.nickname} bouge: ${direction}`);
    // TODO: Implement game-specific logic here
  }

  /**
   * Game Logic: Player Action (example)
   */
  private handlePlayerAction(deviceId: number, action: string): void {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`🎯 ${player.nickname} action: ${action}`);
    // TODO: Implement game-specific logic here
  }

  /**
   * Game Logic: Select Column (example for Puissance 4)
   */
  private handleSelectColumn(deviceId: number, column: number): void {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`🎮 ${player.nickname} sélectionne colonne ${column}`);
    // TODO: Implement Puissance 4 logic here
  }

  /**
   * Broadcast message to all controllers
   */
  private broadcastMessage(message: ScreenMessage): void {
    if (!this.airconsole) return;
    this.airconsole.broadcast(message);
  }

  /**
   * Send player list to all controllers
   */
  private sendPlayerListToAll(): void {
    const playerList = Array.from(this.players.values());
    this.broadcastMessage({
      type: 'player_list',
      players: playerList,
    });
  }

  /**
   * Check if game can start and update UI
   */
  private checkStartGame(): void {
    const canStart = this.players.size >= GAME_CONFIG.MIN_PLAYERS;
    const startBtn = document.getElementById('start-btn');

    if (startBtn) {
      startBtn.style.display = canStart ? 'block' : 'none';
    }
  }

  /**
   * UI: Show Lobby
   */
  private showLobbyUI(): void {
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'block';
    if (gameEl) gameEl.style.display = 'none';
    if (gameOverEl) gameOverEl.style.display = 'none';
  }

  /**
   * UI: Show Game
   */
  private showGameUI(): void {
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'none';
    if (gameEl) gameEl.style.display = 'block';
    if (gameOverEl) gameOverEl.style.display = 'none';
  }

  /**
   * UI: Show Game Over
   */
  private showGameOverUI(): void {
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'none';
    if (gameEl) gameEl.style.display = 'none';
    if (gameOverEl) gameOverEl.style.display = 'block';
  }

  /**
   * UI: Update players list
   */
  private updatePlayersList(): void {
    const countEl = document.getElementById('player-count');
    const listEl = document.getElementById('players-list');

    if (countEl) {
      countEl.textContent = `${this.players.size}/${GAME_CONFIG.MAX_PLAYERS}`;
    }

    if (!listEl) return;

    if (this.players.size === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; opacity: 0.7;">
          En attente de joueurs...<br>
          <small>Connectez-vous avec l'app AirConsole</small>
        </div>
      `;
    } else {
      listEl.innerHTML = Array.from(this.players.values())
        .map(
          (player) => `
          <div class="player">
            <div class="player-color" style="background: ${player.color}"></div>
            <div style="flex: 1;">
              <strong>${player.nickname}</strong>
              <div style="font-size: 0.9rem; opacity: 0.8;">Device ${player.deviceId}</div>
            </div>
            ${player.ready ? '<span style="color: #10b981;">✓ Prêt</span>' : '<span style="opacity: 0.5;">En attente</span>'}
          </div>
        `
        )
        .join('');
    }
  }

  /**
   * UI: Update status
   */
  private updateStatus(message: string): void {
    const statusEl = document.getElementById('status');
    if (statusEl) {
      statusEl.textContent = message;
    }
  }

  /**
   * UI: Log message
   */
  private log(message: string): void {
    console.log(`[SCREEN] ${message}`);

    const messagesEl = document.getElementById('messages');
    if (!messagesEl) return;

    const time = new Date().toLocaleTimeString();
    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    messageEl.innerHTML = `<span class="message-time">[${time}]</span> ${message}`;

    messagesEl.insertBefore(messageEl, messagesEl.firstChild);

    // Keep only last 50 messages
    while (messagesEl.children.length > 50) {
      messagesEl.removeChild(messagesEl.lastChild!);
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ScreenApp());
} else {
  new ScreenApp();
}
