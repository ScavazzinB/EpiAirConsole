import { MiniGame, GameResult } from '../../shared/GameTypes';

interface Position {
    x: number;
    y: number;
}

interface Player {
    deviceId: number;
    nickname: string;
    position: Position;
    alive: boolean;
    bombsPlaced: number;
    maxBombs: number;
    color: string;
    kills: number;
}

interface Bomb {
    position: Position;
    placedBy: number;
    timer: number;
    exploded: boolean;
}

interface Explosion {
    positions: Position[];
    timer: number;
}

const GRID_SIZE = 13;
const CELL_SIZE = 40;
const BOMB_TIMER = 3000; // 3 secondes
const EXPLOSION_DURATION = 500; // 0.5 secondes
const EXPLOSION_RANGE = 2;

export class BombermanGame extends MiniGame {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private gamePlayers: Map<number, Player> = new Map();
    private grid: number[][] = []; // 0: vide, 1: mur indestructible, 2: mur destructible
    private bombs: Bomb[] = [];
    private explosions: Explosion[] = [];
    private lastUpdate: number = 0;
    private animationFrame: number = 0;
    private playerColors = ['#ef4444', '#3b82f6', '#10b981', '#fbbf24'];

    constructor(airconsole: any, players: Map<number, any>) {
        super(airconsole, players);

        // Créer le canvas
        this.canvas = document.createElement('canvas');
        this.canvas.width = GRID_SIZE * CELL_SIZE;
        this.canvas.height = GRID_SIZE * CELL_SIZE + 60;
        this.canvas.style.width = '100%';
        this.canvas.style.maxWidth = '600px';
        this.canvas.style.border = '2px solid #6366f1';
        this.canvas.style.borderRadius = '12px';
        this.ctx = this.canvas.getContext('2d')!;

        // Initialiser la grille
        this.initializeGrid();

        // Initialiser les joueurs
        let colorIndex = 0;
        const startPositions = [
            { x: 1, y: 1 },
            { x: GRID_SIZE - 2, y: 1 },
            { x: 1, y: GRID_SIZE - 2 },
            { x: GRID_SIZE - 2, y: GRID_SIZE - 2 }
        ];

        players.forEach((player, index) => {
            const startPos = startPositions[index % startPositions.length];
            this.gamePlayers.set(player.deviceId, {
                deviceId: player.deviceId,
                nickname: player.nickname,
                position: { ...startPos },
                alive: true,
                bombsPlaced: 0,
                maxBombs: 1,
                color: this.playerColors[colorIndex % this.playerColors.length],
                kills: 0
            });
            colorIndex++;

            // Envoyer message au controller
            this.airconsole.message(player.deviceId, {
                type: 'game-prepare',
                game: 'bomberman',
                message: 'Préparez-vous pour Bomberman!'
            });
        });
    }

    private initializeGrid(): void {
        // Créer la grille
        this.grid = Array(GRID_SIZE).fill(0).map(() => Array(GRID_SIZE).fill(0));

        // Placer les murs indestructibles
        for (let y = 0; y < GRID_SIZE; y++) {
            for (let x = 0; x < GRID_SIZE; x++) {
                // Bordures
                if (x === 0 || y === 0 || x === GRID_SIZE - 1 || y === GRID_SIZE - 1) {
                    this.grid[y][x] = 1;
                }
                // Murs en damier
                else if (x % 2 === 0 && y % 2 === 0) {
                    this.grid[y][x] = 1;
                }
            }
        }

        // Placer des murs destructibles aléatoires
        for (let y = 1; y < GRID_SIZE - 1; y++) {
            for (let x = 1; x < GRID_SIZE - 1; x++) {
                // Ne pas placer sur les murs existants ou les positions de départ
                const isStartPosition = (
                    (x === 1 && y === 1) ||
                    (x === GRID_SIZE - 2 && y === 1) ||
                    (x === 1 && y === GRID_SIZE - 2) ||
                    (x === GRID_SIZE - 2 && y === GRID_SIZE - 2) ||
                    (x === 2 && y === 1) ||
                    (x === 1 && y === 2) ||
                    (x === GRID_SIZE - 3 && y === 1) ||
                    (x === GRID_SIZE - 2 && y === 2) ||
                    (x === 2 && y === GRID_SIZE - 2) ||
                    (x === 1 && y === GRID_SIZE - 3) ||
                    (x === GRID_SIZE - 3 && y === GRID_SIZE - 2) ||
                    (x === GRID_SIZE - 2 && y === GRID_SIZE - 3)
                );

                if (this.grid[y][x] === 0 && !isStartPosition && Math.random() < 0.4) {
                    this.grid[y][x] = 2;
                }
            }
        }
    }

    start(): void {
        console.log('[Bomberman] Démarrage du jeu');
        this.gameState = 'playing';

        // Ajouter le canvas au DOM
        const gameContainer = document.getElementById('game-container');
        if (gameContainer) {
            gameContainer.innerHTML = '';
            gameContainer.appendChild(this.canvas);
        }

        this.lastUpdate = Date.now();
        this.gameLoop();
    }

    private gameLoop = (): void => {
        if (this.gameState !== 'playing') return;

        const now = Date.now();
        const delta = now - this.lastUpdate;
        this.lastUpdate = now;

        this.update(delta);
        this.render();

        this.animationFrame = requestAnimationFrame(this.gameLoop);
    };

    private update(delta: number): void {
        // Mettre à jour les bombes
        this.bombs.forEach(bomb => {
            bomb.timer -= delta;
            if (bomb.timer <= 0 && !bomb.exploded) {
                this.explodeBomb(bomb);
                bomb.exploded = true;
            }
        });

        // Retirer les bombes explosées
        this.bombs = this.bombs.filter(b => !b.exploded);

        // Mettre à jour les explosions
        this.explosions.forEach(explosion => {
            explosion.timer -= delta;
        });
        this.explosions = this.explosions.filter(e => e.timer > 0);

        // Vérifier la fin du jeu
        this.checkGameEnd();
    }

    handleInput(deviceId: number, data: any): void {
        const player = this.gamePlayers.get(deviceId);
        if (!player || !player.alive) return;

        if (data.type === 'direction' && data.pressed) {
            this.movePlayer(player, data.direction);
        } else if (data.type === 'action' && data.action === 'a' && data.pressed) {
            this.placeBomb(player);
        }
    }

    private movePlayer(player: Player, direction: 'up' | 'down' | 'left' | 'right'): void {
        const newPos = { ...player.position };

        switch (direction) {
            case 'up':
                newPos.y--;
                break;
            case 'down':
                newPos.y++;
                break;
            case 'left':
                newPos.x--;
                break;
            case 'right':
                newPos.x++;
                break;
        }

        // Vérifier si la nouvelle position est valide
        if (this.isValidPosition(newPos)) {
            player.position = newPos;
        }
    }

    private isValidPosition(pos: Position): boolean {
        // Vérifier les limites
        if (pos.x < 0 || pos.y < 0 || pos.x >= GRID_SIZE || pos.y >= GRID_SIZE) {
            return false;
        }

        // Vérifier les murs
        if (this.grid[pos.y][pos.x] !== 0) {
            return false;
        }

        // Vérifier les bombes
        if (this.bombs.some(b => b.position.x === pos.x && b.position.y === pos.y)) {
            return false;
        }

        return true;
    }

    private placeBomb(player: Player): void {
        if (player.bombsPlaced >= player.maxBombs) {
            return;
        }

        // Vérifier s'il y a déjà une bombe à cette position
        const bombExists = this.bombs.some(
            b => b.position.x === player.position.x && b.position.y === player.position.y
        );

        if (bombExists) {
            return;
        }

        const bomb: Bomb = {
            position: { ...player.position },
            placedBy: player.deviceId,
            timer: BOMB_TIMER,
            exploded: false
        };

        this.bombs.push(bomb);
        player.bombsPlaced++;

        console.log(`[Bomberman] ${player.nickname} a placé une bombe`);
    }

    private explodeBomb(bomb: Bomb): void {
        const player = this.gamePlayers.get(bomb.placedBy);
        if (player) {
            player.bombsPlaced--;
        }

        const explosionPositions: Position[] = [{ ...bomb.position }];

        // Explosion dans les 4 directions
        const directions = [
            { dx: 0, dy: -1 }, // haut
            { dx: 0, dy: 1 },  // bas
            { dx: -1, dy: 0 }, // gauche
            { dx: 1, dy: 0 }   // droite
        ];

        directions.forEach(dir => {
            for (let i = 1; i <= EXPLOSION_RANGE; i++) {
                const pos = {
                    x: bomb.position.x + dir.dx * i,
                    y: bomb.position.y + dir.dy * i
                };

                // Vérifier les limites
                if (pos.x < 0 || pos.y < 0 || pos.x >= GRID_SIZE || pos.y >= GRID_SIZE) {
                    break;
                }

                // Mur indestructible - arrêter
                if (this.grid[pos.y][pos.x] === 1) {
                    break;
                }

                explosionPositions.push(pos);

                // Mur destructible - détruire et arrêter
                if (this.grid[pos.y][pos.x] === 2) {
                    this.grid[pos.y][pos.x] = 0;
                    break;
                }
            }
        });

        // Créer l'explosion
        this.explosions.push({
            positions: explosionPositions,
            timer: EXPLOSION_DURATION
        });

        // Vérifier les joueurs touchés
        this.gamePlayers.forEach(p => {
            if (p.alive && explosionPositions.some(
                pos => pos.x === p.position.x && pos.y === p.position.y
            )) {
                p.alive = false;
                if (player && player !== p) {
                    player.kills++;
                }
                console.log(`[Bomberman] ${p.nickname} a été éliminé!`);
            }
        });

        // Chaîne de réaction - autres bombes
        this.bombs.forEach(otherBomb => {
            if (!otherBomb.exploded && explosionPositions.some(
                pos => pos.x === otherBomb.position.x && pos.y === otherBomb.position.y
            )) {
                otherBomb.timer = 0;
            }
        });
    }

    private checkGameEnd(): void {
        const alivePlayers = Array.from(this.gamePlayers.values()).filter(p => p.alive);

        if (alivePlayers.length <= 1) {
            setTimeout(() => {
                this.endGameWithResults(alivePlayers[0]?.deviceId);
            }, 1000);
        }
    }

    private endGameWithResults(winnerId?: number): void {
        const scores = new Map<number, number>();

        this.gamePlayers.forEach(player => {
            // Score basé sur les kills et la survie
            const survivalBonus = player.alive ? 100 : 0;
            const killScore = player.kills * 50;
            scores.set(player.deviceId, survivalBonus + killScore);
        });

        const result: GameResult = {
            winnerId,
            scores
        };

        this.endGame(result);
    }

    render(): void {
        // Nettoyer le canvas
        this.ctx.fillStyle = '#1f2937';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Titre
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 24px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('💣 Bomberman 💣', this.canvas.width / 2, 30);

        // Décalage pour le jeu
        const offsetY = 60;

        // Dessiner la grille
        for (let y = 0; y < GRID_SIZE; y++) {
            for (let x = 0; x < GRID_SIZE; x++) {
                const cellX = x * CELL_SIZE;
                const cellY = y * CELL_SIZE + offsetY;

                // Fond de la cellule
                this.ctx.fillStyle = (x + y) % 2 === 0 ? '#374151' : '#4b5563';
                this.ctx.fillRect(cellX, cellY, CELL_SIZE, CELL_SIZE);

                // Murs
                if (this.grid[y][x] === 1) {
                    this.ctx.fillStyle = '#1f2937';
                    this.ctx.fillRect(cellX, cellY, CELL_SIZE, CELL_SIZE);
                    this.ctx.strokeStyle = '#000000';
                    this.ctx.strokeRect(cellX, cellY, CELL_SIZE, CELL_SIZE);
                } else if (this.grid[y][x] === 2) {
                    this.ctx.fillStyle = '#78716c';
                    this.ctx.fillRect(cellX + 2, cellY + 2, CELL_SIZE - 4, CELL_SIZE - 4);
                }
            }
        }

        // Dessiner les explosions
        this.explosions.forEach(explosion => {
            explosion.positions.forEach(pos => {
                this.ctx.fillStyle = `rgba(251, 191, 36, ${explosion.timer / EXPLOSION_DURATION})`;
                this.ctx.fillRect(
                    pos.x * CELL_SIZE,
                    pos.y * CELL_SIZE + offsetY,
                    CELL_SIZE,
                    CELL_SIZE
                );
            });
        });

        // Dessiner les bombes
        this.bombs.forEach(bomb => {
            const x = bomb.position.x * CELL_SIZE + CELL_SIZE / 2;
            const y = bomb.position.y * CELL_SIZE + CELL_SIZE / 2 + offsetY;
            const pulseScale = 0.8 + 0.2 * Math.sin(Date.now() / 100);

            this.ctx.fillStyle = '#1f2937';
            this.ctx.beginPath();
            this.ctx.arc(x, y, 15 * pulseScale, 0, Math.PI * 2);
            this.ctx.fill();

            // Mèche
            this.ctx.strokeStyle = '#fbbf24';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(x, y - 15 * pulseScale);
            this.ctx.lineTo(x + 5, y - 20 * pulseScale);
            this.ctx.stroke();
        });

        // Dessiner les joueurs
        this.gamePlayers.forEach(player => {
            if (player.alive) {
                const x = player.position.x * CELL_SIZE + CELL_SIZE / 2;
                const y = player.position.y * CELL_SIZE + CELL_SIZE / 2 + offsetY;

                this.ctx.fillStyle = player.color;
                this.ctx.beginPath();
                this.ctx.arc(x, y, 12, 0, Math.PI * 2);
                this.ctx.fill();

                // Bordure
                this.ctx.strokeStyle = '#ffffff';
                this.ctx.lineWidth = 2;
                this.ctx.stroke();

                // Nom du joueur
                this.ctx.fillStyle = '#ffffff';
                this.ctx.font = '10px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.fillText(player.nickname.substring(0, 8), x, y - 20);
            }
        });

        // Afficher les infos des joueurs en bas
        this.ctx.font = '14px Arial';
        this.ctx.textAlign = 'left';
        let infoX = 10;
        this.gamePlayers.forEach(player => {
            this.ctx.fillStyle = player.color;
            this.ctx.fillText(
                `${player.nickname}: ${player.alive ? '✓' : '✗'}`,
                infoX,
                this.canvas.height - 10
            );
            infoX += 150;
        });
    }

    stop(): void {
        console.log('[Bomberman] Arrêt du jeu');
        this.gameState = 'finished';

        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }

        if (this.canvas.parentElement) {
            this.canvas.parentElement.removeChild(this.canvas);
        }
    }
}
