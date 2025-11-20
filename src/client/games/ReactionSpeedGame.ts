import { MiniGame, GameResult } from '../../shared/GameTypes';

interface PlayerStats {
    deviceId: number;
    nickname: string;
    reactionTime: number | null;
    finished: boolean;
}

export class ReactionSpeedGame extends MiniGame {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private playerStats: Map<number, PlayerStats> = new Map();
    private roundState: 'waiting' | 'countdown' | 'ready' | 'finished' = 'waiting';
    private countdownValue: number = 3;
    private waitStartTime: number = 0;
    private reactionStartTime: number = 0;
    private rounds: number = 3;
    private currentRound: number = 0;

    constructor(airconsole: any, players: Map<number, any>) {
        super(airconsole, players);

        // Créer le canvas pour le jeu
        this.canvas = document.createElement('canvas');
        this.canvas.width = 800;
        this.canvas.height = 600;
        this.canvas.style.width = '100%';
        this.canvas.style.maxWidth = '800px';
        this.canvas.style.border = '2px solid #6366f1';
        this.canvas.style.borderRadius = '12px';
        this.ctx = this.canvas.getContext('2d')!;

        // Initialiser les stats des joueurs
        players.forEach((player) => {
            this.playerStats.set(player.deviceId, {
                deviceId: player.deviceId,
                nickname: player.nickname,
                reactionTime: null,
                finished: false
            });

            // Envoyer message au controller pour préparer le jeu
            this.airconsole.message(player.deviceId, {
                type: 'game-prepare',
                game: 'reaction-speed',
                message: 'Préparez-vous à tester votre vitesse de réaction!'
            });
        });
    }

    start(): void {
        console.log('[ReactionSpeed] Démarrage du jeu');
        this.gameState = 'playing';

        // Ajouter le canvas au DOM
        const gameContainer = document.getElementById('game-container');
        if (gameContainer) {
            gameContainer.innerHTML = '';
            gameContainer.appendChild(this.canvas);
        }

        this.startNewRound();
    }

    private startNewRound(): void {
        this.currentRound++;
        console.log(`[ReactionSpeed] Round ${this.currentRound}/${this.rounds}`);

        // Réinitialiser les stats
        this.playerStats.forEach(stats => {
            stats.reactionTime = null;
            stats.finished = false;
        });

        // Commencer le countdown
        this.roundState = 'countdown';
        this.countdownValue = 3;
        this.runCountdown();
    }

    private runCountdown(): void {
        if (this.countdownValue > 0) {
            this.render();
            setTimeout(() => {
                this.countdownValue--;
                this.runCountdown();
            }, 1000);
        } else {
            // Attendre un temps aléatoire avant d'afficher le signal
            this.roundState = 'waiting';
            this.render();

            const randomDelay = 1000 + Math.random() * 3000;
            setTimeout(() => {
                this.showReactionSignal();
            }, randomDelay);
        }
    }

    private showReactionSignal(): void {
        this.roundState = 'ready';
        this.reactionStartTime = Date.now();
        this.render();

        // Envoyer signal aux controllers
        this.players.forEach((player) => {
            this.airconsole.message(player.deviceId, {
                type: 'reaction-signal',
                message: 'MAINTENANT!'
            });
        });
    }

    handleInput(deviceId: number, data: any): void {
        // Ne traiter que les inputs de type action pendant la phase ready
        if (data.type === 'action' && data.pressed && this.roundState === 'ready') {
            const stats = this.playerStats.get(deviceId);
            if (stats && !stats.finished) {
                const reactionTime = Date.now() - this.reactionStartTime;
                stats.reactionTime = reactionTime;
                stats.finished = true;

                console.log(`[ReactionSpeed] ${stats.nickname}: ${reactionTime}ms`);

                // Vérifier si tous les joueurs ont répondu
                const allFinished = Array.from(this.playerStats.values()).every(s => s.finished);
                if (allFinished) {
                    setTimeout(() => this.finishRound(), 1000);
                }
            }
        }
    }

    private finishRound(): void {
        this.roundState = 'finished';
        this.render();

        // Vérifier si on a fini tous les rounds
        if (this.currentRound >= this.rounds) {
            setTimeout(() => this.endGameWithResults(), 3000);
        } else {
            setTimeout(() => this.startNewRound(), 3000);
        }
    }

    private endGameWithResults(): void {
        // Calculer les scores moyens
        const scores = new Map<number, number>();

        this.playerStats.forEach((stats, deviceId) => {
            if (stats.reactionTime !== null) {
                // Score basé sur le temps de réaction (plus rapide = meilleur score)
                const score = Math.max(0, 1000 - stats.reactionTime);
                scores.set(deviceId, score);
            } else {
                scores.set(deviceId, 0);
            }
        });

        // Trouver le gagnant
        let winnerId: number | undefined;
        let bestScore = -1;
        scores.forEach((score, deviceId) => {
            if (score > bestScore) {
                bestScore = score;
                winnerId = deviceId;
            }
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
        this.ctx.font = 'bold 32px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('⚡ Reaction Speed ⚡', this.canvas.width / 2, 50);

        // Round info
        this.ctx.font = '20px Arial';
        this.ctx.fillText(`Round ${this.currentRound}/${this.rounds}`, this.canvas.width / 2, 90);

        switch (this.roundState) {
            case 'countdown':
                this.renderCountdown();
                break;
            case 'waiting':
                this.renderWaiting();
                break;
            case 'ready':
                this.renderReady();
                break;
            case 'finished':
                this.renderResults();
                break;
        }
    }

    private renderCountdown(): void {
        this.ctx.fillStyle = '#fbbf24';
        this.ctx.font = 'bold 120px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(this.countdownValue.toString(), this.canvas.width / 2, this.canvas.height / 2);

        this.ctx.font = '24px Arial';
        this.ctx.fillStyle = '#9ca3af';
        this.ctx.fillText('Préparez-vous...', this.canvas.width / 2, this.canvas.height / 2 + 60);
    }

    private renderWaiting(): void {
        this.ctx.fillStyle = '#6366f1';
        this.ctx.font = 'bold 48px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('Attendez...', this.canvas.width / 2, this.canvas.height / 2);

        // Animation de points
        const dots = '.'.repeat((Math.floor(Date.now() / 500) % 4));
        this.ctx.fillText(dots, this.canvas.width / 2, this.canvas.height / 2 + 60);
    }

    private renderReady(): void {
        // Fond vert éclatant
        this.ctx.fillStyle = '#10b981';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 72px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('APPUYEZ!', this.canvas.width / 2, this.canvas.height / 2);

        // Afficher qui a déjà répondu
        let y = this.canvas.height / 2 + 80;
        this.ctx.font = '20px Arial';
        this.playerStats.forEach(stats => {
            if (stats.finished && stats.reactionTime !== null) {
                this.ctx.fillText(`${stats.nickname}: ${stats.reactionTime}ms ✓`, this.canvas.width / 2, y);
                y += 30;
            }
        });
    }

    private renderResults(): void {
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 28px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('Résultats:', this.canvas.width / 2, 150);

        // Trier les joueurs par temps de réaction
        const sortedStats = Array.from(this.playerStats.values())
            .filter(s => s.reactionTime !== null)
            .sort((a, b) => a.reactionTime! - b.reactionTime!);

        let y = 200;
        sortedStats.forEach((stats, index) => {
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
            this.ctx.font = '24px Arial';
            this.ctx.fillStyle = index === 0 ? '#fbbf24' : '#ffffff';
            this.ctx.fillText(
                `${medal} ${stats.nickname}: ${stats.reactionTime}ms`,
                this.canvas.width / 2,
                y
            );
            y += 40;
        });

        if (this.currentRound < this.rounds) {
            this.ctx.font = '20px Arial';
            this.ctx.fillStyle = '#9ca3af';
            this.ctx.fillText('Prochain round dans 3 secondes...', this.canvas.width / 2, y + 40);
        }
    }

    stop(): void {
        console.log('[ReactionSpeed] Arrêt du jeu');
        this.gameState = 'finished';

        // Nettoyer le canvas
        if (this.canvas.parentElement) {
            this.canvas.parentElement.removeChild(this.canvas);
        }
    }
}
