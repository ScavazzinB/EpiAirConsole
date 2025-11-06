/**
 * Constants for AirConsole game
 */

import { GameState } from './types';

// Colors for players
export const PLAYER_COLORS = [
  '#ef4444', // Red
  '#f59e0b', // Amber
  '#10b981', // Green
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
];

// Game configuration
export const GAME_CONFIG = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 4,
  VIBRATION_DURATION: 200, // ms
};

// State names for display
export const STATE_NAMES: Record<GameState, string> = {
  [GameState.LOBBY]: 'Lobby',
  [GameState.PLAYING]: 'En jeu',
  [GameState.GAME_OVER]: 'Terminé',
};
