/**
 * Typed messages for AirConsole communication
 * Based on best practices from research
 */

// Game States
export enum GameState {
  LOBBY = 0,
  PLAYING = 1,
  GAME_OVER = 2
}

// Player information
export interface PlayerData {
  deviceId: number;
  nickname: string;
  color: string;
  ready: boolean;
}

// Controller → Screen messages
export type ControllerMessage =
  | { type: 'ready'; ready: boolean }
  | { type: 'start_game' }
  | { type: 'move'; direction: 'left' | 'right' | 'stop' }
  | { type: 'action'; action: string }
  | { type: 'select_column'; column: number };

// Screen → Controller messages
export type ScreenMessage =
  | { type: 'state_update'; gameState: GameState }
  | { type: 'game_started' }
  | { type: 'your_turn'; player: number }
  | { type: 'vibrate'; duration: number }
  | { type: 'game_result'; winner: number | null; reason?: string }
  | { type: 'player_list'; players: PlayerData[] };

// Custom device state for synchronization
export interface ScreenDeviceState {
  view: GameState;
  playerCount: number;
  gameStarted: boolean;
  minPlayers: number;
  maxPlayers: number;
}
