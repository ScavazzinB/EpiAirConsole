/**
 * Controller Logic with State Machine Pattern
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
import { STATE_NAMES } from './shared/constants';

// State transition actions
interface StateTransition {
  entryAction: () => void;
}

class ControllerApp {
  private airconsole: any = null;
  private currentState: GameState = GameState.LOBBY;
  private transitions: Record<GameState, StateTransition>;
  private playerData: PlayerData | null = null;
  private isReady: boolean = false;

  constructor() {
    // Initialize state machine transitions
    this.transitions = {
      [GameState.LOBBY]: {
        entryAction: () => this.showLobbyUI(),
      },
      [GameState.PLAYING]: {
        entryAction: () => this.showGameUI(),
      },
      [GameState.GAME_OVER]: {
        entryAction: () => this.showGameOverUI(),
      },
    };

    this.init();
  }

  private init(): void {
    this.log('Initialisation du Controller...');

    if (typeof AirConsole === 'undefined') {
      this.log('❌ SDK AirConsole non trouvé');
      this.updateStatus('❌ Erreur: SDK non chargé');
      return;
    }

    this.airconsole = new AirConsole({
      orientation: AirConsole.ORIENTATION_PORTRAIT,
    });

    this.setupEventHandlers();
    this.setupButtons();
  }

  private setupEventHandlers(): void {
    // Entry point - AirConsole is ready
    this.airconsole.onReady = () => {
      this.log(`✅ Connecté! Device ID: ${this.airconsole.device_id}`);
      this.updateStatus('✅ Connecté!');
    };

    // Listen to screen state changes (Custom Device State)
    this.airconsole.onCustomDeviceStateChange = (
      deviceId: number,
      customData: ScreenDeviceState
    ) => {
      if (deviceId === AirConsole.SCREEN && customData) {
        this.log(`État du screen: ${STATE_NAMES[customData.view]}`);
        this.handleScreenStateChange(customData);
      }
    };

    // Message from screen
    this.airconsole.onMessage = (from: number, data: ScreenMessage) => {
      if (from === AirConsole.SCREEN) {
        this.handleMessage(data);
      }
    };

    // Disconnected
    this.airconsole.onDisconnect = () => {
      this.log('Déconnecté');
      this.updateStatus('❌ Déconnecté');
    };
  }

  /**
   * Handle Screen State Change
   */
  private handleScreenStateChange(state: ScreenDeviceState): void {
    // Transition to new state if different
    if (state.view !== this.currentState) {
      this.transitionToState(state.view);
    }

    // Update UI with player count
    const playerCountEl = document.getElementById('player-count');
    if (playerCountEl) {
      playerCountEl.textContent = `${state.playerCount}/${state.maxPlayers} joueurs`;
    }
  }

  /**
   * State Machine: Transition to new state
   */
  private transitionToState(newState: GameState): void {
    if (this.currentState === newState) return;

    this.log(`État: ${STATE_NAMES[this.currentState]} → ${STATE_NAMES[newState]}`);
    this.currentState = newState;

    // Enter new state
    this.transitions[newState].entryAction();
  }

  /**
   * Handle Messages from Screen
   */
  private handleMessage(data: ScreenMessage): void {
    this.log(`📥 Message: ${JSON.stringify(data)}`);

    switch (data.type) {
      case 'state_update':
        this.transitionToState(data.gameState);
        break;

      case 'game_started':
        this.log('🎮 Le jeu démarre!');
        this.addMessage('🎮 Le jeu démarre!');
        break;

      case 'your_turn':
        this.log(`🎯 C'est à vous de jouer!`);
        this.addMessage('🎯 Votre tour!');
        if (this.airconsole) {
          this.airconsole.vibrate(200); // Vibrate for 200ms
        }
        break;

      case 'vibrate':
        if (this.airconsole) {
          this.airconsole.vibrate(data.duration);
        }
        break;

      case 'game_result':
        this.handleGameResult(data.winner, data.reason);
        break;

      case 'player_list':
        this.updatePlayerList(data.players);
        break;

      default:
        this.log(`⚠️ Type de message inconnu: ${(data as any).type}`);
    }
  }

  /**
   * Handle Game Result
   */
  private handleGameResult(winner: number | null, reason?: string): void {
    if (winner === null) {
      this.addMessage('🤝 Égalité!');
    } else if (winner === this.airconsole?.device_id) {
      this.addMessage('🏆 Vous avez gagné!');
      if (this.airconsole) {
        this.airconsole.vibrate(500);
      }
    } else {
      this.addMessage('😔 Vous avez perdu');
    }

    if (reason) {
      this.addMessage(`Raison: ${reason}`);
    }
  }

  /**
   * Update Player List
   */
  private updatePlayerList(players: PlayerData[]): void {
    const myDeviceId = this.airconsole?.device_id;
    const me = players.find((p) => p.deviceId === myDeviceId);

    if (me) {
      this.playerData = me;
      const playerInfoEl = document.getElementById('player-info');
      if (playerInfoEl) {
        playerInfoEl.innerHTML = `
          <div style="display: flex; align-items: center; gap: 1rem;">
            <div style="width: 40px; height: 40px; border-radius: 50%; background: ${me.color};"></div>
            <div>
              <strong>${me.nickname}</strong>
              <div style="font-size: 0.9rem; opacity: 0.8;">Device ${me.deviceId}</div>
            </div>
          </div>
        `;
      }
    }
  }

  /**
   * Setup Buttons with Touch Events
   */
  private setupButtons(): void {
    // Ready Button
    const btnReady = document.getElementById('btn-ready');
    if (btnReady) {
      // Touch events (mobile)
      btnReady.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.toggleReady();
      });

      // Mouse events (simulator)
      btnReady.addEventListener('click', (e) => {
        e.preventDefault();
        this.toggleReady();
      });
    }

    // Start Game Button
    const btnStart = document.getElementById('btn-start');
    if (btnStart) {
      btnStart.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.sendStartGame();
      });

      btnStart.addEventListener('click', (e) => {
        e.preventDefault();
        this.sendStartGame();
      });
    }

    // Action Buttons (for game)
    const btnLeft = document.getElementById('btn-left');
    if (btnLeft) {
      btnLeft.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.sendMove('left');
      });
      btnLeft.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.sendMove('stop');
      });

      btnLeft.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.sendMove('left');
      });
      btnLeft.addEventListener('mouseup', (e) => {
        e.preventDefault();
        this.sendMove('stop');
      });
    }

    const btnRight = document.getElementById('btn-right');
    if (btnRight) {
      btnRight.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.sendMove('right');
      });
      btnRight.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.sendMove('stop');
      });

      btnRight.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.sendMove('right');
      });
      btnRight.addEventListener('mouseup', (e) => {
        e.preventDefault();
        this.sendMove('stop');
      });
    }

    const btnAction = document.getElementById('btn-action');
    if (btnAction) {
      btnAction.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.sendAction();
      });

      btnAction.addEventListener('click', (e) => {
        e.preventDefault();
        this.sendAction();
      });
    }
  }

  /**
   * Send Messages to Screen
   */
  private sendMessage(message: ControllerMessage): void {
    if (!this.airconsole) return;
    this.log(`📤 Envoi: ${JSON.stringify(message)}`);
    this.airconsole.message(AirConsole.SCREEN, message);
  }

  private toggleReady(): void {
    this.isReady = !this.isReady;
    this.sendMessage({
      type: 'ready',
      ready: this.isReady,
    });

    const btnReady = document.getElementById('btn-ready');
    if (btnReady) {
      btnReady.textContent = this.isReady ? '✓ Prêt' : '⏸ Pas prêt';
      btnReady.style.background = this.isReady ? '#10b981' : '#ef4444';
    }

    this.addMessage(this.isReady ? '✅ Prêt!' : '⏸ Pas prêt');
  }

  private sendStartGame(): void {
    this.sendMessage({
      type: 'start_game',
    });
    this.addMessage('🎮 Demande de démarrage...');
  }

  private sendMove(direction: 'left' | 'right' | 'stop'): void {
    this.sendMessage({
      type: 'move',
      direction,
    });
  }

  private sendAction(): void {
    this.sendMessage({
      type: 'action',
      action: 'button_pressed',
    });
    this.addMessage('🎯 Action envoyée');
  }

  /**
   * UI: Show Lobby
   */
  private showLobbyUI(): void {
    this.log('Affichage du Lobby');
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'flex';
    if (gameEl) gameEl.style.display = 'none';
    if (gameOverEl) gameOverEl.style.display = 'none';

    this.updateStatus('🎮 Lobby - En attente');
  }

  /**
   * UI: Show Game
   */
  private showGameUI(): void {
    this.log('Affichage du Jeu');
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'none';
    if (gameEl) gameEl.style.display = 'flex';
    if (gameOverEl) gameOverEl.style.display = 'none';

    this.updateStatus('🎮 En jeu');
  }

  /**
   * UI: Show Game Over
   */
  private showGameOverUI(): void {
    this.log('Affichage Game Over');
    const lobbyEl = document.getElementById('lobby');
    const gameEl = document.getElementById('game');
    const gameOverEl = document.getElementById('game-over');

    if (lobbyEl) lobbyEl.style.display = 'none';
    if (gameEl) gameEl.style.display = 'none';
    if (gameOverEl) gameOverEl.style.display = 'flex';

    this.updateStatus('🏁 Partie terminée');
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
   * UI: Add message
   */
  private addMessage(message: string): void {
    const messagesEl = document.getElementById('messages');
    if (!messagesEl) return;

    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    const time = new Date().toLocaleTimeString();
    messageEl.textContent = `[${time}] ${message}`;

    messagesEl.insertBefore(messageEl, messagesEl.firstChild);

    // Keep only last 20 messages
    while (messagesEl.children.length > 20) {
      messagesEl.removeChild(messagesEl.lastChild!);
    }
  }

  /**
   * UI: Log message
   */
  private log(message: string): void {
    console.log(`[CONTROLLER] ${message}`);
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ControllerApp());
} else {
  new ControllerApp();
}
