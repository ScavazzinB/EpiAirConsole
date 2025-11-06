import './styles.css';

// Déclaration du type AirConsole SDK
declare global {
    interface Window {
        AirConsole: any;
    }
}

// Types
interface PlayerData {
    deviceId: number;
    nickname?: string;
    connected: boolean;
    connectedAt: Date;
    ready?: boolean;
}

interface LogEntry {
    timestamp: Date;
    level: 'info' | 'success' | 'warning' | 'error';
    message: string;
}

type GameState = 'lobby' | 'playing' | 'finished';

interface ControllerMessage {
    type: 'direction' | 'action' | 'ready' | 'custom';
    direction?: 'up' | 'down' | 'left' | 'right';
    action?: string;
    pressed?: boolean;
    data?: any;
}

class EpiAirConsole {
    private airconsole: any;
    private players: Map<number, PlayerData> = new Map();
    private logs: LogEntry[] = [];
    private demoMode: boolean = false;
    private gameState: GameState = 'lobby';

    constructor() {
        this.initializeApp();
    }

    private initializeApp(): void {
        // Attendre que le DOM soit chargé
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    private initializeLobby(): void {
        const startButton = document.getElementById('start-game-btn');
        if (startButton) {
            startButton.addEventListener('click', () => this.startGame());
        }
        this.updateLobbyStatus();
    }

    private init(): void {
        this.log('info', 'Initialisation de EpiAirConsole...');
        this.updateStatus('Initialisation...', false);

        // Vérifier que le SDK AirConsole est chargé
        if (typeof window.AirConsole === 'undefined') {
            this.log('warning', 'SDK AirConsole non trouvé. Activation du mode démo.');
            this.activateDemoMode();
            return;
        }

        try {
            // Initialiser AirConsole
            this.airconsole = new window.AirConsole();
            this.log('success', 'SDK AirConsole chargé avec succès');

            // Enregistrer les gestionnaires d'événements
            this.setupEventHandlers();

            // Timeout de sécurité - si onReady n'est pas appelé dans 10 secondes
            // NE PAS activer le mode démo si on est dans le simulateur AirConsole
            setTimeout(() => {
                const isInAirConsoleSimulator = window.location.href.includes('airconsole.com');
                if (!this.airconsole && !isInAirConsoleSimulator) {
                    this.log('warning', 'AirConsole ne répond pas. Activation du mode démo.');
                    this.activateDemoMode();
                }
            }, 10000);

        } catch (error) {
            this.log('error', `Erreur lors de l'initialisation: ${error}`);
            this.log('info', 'Activation du mode démo.');
            this.activateDemoMode();
        }

        // Initialiser le lobby
        this.initializeLobby();
    }

    private setupEventHandlers(): void {
        // Événement: Prêt
        this.airconsole.onReady = (code: string) => {
            this.handleReady(code);
        };

        // Événement: Connexion d'un appareil
        this.airconsole.onConnect = (deviceId: number) => {
            this.handleConnect(deviceId);
        };

        // Événement: Déconnexion d'un appareil
        this.airconsole.onDisconnect = (deviceId: number) => {
            this.handleDisconnect(deviceId);
        };

        // Événement: Changement d'état d'un appareil
        this.airconsole.onDeviceStateChange = (deviceId: number, deviceData: any) => {
            this.handleDeviceStateChange(deviceId, deviceData);
        };

        // Événement: Réception de messages des controllers
        this.airconsole.onMessage = (deviceId: number, data: ControllerMessage) => {
            this.handleMessage(deviceId, data);
        };

        this.log('info', 'Gestionnaires d\'événements enregistrés');
    }

    private handleReady(code: string): void {
        this.log('success', `🎮 AIRCONSOLE PRÊT! Code de salle: ${code}`);
        this.updateStatus('Connecté', true);
        this.updateRoomCode(code);

        console.log('[SCREEN] AirConsole onReady appelé - Les controllers peuvent maintenant se connecter');

        // Récupérer les appareils déjà connectés
        const connectedDevices = this.airconsole.getControllerDeviceIds();
        this.log('info', `Appareils déjà connectés: ${connectedDevices.length}`);

        connectedDevices.forEach((deviceId: number) => {
            this.handleConnect(deviceId);
        });

        // Important : cacher les contrôles de démo si présents
        const demoControls = document.querySelector('.demo-controls');
        if (demoControls) {
            (demoControls as HTMLElement).style.display = 'none';
        }
    }

    private handleConnect(deviceId: number): void {
        // L'appareil 0 est toujours l'écran principal
        if (deviceId === 0) {
            this.log('info', 'Écran principal connecté (deviceId: 0)');
            return;
        }

        const player: PlayerData = {
            deviceId,
            nickname: this.airconsole.getNickname(deviceId) || `Joueur ${deviceId}`,
            connected: true,
            connectedAt: new Date()
        };

        this.players.set(deviceId, player);
        this.log('success', `Joueur connecté: ${player.nickname} (deviceId: ${deviceId})`);

        // Afficher dans la console du navigateur (pour le critère d'acceptation)
        console.log(`[AIRCONSOLE] Appareil connecté:`, {
            deviceId,
            nickname: player.nickname,
            état: 'connecté',
            timestamp: player.connectedAt.toISOString()
        });

        this.updatePlayersList();
        this.updateLobbyStatus();
    }

    private handleDisconnect(deviceId: number): void {
        if (deviceId === 0) return;

        const player = this.players.get(deviceId);
        if (player) {
            this.log('warning', `Joueur déconnecté: ${player.nickname} (deviceId: ${deviceId})`);
            console.log(`[AIRCONSOLE] Appareil déconnecté:`, {
                deviceId,
                nickname: player.nickname,
                état: 'déconnecté'
            });

            this.players.delete(deviceId);
            this.updatePlayersList();
            this.updateLobbyStatus();
        }
    }

    private handleDeviceStateChange(deviceId: number, deviceData: any): void {
        const player = this.players.get(deviceId);
        if (player) {
            // Mettre à jour le nickname si disponible
            const nickname = this.airconsole.getNickname(deviceId);
            if (nickname && nickname !== player.nickname) {
                player.nickname = nickname;
                this.log('info', `Nickname mis à jour pour deviceId ${deviceId}: ${nickname}`);
                this.updatePlayersList();
            }
        }
    }

    private handleMessage(deviceId: number, data: ControllerMessage): void {
        const player = this.players.get(deviceId);
        if (!player) return;

        this.log('info', `📱 Message de ${player.nickname}: ${JSON.stringify(data)}`);

        // Log détaillé pour debug
        console.log(`[INPUT] Device ${deviceId} (${player.nickname}):`, data);

        // Gérer différents types de messages
        switch (data.type) {
            case 'direction':
                this.handleDirectionInput(deviceId, data);
                break;
            case 'action':
                this.handleActionInput(deviceId, data);
                break;
            case 'ready':
                this.handlePlayerReady(deviceId);
                break;
            case 'custom':
                this.handleCustomInput(deviceId, data);
                break;
        }

        // Afficher l'input dans l'interface
        this.displayInputFeedback(deviceId, data);
    }

    private handleDirectionInput(deviceId: number, data: ControllerMessage): void {
        const player = this.players.get(deviceId);
        if (!player) return;

        if (data.pressed) {
            this.log('success', `🕹️ ${player.nickname} → ${data.direction?.toUpperCase()}`);
        }
    }

    private handleActionInput(deviceId: number, data: ControllerMessage): void {
        const player = this.players.get(deviceId);
        if (!player) return;

        if (data.pressed) {
            this.log('success', `🎮 ${player.nickname} → Bouton ${data.action?.toUpperCase()}`);
        }
    }

    private handlePlayerReady(deviceId: number): void {
        const player = this.players.get(deviceId);
        if (!player) return;

        player.ready = !player.ready;
        this.log('info', `${player.nickname} est ${player.ready ? 'PRÊT ✅' : 'pas prêt ❌'}`);
        this.updatePlayersList();
        this.checkAllPlayersReady();
    }

    private handleCustomInput(deviceId: number, data: ControllerMessage): void {
        // Pour des inputs personnalisés futurs
        console.log('[CUSTOM INPUT]', deviceId, data);
    }

    private displayInputFeedback(deviceId: number, data: ControllerMessage): void {
        const feedbackSection = document.getElementById('input-feedback');
        if (!feedbackSection) return;

        const player = this.players.get(deviceId);
        if (!player) return;

        const feedbackItem = document.createElement('div');
        feedbackItem.className = 'feedback-item';
        feedbackItem.textContent = `${player.nickname}: ${JSON.stringify(data)}`;
        feedbackSection.prepend(feedbackItem);

        // Garder seulement les 10 derniers
        while (feedbackSection.children.length > 10) {
            feedbackSection.removeChild(feedbackSection.lastChild!);
        }
    }

    private checkAllPlayersReady(): void {
        this.updateLobbyStatus();
    }

    private updateLobbyStatus(): void {
        const startButton = document.getElementById('start-game-btn') as HTMLButtonElement;
        const statusText = document.getElementById('lobby-status');

        if (!startButton) return;

        const playerCount = this.players.size;
        const canStart = playerCount >= 1 && this.gameState === 'lobby';

        if (canStart) {
            startButton.disabled = false;
            if (statusText) {
                statusText.textContent = `✅ Prêt à démarrer avec ${playerCount} joueur${playerCount > 1 ? 's' : ''}`;
                statusText.style.color = 'var(--success-color)';
            }
        } else {
            startButton.disabled = true;
            if (statusText) {
                if (this.gameState !== 'lobby') {
                    statusText.textContent = '🎮 Partie en cours...';
                    statusText.style.color = 'var(--primary-color)';
                } else {
                    statusText.textContent = `❌ En attente de joueurs (${playerCount}/1 minimum)`;
                    statusText.style.color = '#9ca3af';
                }
            }
        }
    }

    private startGame(): void {
        if (this.players.size < 1) {
            this.log('warning', 'Impossible de démarrer : pas assez de joueurs');
            return;
        }

        this.gameState = 'playing';
        this.log('success', '🎮 PARTIE DÉMARRÉE !');
        this.log('info', `${this.players.size} joueur(s) en jeu`);

        this.updateLobbyStatus();

        // Envoyer un message à tous les controllers pour les informer
        if (this.airconsole) {
            this.players.forEach((player) => {
                this.airconsole.message(player.deviceId, {
                    type: 'game-started',
                    message: 'La partie commence !'
                });
            });
        }

        // Masquer le lobby
        const lobbySection = document.getElementById('lobby-section');
        if (lobbySection) {
            lobbySection.style.display = 'none';
        }

        // Ici vous pourrez plus tard charger votre premier mini-jeu
        this.log('info', '💡 Prêt à charger un mini-jeu...');
    }

    private updateRoomCode(code: string): void {
        const roomCodeElement = document.getElementById('room-code');
        if (roomCodeElement) {
            roomCodeElement.textContent = code;
        }
    }

    private updateStatus(message: string, connected: boolean): void {
        const statusElement = document.getElementById('connection-status');
        const statusText = document.getElementById('status-text');

        if (statusElement && statusText) {
            statusText.textContent = message;
            statusElement.className = 'status-indicator';
            if (connected) {
                statusElement.classList.add('connected');
            }
        }
    }

    private updatePlayersList(): void {
        const playersList = document.getElementById('players-list');
        const playerCount = document.getElementById('player-count');

        if (!playersList || !playerCount) return;

        // Mettre à jour le compteur
        playerCount.textContent = this.players.size.toString();

        // Vider la liste
        playersList.innerHTML = '';

        if (this.players.size === 0) {
            playersList.innerHTML = '<p class="no-players">En attente de joueurs...</p>';
            return;
        }

        // Afficher chaque joueur
        this.players.forEach((player) => {
            const playerCard = document.createElement('div');
            playerCard.className = 'player-card new-player';
            playerCard.innerHTML = `
                <div class="player-info">
                    <div class="player-avatar">${this.getPlayerInitials(player.nickname || '')}</div>
                    <div>
                        <div class="player-name">${player.nickname}</div>
                        <div class="player-device-id">Device ID: ${player.deviceId}</div>
                    </div>
                </div>
                <div class="player-status connected">Connecté</div>
            `;
            playersList.appendChild(playerCard);
        });
    }

    private getPlayerInitials(nickname: string): string {
        if (!nickname) return '?';
        const words = nickname.split(' ');
        if (words.length >= 2) {
            return (words[0][0] + words[1][0]).toUpperCase();
        }
        return nickname.substring(0, 2).toUpperCase();
    }

    private log(level: 'info' | 'success' | 'warning' | 'error', message: string): void {
        const entry: LogEntry = {
            timestamp: new Date(),
            level,
            message
        };

        this.logs.push(entry);

        // Afficher dans la console
        const prefix = `[EpiAirConsole ${entry.timestamp.toLocaleTimeString()}]`;
        switch (level) {
            case 'error':
                console.error(prefix, message);
                break;
            case 'warning':
                console.warn(prefix, message);
                break;
            case 'success':
            case 'info':
            default:
                console.log(prefix, message);
        }

        this.updateLogsDisplay();
    }

    private updateLogsDisplay(): void {
        const logsElement = document.getElementById('event-logs');
        if (!logsElement) return;

        // Garder seulement les 50 derniers logs
        const recentLogs = this.logs.slice(-50);

        logsElement.innerHTML = recentLogs.map(log => {
            const time = log.timestamp.toLocaleTimeString('fr-FR');
            return `<div class="log-entry ${log.level}">
                <span class="log-time">[${time}]</span>
                <span>${log.message}</span>
            </div>`;
        }).join('');

        // Auto-scroll vers le bas
        logsElement.scrollTop = logsElement.scrollHeight;
    }

    private activateDemoMode(): void {
        this.demoMode = true;
        this.log('info', '🎮 MODE DÉMO ACTIVÉ - Simulation d\'AirConsole');

        // Générer un faux code de salle
        const demoCode = 'DEMO-' + Math.random().toString(36).substring(2, 8).toUpperCase();
        this.updateRoomCode(demoCode);
        this.updateStatus('Mode Démo (Simulation)', true);

        this.log('info', 'Pour utiliser le vrai AirConsole :');
        this.log('info', '1. Assurez-vous d\'avoir une connexion Internet');
        this.log('info', '2. Utilisez l\'outil de développement AirConsole');
        this.log('info', '3. Ou déployez sur un serveur public avec HTTPS');

        // Ajouter des boutons de simulation dans l'interface
        this.addDemoControls();

        // Simuler une connexion après 2 secondes
        setTimeout(() => {
            this.simulatePlayerConnection(1, 'Joueur Demo 1');
        }, 2000);
    }

    private addDemoControls(): void {
        const controlsSection = document.createElement('section');
        controlsSection.className = 'demo-controls';
        controlsSection.innerHTML = `
            <h3>🎮 Contrôles de Démo</h3>
            <div style="display: flex; gap: 1rem; flex-wrap: wrap;">
                <button id="demo-add-player" class="demo-btn">➕ Ajouter un joueur</button>
                <button id="demo-remove-player" class="demo-btn">➖ Retirer un joueur</button>
                <button id="demo-real-mode" class="demo-btn primary">🔄 Essayer le mode réel</button>
            </div>
            <p style="margin-top: 0.5rem; color: #6b7280; font-size: 0.875rem;">
                Mode démo actif. Les joueurs sont simulés pour tester l'interface.
            </p>
        `;

        const mainContent = document.querySelector('.main-content');
        if (mainContent) {
            mainContent.insertBefore(controlsSection, mainContent.firstChild);
        }

        // Ajouter les styles pour les boutons
        const style = document.createElement('style');
        style.textContent = `
            .demo-controls {
                background: linear-gradient(135deg, #fef3c7, #fde68a);
                border: 2px solid #f59e0b;
            }
            .demo-btn {
                background: white;
                border: 2px solid #6366f1;
                border-radius: 8px;
                padding: 0.75rem 1.5rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s;
            }
            .demo-btn:hover {
                background: #6366f1;
                color: white;
                transform: translateY(-2px);
            }
            .demo-btn.primary {
                background: #6366f1;
                color: white;
            }
            .demo-btn.primary:hover {
                background: #4f46e5;
            }
        `;
        document.head.appendChild(style);

        // Gestionnaires d'événements
        document.getElementById('demo-add-player')?.addEventListener('click', () => {
            const deviceId = this.players.size + 1;
            const nickname = `Joueur Demo ${deviceId}`;
            this.simulatePlayerConnection(deviceId, nickname);
        });

        document.getElementById('demo-remove-player')?.addEventListener('click', () => {
            const lastPlayer = Array.from(this.players.keys()).pop();
            if (lastPlayer) {
                this.handleDisconnect(lastPlayer);
            }
        });

        document.getElementById('demo-real-mode')?.addEventListener('click', () => {
            this.log('info', 'Rechargement pour essayer le mode réel...');
            setTimeout(() => location.reload(), 500);
        });
    }

    private simulatePlayerConnection(deviceId: number, nickname: string): void {
        if (this.players.has(deviceId)) {
            this.log('warning', `Le joueur ${deviceId} est déjà connecté`);
            return;
        }

        const player: PlayerData = {
            deviceId,
            nickname,
            connected: true,
            connectedAt: new Date()
        };

        this.players.set(deviceId, player);
        this.log('success', `[SIMULATION] Joueur connecté: ${nickname} (deviceId: ${deviceId})`);

        console.log(`[DEMO] Appareil simulé connecté:`, {
            deviceId,
            nickname,
            état: 'connecté',
            timestamp: player.connectedAt.toISOString()
        });

        this.updatePlayersList();
    }

    // API publique
    public getPlayers(): PlayerData[] {
        return Array.from(this.players.values());
    }

    public getPlayerCount(): number {
        return this.players.size;
    }

    public isDemoMode(): boolean {
        return this.demoMode;
    }
}

// Initialiser l'application
const app = new EpiAirConsole();

// Exporter pour usage global (optionnel)
(window as any).epiAirConsole = app;
