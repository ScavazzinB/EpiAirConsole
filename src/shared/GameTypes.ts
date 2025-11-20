// Types partagés pour les mini-jeux

export type GameType = 'reaction-speed' | 'bomberman';

export interface GameConfig {
    id: GameType;
    name: string;
    description: string;
    minPlayers: number;
    maxPlayers: number;
    icon: string;
    thumbnail?: string;
}

export interface GameResult {
    winnerId?: number;
    scores: Map<number, number>;
    stats?: any;
}

export abstract class MiniGame {
    protected players: Map<number, any>;
    protected airconsole: any;
    protected gameState: 'waiting' | 'playing' | 'finished';
    protected onGameEnd?: (result: GameResult) => void;

    constructor(airconsole: any, players: Map<number, any>) {
        this.airconsole = airconsole;
        this.players = players;
        this.gameState = 'waiting';
    }

    abstract start(): void;
    abstract stop(): void;
    abstract handleInput(deviceId: number, data: any): void;
    abstract render(): void;

    public setGameEndCallback(callback: (result: GameResult) => void): void {
        this.onGameEnd = callback;
    }

    protected endGame(result: GameResult): void {
        this.gameState = 'finished';
        if (this.onGameEnd) {
            this.onGameEnd(result);
        }
    }
}

// Catalogue des jeux disponibles
export const AVAILABLE_GAMES: GameConfig[] = [
    {
        id: 'reaction-speed',
        name: 'Reaction Speed',
        description: 'Testez votre vitesse de réaction! Appuyez sur le bouton dès que le signal apparaît.',
        minPlayers: 1,
        maxPlayers: 8,
        icon: '⚡'
    },
    {
        id: 'bomberman',
        name: 'Bomberman',
        description: 'Jeu d\'action multijoueur! Posez des bombes et éliminez vos adversaires.',
        minPlayers: 2,
        maxPlayers: 4,
        icon: '💣'
    }
];
