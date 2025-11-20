// Screen App with State Machine Pattern (Socket.IO version)

// Game States
const GameState = {
  LOBBY: 0,
  PLAYING: 1,
  GAME_OVER: 2
};

/**
 * Reaction Speed Game
 */
class ReactionSpeedGame {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;

    this.players = new Map();
    this.roundState = 'waiting'; // waiting, countdown, ready, finished
    this.countdownValue = 3;
    this.reactionStartTime = 0;
    this.rounds = 3;
    this.currentRound = 0;
    this.playerStats = new Map(); // deviceId -> {totalTime, attempts}
  }

  addPlayer(deviceId, nickname, color) {
    this.players.set(deviceId, {
      deviceId,
      nickname,
      color,
      reactionTime: null,
      finished: false
    });
    this.playerStats.set(deviceId, { totalTime: 0, attempts: 0 });
  }

  start() {
    this.running = true;
    this.startNewRound();
  }

  stop() {
    this.running = false;
  }

  startNewRound() {
    this.currentRound++;
    console.log(`[ReactionSpeed] Round ${this.currentRound}/${this.rounds}`);

    // Reset player stats for this round
    this.players.forEach(player => {
      player.reactionTime = null;
      player.finished = false;
    });

    // Start countdown
    this.roundState = 'countdown';
    this.countdownValue = 3;
    this.runCountdown();
  }

  runCountdown() {
    if (this.countdownValue > 0) {
      this.draw();
      setTimeout(() => {
        this.countdownValue--;
        this.runCountdown();
      }, 1000);
    } else {
      // Wait random time before showing signal
      this.roundState = 'waiting';
      this.draw();

      const randomDelay = 1000 + Math.random() * 3000;
      setTimeout(() => {
        this.showReactionSignal();
      }, randomDelay);
    }
  }

  showReactionSignal() {
    this.roundState = 'ready';
    this.reactionStartTime = Date.now();
    this.draw();
  }

  handleInput(deviceId, input, data) {
    if (input === 'action' && data.button === 'A' && data.pressed && this.roundState === 'ready') {
      const player = this.players.get(deviceId);
      if (player && !player.finished) {
        const reactionTime = Date.now() - this.reactionStartTime;
        player.reactionTime = reactionTime;
        player.finished = true;

        const stats = this.playerStats.get(deviceId);
        stats.totalTime += reactionTime;
        stats.attempts++;

        this.draw();

        // Check if all finished
        const allFinished = Array.from(this.players.values()).every(p => p.finished);
        if (allFinished) {
          setTimeout(() => this.finishRound(), 1000);
        }
      }
    }
  }

  finishRound() {
    this.roundState = 'finished';
    this.draw();

    if (this.currentRound >= this.rounds) {
      setTimeout(() => this.endGameWithResults(), 3000);
    } else {
      setTimeout(() => this.startNewRound(), 3000);
    }
  }

  endGameWithResults() {
    // Calculate average times and convert to scores
    const results = [];
    this.playerStats.forEach((stats, deviceId) => {
      const player = this.players.get(deviceId);
      if (player) {
        const avgTime = stats.attempts > 0 ? stats.totalTime / stats.attempts : 999999;
        // Convert time to score: lower time = higher score
        // Best possible time ~100ms = 1000 points, worst time >1000ms = 0 points
        const score = Math.max(0, Math.floor(1000 - avgTime));

        results.push({
          deviceId,
          nickname: player.nickname,
          avgTime: avgTime,
          score: score
        });
      }
    });

    results.sort((a, b) => b.score - a.score);

    this.onGameOver({
      winner: results[0]?.deviceId,
      results: results
    });
  }

  draw() {
    // Clear canvas
    this.ctx.fillStyle = '#1f2937';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Title
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 32px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('⚡ Reaction Speed ⚡', this.canvas.width / 2, 50);

    // Round info
    this.ctx.font = '20px Arial';
    this.ctx.fillText(`Round ${this.currentRound}/${this.rounds}`, this.canvas.width / 2, 90);

    switch (this.roundState) {
      case 'countdown':
        this.drawCountdown();
        break;
      case 'waiting':
        this.drawWaiting();
        break;
      case 'ready':
        this.drawReady();
        break;
      case 'finished':
        this.drawResults();
        break;
    }
  }

  drawCountdown() {
    this.ctx.fillStyle = '#fbbf24';
    this.ctx.font = 'bold 120px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(this.countdownValue.toString(), this.canvas.width / 2, this.canvas.height / 2);

    this.ctx.font = '24px Arial';
    this.ctx.fillStyle = '#9ca3af';
    this.ctx.fillText('Préparez-vous...', this.canvas.width / 2, this.canvas.height / 2 + 60);
  }

  drawWaiting() {
    this.ctx.fillStyle = '#6366f1';
    this.ctx.font = 'bold 48px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('Attendez...', this.canvas.width / 2, this.canvas.height / 2);

    const dots = '.'.repeat((Math.floor(Date.now() / 500) % 4));
    this.ctx.fillText(dots, this.canvas.width / 2, this.canvas.height / 2 + 60);
  }

  drawReady() {
    // Green background
    this.ctx.fillStyle = '#10b981';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 72px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('APPUYEZ!', this.canvas.width / 2, this.canvas.height / 2);

    // Show who finished
    let y = this.canvas.height / 2 + 80;
    this.ctx.font = '20px Arial';
    this.players.forEach(player => {
      if (player.finished && player.reactionTime !== null) {
        this.ctx.fillText(`${player.nickname}: ${player.reactionTime}ms ✓`, this.canvas.width / 2, y);
        y += 30;
      }
    });
  }

  drawResults() {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 28px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('Résultats:', this.canvas.width / 2, 150);

    const sortedPlayers = Array.from(this.players.values())
      .filter(p => p.reactionTime !== null)
      .sort((a, b) => a.reactionTime - b.reactionTime);

    let y = 200;
    sortedPlayers.forEach((player, index) => {
      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
      this.ctx.font = '24px Arial';
      this.ctx.fillStyle = index === 0 ? '#fbbf24' : '#ffffff';
      this.ctx.fillText(
        `${medal} ${player.nickname}: ${player.reactionTime}ms`,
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
}

/**
 * Bomberman Game
 */
class BombermanGame {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;

    this.gridSize = 13;
    this.cellSize = Math.min(40, Math.floor(this.canvas.width / this.gridSize));
    this.players = new Map();
    this.grid = [];
    this.bombs = [];
    this.explosions = [];
    this.playerColors = ['#ef4444', '#3b82f6', '#10b981', '#fbbf24'];
    this.bombTimer = 3000;
    this.explosionDuration = 500;
    this.explosionRange = 2;

    this.initializeGrid();
  }

  initializeGrid() {
    this.grid = Array(this.gridSize).fill(0).map(() => Array(this.gridSize).fill(0));

    // Borders and walls
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        if (x === 0 || y === 0 || x === this.gridSize - 1 || y === this.gridSize - 1) {
          this.grid[y][x] = 1; // Indestructible wall
        } else if (x % 2 === 0 && y % 2 === 0) {
          this.grid[y][x] = 1;
        }
      }
    }

    // Random destructible walls
    for (let y = 1; y < this.gridSize - 1; y++) {
      for (let x = 1; x < this.gridSize - 1; x++) {
        const isStartPosition = (
          (x === 1 && y === 1) || (x === this.gridSize - 2 && y === 1) ||
          (x === 1 && y === this.gridSize - 2) || (x === this.gridSize - 2 && y === this.gridSize - 2) ||
          (x === 2 && y === 1) || (x === 1 && y === 2) ||
          (x === this.gridSize - 3 && y === 1) || (x === this.gridSize - 2 && y === 2) ||
          (x === 2 && y === this.gridSize - 2) || (x === 1 && y === this.gridSize - 3) ||
          (x === this.gridSize - 3 && y === this.gridSize - 2) || (x === this.gridSize - 2 && y === this.gridSize - 3)
        );

        if (this.grid[y][x] === 0 && !isStartPosition && Math.random() < 0.4) {
          this.grid[y][x] = 2; // Destructible wall
        }
      }
    }
  }

  addPlayer(deviceId, nickname, color) {
    const startPositions = [
      { x: 1, y: 1 },
      { x: this.gridSize - 2, y: 1 },
      { x: 1, y: this.gridSize - 2 },
      { x: this.gridSize - 2, y: this.gridSize - 2 }
    ];

    const numPlayers = this.players.size;
    const startPos = startPositions[numPlayers % startPositions.length];

    this.players.set(deviceId, {
      deviceId,
      nickname,
      color,
      x: startPos.x,
      y: startPos.y,
      alive: true,
      bombsPlaced: 0,
      maxBombs: 1,
      kills: 0
    });
  }

  start() {
    this.running = true;
    this.lastUpdate = Date.now();
    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  handleInput(deviceId, input, data) {
    const player = this.players.get(deviceId);
    if (!player || !player.alive) return;

    if (input === 'dpad' && data.pressed) {
      this.movePlayer(player, data.direction);
    } else if (input === 'action' && data.button === 'A' && data.pressed) {
      this.placeBomb(player);
    }
  }

  movePlayer(player, direction) {
    const newPos = { x: player.x, y: player.y };

    switch (direction) {
      case 'up': newPos.y--; break;
      case 'down': newPos.y++; break;
      case 'left': newPos.x--; break;
      case 'right': newPos.x++; break;
    }

    if (this.isValidPosition(newPos)) {
      player.x = newPos.x;
      player.y = newPos.y;
    }
  }

  isValidPosition(pos) {
    if (pos.x < 0 || pos.y < 0 || pos.x >= this.gridSize || pos.y >= this.gridSize) {
      return false;
    }

    if (this.grid[pos.y][pos.x] !== 0) {
      return false;
    }

    if (this.bombs.some(b => b.x === pos.x && b.y === pos.y)) {
      return false;
    }

    return true;
  }

  placeBomb(player) {
    if (player.bombsPlaced >= player.maxBombs) return;

    const bombExists = this.bombs.some(b => b.x === player.x && b.y === player.y);
    if (bombExists) return;

    this.bombs.push({
      x: player.x,
      y: player.y,
      timer: this.bombTimer,
      placedBy: player.deviceId,
      exploded: false
    });

    player.bombsPlaced++;
  }

  explodeBomb(bomb) {
    const player = this.players.get(bomb.placedBy);
    if (player) {
      player.bombsPlaced--;
    }

    const explosionPositions = [{ x: bomb.x, y: bomb.y }];

    // Explosion in 4 directions
    const directions = [
      { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
      { dx: -1, dy: 0 }, { dx: 1, dy: 0 }
    ];

    directions.forEach(dir => {
      for (let i = 1; i <= this.explosionRange; i++) {
        const pos = {
          x: bomb.x + dir.dx * i,
          y: bomb.y + dir.dy * i
        };

        if (pos.x < 0 || pos.y < 0 || pos.x >= this.gridSize || pos.y >= this.gridSize) {
          break;
        }

        if (this.grid[pos.y][pos.x] === 1) {
          break;
        }

        explosionPositions.push(pos);

        if (this.grid[pos.y][pos.x] === 2) {
          this.grid[pos.y][pos.x] = 0;
          break;
        }
      }
    });

    this.explosions.push({
      positions: explosionPositions,
      timer: this.explosionDuration
    });

    // Check hit players
    this.players.forEach(p => {
      if (p.alive && explosionPositions.some(pos => pos.x === p.x && pos.y === p.y)) {
        p.alive = false;
        if (player && player !== p) {
          player.kills++;
        }
      }
    });

    // Chain reaction
    this.bombs.forEach(otherBomb => {
      if (!otherBomb.exploded && explosionPositions.some(pos => pos.x === otherBomb.x && pos.y === otherBomb.y)) {
        otherBomb.timer = 0;
      }
    });
  }

  update(delta) {
    // Update bombs
    this.bombs.forEach(bomb => {
      bomb.timer -= delta;
      if (bomb.timer <= 0 && !bomb.exploded) {
        this.explodeBomb(bomb);
        bomb.exploded = true;
      }
    });

    this.bombs = this.bombs.filter(b => !b.exploded);

    // Update explosions
    this.explosions.forEach(explosion => {
      explosion.timer -= delta;
    });
    this.explosions = this.explosions.filter(e => e.timer > 0);

    // Check game end
    const alivePlayers = Array.from(this.players.values()).filter(p => p.alive);
    if (alivePlayers.length <= 1) {
      setTimeout(() => {
        this.onGameOver({
          winner: alivePlayers[0]?.deviceId,
          results: Array.from(this.players.values()).map(p => ({
            deviceId: p.deviceId,
            nickname: p.nickname,
            alive: p.alive,
            kills: p.kills,
            score: (p.alive ? 100 : 0) + p.kills * 50
          })).sort((a, b) => b.score - a.score)
        });
      }, 1000);
    }
  }

  draw() {
    // Clear canvas
    this.ctx.fillStyle = '#1f2937';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Title
    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 24px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('💣 Bomberman 💣', this.canvas.width / 2, 30);

    const offsetY = 60;

    // Draw grid
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        const cellX = x * this.cellSize;
        const cellY = y * this.cellSize + offsetY;

        this.ctx.fillStyle = (x + y) % 2 === 0 ? '#374151' : '#4b5563';
        this.ctx.fillRect(cellX, cellY, this.cellSize, this.cellSize);

        if (this.grid[y][x] === 1) {
          this.ctx.fillStyle = '#1f2937';
          this.ctx.fillRect(cellX, cellY, this.cellSize, this.cellSize);
        } else if (this.grid[y][x] === 2) {
          this.ctx.fillStyle = '#78716c';
          this.ctx.fillRect(cellX + 2, cellY + 2, this.cellSize - 4, this.cellSize - 4);
        }
      }
    }

    // Draw explosions
    this.explosions.forEach(explosion => {
      explosion.positions.forEach(pos => {
        this.ctx.fillStyle = `rgba(251, 191, 36, ${explosion.timer / this.explosionDuration})`;
        this.ctx.fillRect(
          pos.x * this.cellSize,
          pos.y * this.cellSize + offsetY,
          this.cellSize,
          this.cellSize
        );
      });
    });

    // Draw bombs
    this.bombs.forEach(bomb => {
      const x = bomb.x * this.cellSize + this.cellSize / 2;
      const y = bomb.y * this.cellSize + this.cellSize / 2 + offsetY;
      const pulseScale = 0.8 + 0.2 * Math.sin(Date.now() / 100);

      this.ctx.fillStyle = '#1f2937';
      this.ctx.beginPath();
      this.ctx.arc(x, y, 12 * pulseScale, 0, Math.PI * 2);
      this.ctx.fill();
    });

    // Draw players
    this.players.forEach(player => {
      if (player.alive) {
        const x = player.x * this.cellSize + this.cellSize / 2;
        const y = player.y * this.cellSize + this.cellSize / 2 + offsetY;

        this.ctx.fillStyle = player.color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, 10, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
      }
    });

    // Player status
    this.ctx.font = '14px Arial';
    this.ctx.textAlign = 'left';
    let infoX = 10;
    this.players.forEach(player => {
      this.ctx.fillStyle = player.color;
      this.ctx.fillText(
        `${player.nickname}: ${player.alive ? '✓' : '✗'}`,
        infoX,
        this.canvas.height - 10
      );
      infoX += 150;
    });
  }

  gameLoop() {
    if (!this.running) return;

    const now = Date.now();
    const delta = now - this.lastUpdate;
    this.lastUpdate = now;

    this.update(delta);
    this.draw();

    requestAnimationFrame(() => this.gameLoop());
  }
}

/**
 * Space Invaders Game
 */
class SpaceInvadersGame {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;

    // Game state
    this.score = 0;
    this.lives = 3;
    this.players = new Map();

    // Aliens
    this.aliens = [];
    this.alienRows = 4;
    this.alienCols = 8;
    this.alienSize = 30;
    this.alienSpeed = 1;
    this.alienDirection = 1;
    this.alienMoveDown = false;

    // Bullets
    this.bullets = [];
    this.bulletSpeed = 5;

    this.init();
  }

  init() {
    // Create aliens
    for (let row = 0; row < this.alienRows; row++) {
      for (let col = 0; col < this.alienCols; col++) {
        this.aliens.push({
          x: col * (this.alienSize + 20) + 100,
          y: row * (this.alienSize + 15) + 50,
          width: this.alienSize,
          height: this.alienSize,
          alive: true
        });
      }
    }
  }

  addPlayer(deviceId, nickname, color) {
    const playerWidth = 40;
    const playerHeight = 30;
    const numPlayers = this.players.size;

    // Space players evenly at bottom
    const spacing = this.canvas.width / (4 + 1);
    const x = spacing * (numPlayers + 1) - playerWidth / 2;

    this.players.set(deviceId, {
      deviceId,
      nickname,
      color,
      x,
      y: this.canvas.height - 60,
      width: playerWidth,
      height: playerHeight,
      moving: 0, // -1 left, 0 stop, 1 right
      speed: 5
    });
  }

  start() {
    this.running = true;
    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  handleInput(deviceId, input, data) {
    const player = this.players.get(deviceId);
    if (!player) return;

    if (input === 'dpad') {
      if (data.direction === 'left') {
        player.moving = data.pressed ? -1 : 0;
      } else if (data.direction === 'right') {
        player.moving = data.pressed ? 1 : 0;
      }
    } else if (input === 'action' && data.button === 'A' && data.pressed) {
      this.shoot(player);
    }
  }

  shoot(player) {
    this.bullets.push({
      x: player.x + player.width / 2 - 2,
      y: player.y,
      width: 4,
      height: 10,
      speed: this.bulletSpeed,
      playerId: player.deviceId
    });
  }

  update() {
    // Update players
    this.players.forEach(player => {
      if (player.moving !== 0) {
        player.x += player.moving * player.speed;
        // Keep in bounds
        player.x = Math.max(0, Math.min(this.canvas.width - player.width, player.x));
      }
    });

    // Update bullets
    this.bullets = this.bullets.filter(bullet => {
      bullet.y -= bullet.speed;

      // Remove if off screen
      if (bullet.y < 0) return false;

      // Check collision with aliens
      for (let alien of this.aliens) {
        if (alien.alive && this.checkCollision(bullet, alien)) {
          alien.alive = false;
          this.score += 10;
          document.getElementById('game-score').textContent = this.score;
          return false; // Remove bullet
        }
      }

      return true;
    });

    // Update aliens
    let moveDown = false;
    let changeDirection = false;

    this.aliens.forEach(alien => {
      if (!alien.alive) return;

      alien.x += this.alienSpeed * this.alienDirection;

      // Check boundaries
      if (alien.x <= 0 || alien.x + alien.width >= this.canvas.width) {
        changeDirection = true;
        moveDown = true;
      }
    });

    if (changeDirection) {
      this.alienDirection *= -1;
      if (moveDown) {
        this.aliens.forEach(alien => {
          if (alien.alive) alien.y += 20;
        });
      }
    }

    // Check if aliens reached bottom
    const aliveAliens = this.aliens.filter(a => a.alive);
    if (aliveAliens.length === 0) {
      this.win();
    } else if (aliveAliens.some(a => a.y + a.height >= this.canvas.height - 80)) {
      this.lose();
    }
  }

  checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
  }

  draw() {
    // Clear canvas
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw aliens
    this.ctx.fillStyle = '#0f0';
    this.aliens.forEach(alien => {
      if (alien.alive) {
        this.ctx.fillRect(alien.x, alien.y, alien.width, alien.height);
        // Draw alien face
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(alien.x + 8, alien.y + 8, 6, 6);
        this.ctx.fillRect(alien.x + 16, alien.y + 8, 6, 6);
        this.ctx.fillStyle = '#0f0';
      }
    });

    // Draw players
    this.players.forEach(player => {
      this.ctx.fillStyle = player.color;
      this.ctx.fillRect(player.x, player.y, player.width, player.height);
      // Draw player turret
      this.ctx.fillRect(player.x + player.width / 2 - 3, player.y - 5, 6, 5);

      // Draw player name
      this.ctx.fillStyle = '#fff';
      this.ctx.font = '12px Arial';
      this.ctx.textAlign = 'center';
      this.ctx.fillText(player.nickname, player.x + player.width / 2, player.y + player.height + 15);
    });

    // Draw bullets
    this.ctx.fillStyle = '#ff0';
    this.bullets.forEach(bullet => {
      this.ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
    });
  }

  gameLoop() {
    if (!this.running) return;

    this.update();
    this.draw();

    requestAnimationFrame(() => this.gameLoop());
  }

  win() {
    this.stop();
    this.onGameOver({ winner: 'all', score: this.score });
  }

  lose() {
    this.stop();
    this.onGameOver({ winner: null, score: this.score });
  }
}

const STATE_NAMES = {
  [GameState.LOBBY]: 'Lobby',
  [GameState.PLAYING]: 'En jeu',
  [GameState.GAME_OVER]: 'Terminé'
};

const GAME_CONFIG = {
  MIN_PLAYERS: 1,
  MAX_PLAYERS: 4
};

class ScreenApp {
  constructor() {
    this.socket = null;
    this.roomCode = null;
    this.players = new Map();
    this.currentState = GameState.LOBBY;
    this.selectedGame = null;
    this.currentGame = null; // Active game instance

    // Game catalog
    this.games = [
      {
        id: 'reaction-speed',
        title: 'Reaction Speed',
        icon: '⚡',
        players: '1-4 joueurs',
        status: 'available'
      },
      {
        id: 'bomberman',
        title: 'Bomberman',
        icon: '💣',
        players: '2-4 joueurs',
        status: 'available'
      },
      {
        id: 'space-invaders',
        title: 'Space Invaders',
        icon: '👾',
        players: '1-4 joueurs',
        status: 'available'
      },
      {
        id: 'pong',
        title: 'Pong',
        icon: '🏓',
        players: '2 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'puissance4',
        title: 'Puissance 4',
        icon: '🔴',
        players: '2 joueurs',
        status: 'coming-soon'
      },
      {
        id: 'racing',
        title: 'Course',
        icon: '🏎️',
        players: '2-4 joueurs',
        status: 'coming-soon'
      }
    ];

    // Player positions in catalog (grid index)
    this.playerPositions = new Map();

    // State machine transitions
    this.transitions = {
      [GameState.LOBBY]: {
        entryAction: () => this.enterLobby(),
        exitAction: () => this.exitLobby()
      },
      [GameState.PLAYING]: {
        entryAction: () => this.enterGame(),
        exitAction: () => this.exitGame()
      },
      [GameState.GAME_OVER]: {
        entryAction: () => this.enterGameOver()
      }
    };

    this.init();
  }

  init() {
    this.log('Initialisation du Screen...');
    this.updateStatus('Connexion au serveur...');

    // Connect to Socket.IO server
    this.socket = io();

    this.setupSocketHandlers();
    this.joinAsScreen();
  }

  setupSocketHandlers() {
    this.socket.on('connect', () => {
      this.log('✅ Connecté au serveur');
    });

    this.socket.on('disconnect', () => {
      this.log('❌ Déconnecté du serveur');
      this.updateStatus('❌ Déconnecté - Reconnexion...');
    });

    // Player events
    this.socket.on('player:connected', (playerData) => {
      this.onPlayerConnect(playerData);
    });

    this.socket.on('player:disconnected', (deviceId) => {
      this.onPlayerDisconnect(deviceId);
    });

    this.socket.on('player:ready', ({ deviceId, ready }) => {
      this.handlePlayerReady(deviceId, ready);
    });

    // Messages from controllers
    this.socket.on('controller:message', ({ from, playerData, data }) => {
      this.handleMessage(from, playerData, data);
    });
  }

  joinAsScreen() {
    this.socket.emit('screen:join', (response) => {
      if (response.error) {
        this.log(`❌ Erreur: ${response.error}`);
        this.updateStatus(`❌ ${response.error}`);
        return;
      }

      this.roomCode = response.roomCode;
      this.log(`✅ Room créée: ${this.roomCode}`);

      // Show room code
      document.getElementById('code-display').textContent = this.roomCode;
      document.getElementById('room-code').style.display = 'block';

      // Start in lobby
      this.transitionToState(GameState.LOBBY);

      // Add already connected controllers
      if (response.controllers) {
        response.controllers.forEach(player => this.onPlayerConnect(player));
      }
    });
  }

  /**
   * State Machine: Transition to new state
   */
  transitionToState(newState) {
    if (this.currentState === newState) return;

    this.log(`État: ${STATE_NAMES[this.currentState]} → ${STATE_NAMES[newState]}`);

    // Exit current state
    if (this.transitions[this.currentState].exitAction) {
      this.transitions[this.currentState].exitAction();
    }

    // Update state
    this.currentState = newState;

    // Enter new state
    this.transitions[newState].entryAction();

    // Sync state to server
    this.socket.emit('screen:state', newState);
  }

  /**
   * LOBBY State: Entry
   */
  enterLobby() {
    this.log('Entrée dans le LOBBY');
    this.updateStatus('🎮 En attente de joueurs - Naviguez dans le catalogue');

    // Show lobby UI
    this.showLobbyUI();
    this.renderGameCatalog();
    this.updatePlayersList();
    this.updateLeaderboard();
    this.setupStartButton();

    // Send state update to all controllers
    this.broadcast({
      type: 'state_update',
      gameState: GameState.LOBBY
    });
  }

  exitLobby() {
    this.log('Sortie du LOBBY');
  }

  /**
   * PLAYING State: Entry
   */
  enterGame() {
    this.log('Démarrage du jeu');
    this.updateStatus(`🎮 Jeu en cours (${this.players.size} joueurs)`);

    // Show game UI
    this.showGameUI();

    // Update game title
    if (this.selectedGame) {
      document.getElementById('game-title').textContent = `${this.selectedGame.icon} ${this.selectedGame.title}`;
    }

    // Initialize game based on selected game
    if (this.selectedGame) {
      switch (this.selectedGame.id) {
        case 'reaction-speed':
          this.startReactionSpeed();
          break;
        case 'bomberman':
          this.startBomberman();
          break;
        case 'space-invaders':
          this.startSpaceInvaders();
          break;
        default:
          this.log(`⚠️ Jeu ${this.selectedGame.id} non implémenté`);
      }
    }

    // Notify controllers
    this.broadcast({ type: 'game_started' });
  }

  startReactionSpeed() {
    const canvas = document.getElementById('game-canvas');
    this.currentGame = new ReactionSpeedGame(canvas, (result) => {
      this.handleGameOver(result);
    });

    // Add all players to game
    this.players.forEach(player => {
      this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
    });

    // Start game
    this.currentGame.start();
    this.log('⚡ Reaction Speed démarré!');
  }

  startBomberman() {
    const canvas = document.getElementById('game-canvas');
    this.currentGame = new BombermanGame(canvas, (result) => {
      this.handleGameOver(result);
    });

    // Add all players to game
    this.players.forEach(player => {
      this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
    });

    // Start game
    this.currentGame.start();
    this.log('💣 Bomberman démarré!');
  }

  startSpaceInvaders() {
    const canvas = document.getElementById('game-canvas');
    this.currentGame = new SpaceInvadersGame(canvas, (result) => {
      this.handleGameOver(result);
    });

    // Add all players to game
    this.players.forEach(player => {
      this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
    });

    // Start game
    this.currentGame.start();
    this.log('👾 Space Invaders démarré!');
  }

  exitGame() {
    this.log('Fin du jeu');
  }

  /**
   * GAME_OVER State: Entry
   */
  enterGameOver() {
    this.log('Game Over');
    this.updateStatus('🏁 Partie terminée');
    this.showGameOverUI();
  }

  /**
   * Player Management: Connect
   */
  onPlayerConnect(playerData) {
    // Add persistent score if not exists
    if (!playerData.totalScore) {
      playerData.totalScore = 0;
      playerData.gamesPlayed = 0;
      playerData.wins = 0;
    }

    this.players.set(playerData.deviceId, playerData);
    this.log(`✅ ${playerData.nickname} connecté (${playerData.deviceId})`);

    // Initialize player position in catalog (start at index 0)
    this.playerPositions.set(playerData.deviceId, 0);

    this.updatePlayersList();
    this.updateGameCatalogCursors();
    this.updateLeaderboard();
    this.checkStartGame();
    this.sendPlayerListToAll();
  }

  /**
   * Player Management: Disconnect
   */
  onPlayerDisconnect(deviceId) {
    const player = this.players.get(deviceId);
    if (!player) return;

    this.log(`❌ ${player.nickname} déconnecté`);
    this.players.delete(deviceId);
    this.playerPositions.delete(deviceId);

    // If in game and someone leaves, return to lobby
    if (this.currentState === GameState.PLAYING) {
      this.log('Joueur parti pendant le jeu - retour au lobby');
      this.transitionToState(GameState.LOBBY);
    }

    this.updatePlayersList();
    this.updateGameCatalogCursors();
    this.checkStartGame();
    this.sendPlayerListToAll();
  }

  /**
   * Message Handler
   */
  handleMessage(from, playerData, data) {
    this.log(`📥 Message de ${playerData.nickname}: ${JSON.stringify(data)}`);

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
          this.log(`🎮 ${playerData.nickname} bouge: ${data.direction}`);
          // TODO: Implement game logic
        }
        break;

      case 'action':
        if (this.currentState === GameState.PLAYING) {
          this.log(`🎯 ${playerData.nickname} action: ${data.action}`);
          // TODO: Implement game logic
        }
        break;

      case 'gamepad':
        if (this.currentState === GameState.PLAYING) {
          this.handleGamepadInput(playerData, data);
        } else if (this.currentState === GameState.LOBBY) {
          this.handleLobbyNavigation(playerData, data);
        } else if (this.currentState === GameState.GAME_OVER) {
          this.handleGameOverNavigation(playerData, data);
        }
        break;

      default:
        this.log(`⚠️ Type de message inconnu: ${data.type}`);
    }
  }

  /**
   * Handle Gamepad Input
   */
  handleGamepadInput(playerData, data) {
    // Send input to current game
    if (this.currentGame && this.currentGame.handleInput) {
      this.currentGame.handleInput(playerData.deviceId, data.input, data);
    }
  }

  /**
   * Handle Game Over
   */
  handleGameOver(result) {
    this.log(`Game Over!`);

    // Update player scores
    if (result.results && Array.isArray(result.results)) {
      result.results.forEach(playerResult => {
        const player = this.players.get(playerResult.deviceId);
        if (player) {
          player.totalScore += playerResult.score || 0;
          player.gamesPlayed = (player.gamesPlayed || 0) + 1;
          if (playerResult.deviceId === result.winner) {
            player.wins = (player.wins || 0) + 1;
          }
        }
      });
    } else if (result.score) {
      // Fallback for old format
      this.players.forEach(player => {
        player.totalScore += Math.floor(result.score / this.players.size);
        player.gamesPlayed = (player.gamesPlayed || 0) + 1;
      });
    }

    // Stop current game
    if (this.currentGame) {
      this.currentGame.stop();
      this.currentGame = null;
    }

    // Show game over UI with results and options
    this.showGameOverWithOptions(result);
  }

  /**
   * Show Game Over UI with options
   */
  showGameOverWithOptions(result) {
    this.transitionToState(GameState.GAME_OVER);

    // Initialize button selection state
    this.gameOverSelectedButton = 0; // 0 = replay, 1 = lobby
    this.gameOverButtonCount = 2;

    const gameOverContent = document.querySelector('.game-over-content');
    if (!gameOverContent) return;

    let html = '<h2>🏁 Partie terminée!</h2>';

    // Display results
    if (result.results && Array.isArray(result.results)) {
      html += '<div style="margin: 2rem 0;">';
      html += '<h3>Résultats de la partie</h3>';
      result.results.forEach((playerResult, index) => {
        const player = this.players.get(playerResult.deviceId);
        if (player) {
          const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
          const isWinner = playerResult.deviceId === result.winner;
          html += `<p style="font-size: 1.2rem; margin: 0.5rem 0; ${isWinner ? 'color: #fbbf24; font-weight: bold;' : ''}">
            ${medal} ${player.nickname}: ${playerResult.score || 0} points
            ${isWinner ? ' 👑' : ''}
          </p>`;
        }
      });
      html += '</div>';
    }

    // Add instruction text
    html += '<p style="margin: 1.5rem 0; opacity: 0.9; font-size: 0.9rem;">Utilisez les flèches ← → et le bouton A pour choisir</p>';

    // Add buttons
    html += `
      <div style="display: flex; gap: 1rem; justify-content: center; margin-top: 2rem;" id="game-over-buttons">
        <button id="replay-btn" class="game-over-btn" data-index="0" style="
          background: #10b981;
          color: white;
          border: 3px solid transparent;
          padding: 1rem 2rem;
          font-size: 1.2rem;
          font-weight: bold;
          border-radius: 12px;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
          transition: all 0.2s;
        ">🔄 Rejouer</button>
        <button id="lobby-btn" class="game-over-btn" data-index="1" style="
          background: #6366f1;
          color: white;
          border: 3px solid transparent;
          padding: 1rem 2rem;
          font-size: 1.2rem;
          font-weight: bold;
          border-radius: 12px;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
          transition: all 0.2s;
        ">📚 Changer de jeu</button>
      </div>
    `;

    gameOverContent.innerHTML = html;

    // Add event listeners for mouse click
    setTimeout(() => {
      document.getElementById('replay-btn')?.addEventListener('click', () => {
        this.replayGame();
      });

      document.getElementById('lobby-btn')?.addEventListener('click', () => {
        this.transitionToState(GameState.LOBBY);
      });

      // Highlight first button
      this.updateGameOverButtonSelection();
    }, 100);

    // Broadcast to controllers that they should send inputs for button selection
    this.broadcast({
      type: 'game_over_menu',
      message: 'Utilisez les flèches et le bouton A'
    });
  }

  /**
   * Update visual selection of Game Over buttons
   */
  updateGameOverButtonSelection() {
    const buttons = document.querySelectorAll('.game-over-btn');
    buttons.forEach((btn, index) => {
      if (index === this.gameOverSelectedButton) {
        btn.style.borderColor = '#fbbf24';
        btn.style.transform = 'scale(1.1)';
        btn.style.boxShadow = '0 0 20px rgba(251, 191, 36, 0.5)';
      } else {
        btn.style.borderColor = 'transparent';
        btn.style.transform = 'scale(1)';
        btn.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
      }
    });
  }

  /**
   * Handle Game Over menu navigation
   */
  handleGameOverNavigation(playerData, data) {
    // Handle D-pad for navigation
    if (data.input === 'dpad' && data.pressed) {
      if (data.direction === 'left') {
        this.gameOverSelectedButton = Math.max(0, this.gameOverSelectedButton - 1);
        this.updateGameOverButtonSelection();
        this.sendTo(playerData.deviceId, { type: 'vibrate', duration: 20 });
      } else if (data.direction === 'right') {
        this.gameOverSelectedButton = Math.min(this.gameOverButtonCount - 1, this.gameOverSelectedButton + 1);
        this.updateGameOverButtonSelection();
        this.sendTo(playerData.deviceId, { type: 'vibrate', duration: 20 });
      }
    }

    // Handle button A to confirm selection
    else if (data.input === 'action' && data.button === 'A' && data.pressed) {
      this.sendTo(playerData.deviceId, { type: 'vibrate', duration: 100 });

      if (this.gameOverSelectedButton === 0) {
        this.log(`🔄 ${playerData.nickname} a choisi de rejouer`);
        this.replayGame();
      } else if (this.gameOverSelectedButton === 1) {
        this.log(`📚 ${playerData.nickname} a choisi de retourner au lobby`);
        this.transitionToState(GameState.LOBBY);
      }
    }
  }

  /**
   * Replay the same game
   */
  replayGame() {
    this.log(`🔄 Relancement de ${this.selectedGame.title}`);
    this.transitionToState(GameState.PLAYING);
  }

  /**
   * Game Logic: Player Ready
   */
  handlePlayerReady(deviceId, ready) {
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
  handleStartGame() {
    if (this.players.size < GAME_CONFIG.MIN_PLAYERS) {
      this.log(`⚠️ Pas assez de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`);
      return;
    }

    if (!this.selectedGame) {
      this.log(`⚠️ Aucun jeu sélectionné`);
      return;
    }

    if (this.selectedGame.status !== 'available') {
      this.log(`⚠️ ${this.selectedGame.title} n'est pas encore disponible`);
      return;
    }

    this.log(`🎮 Démarrage de ${this.selectedGame.title} avec ${this.players.size} joueurs`);
    this.transitionToState(GameState.PLAYING);
  }

  /**
   * Setup Start Button
   */
  setupStartButton() {
    const startBtn = document.getElementById('start-btn');
    if (!startBtn) return;

    // Remove old listeners
    const newBtn = startBtn.cloneNode(true);
    startBtn.parentNode.replaceChild(newBtn, startBtn);

    // Add new listener
    newBtn.addEventListener('click', () => {
      this.handleStartGame();
    });
  }

  /**
   * Communication: Broadcast to all controllers
   */
  broadcast(message) {
    this.socket.emit('screen:message', { to: 'all', data: message });
  }

  /**
   * Communication: Send to specific controller
   */
  sendTo(deviceId, message) {
    this.socket.emit('screen:message', { to: deviceId, data: message });
  }

  /**
   * Send player list to all controllers
   */
  sendPlayerListToAll() {
    const playerList = Array.from(this.players.values());
    this.broadcast({
      type: 'player_list',
      players: playerList
    });
  }

  /**
   * UI: Show Lobby
   */
  showLobbyUI() {
    document.body.setAttribute('data-state', 'lobby');
    this.log('UI: Lobby affiché');
  }

  /**
   * UI: Show Game
   */
  showGameUI() {
    document.body.setAttribute('data-state', 'playing');
    this.log('UI: Game affiché');
  }

  /**
   * UI: Show Game Over
   */
  showGameOverUI() {
    document.body.setAttribute('data-state', 'game-over');
    this.log('UI: Game Over affiché');
  }

  /**
   * UI: Update players list
   */
  updatePlayersList() {
    const countEl = document.getElementById('player-count');
    const listEl = document.getElementById('players-list');

    if (countEl) {
      countEl.textContent = `${this.players.size}`;
    }

    if (!listEl) return;

    if (this.players.size === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 2rem; opacity: 0.7;">
          En attente de joueurs...<br>
          <small>Code: ${this.roomCode || '------'}</small>
        </div>
      `;
    } else {
      listEl.innerHTML = Array.from(this.players.values())
        .map(player => `
          <div class="player">
            <div class="player-color" style="background: ${player.color}"></div>
            <div style="flex: 1;">
              <strong>${player.nickname}</strong>
              <div style="font-size: 0.85rem; opacity: 0.8;">
                ${player.totalScore || 0} pts • ${player.gamesPlayed || 0} parties • ${player.wins || 0} 👑
              </div>
            </div>
            ${player.ready ? '<span style="color: #10b981;">✓ Prêt</span>' : '<span style="opacity: 0.5;">En attente</span>'}
          </div>
        `)
        .join('');
    }
  }

  /**
   * UI: Update Leaderboard
   */
  updateLeaderboard() {
    const leaderboardEl = document.getElementById('leaderboard');
    if (!leaderboardEl) return;

    if (this.players.size === 0) {
      leaderboardEl.innerHTML = `
        <div style="text-align: center; padding: 1rem; opacity: 0.7;">
          Aucun score pour le moment
        </div>
      `;
      return;
    }

    // Sort players by total score
    const sortedPlayers = Array.from(this.players.values())
      .sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0));

    leaderboardEl.innerHTML = sortedPlayers
      .map((player, index) => {
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
        const highlightStyle = index < 3 ? 'font-weight: bold; font-size: 1.05rem;' : '';

        return `
          <div style="
            display: flex;
            align-items: center;
            padding: 0.75rem;
            margin: 0.25rem 0;
            background: rgba(255, 255, 255, ${index < 3 ? '0.15' : '0.05'});
            border-radius: 8px;
            ${highlightStyle}
          ">
            <div style="width: 2rem; text-align: center;">${medal}</div>
            <div class="player-color" style="background: ${player.color}; width: 20px; height: 20px; border-radius: 50%; margin: 0 0.5rem;"></div>
            <div style="flex: 1;">${player.nickname}</div>
            <div style="text-align: right;">
              <div style="color: #fbbf24; font-weight: bold;">${player.totalScore || 0} pts</div>
              <div style="font-size: 0.75rem; opacity: 0.8;">${player.wins || 0} victoires</div>
            </div>
          </div>
        `;
      })
      .join('');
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
   * GAME CATALOG: Render
   */
  renderGameCatalog() {
    const gamesGrid = document.getElementById('games-grid');
    if (!gamesGrid) return;

    if (this.games.length === 0) {
      gamesGrid.innerHTML = `
        <div class="empty-catalog">
          <div class="empty-catalog-icon">🎮</div>
          <h3>Aucun jeu disponible</h3>
          <p>Les jeux seront ajoutés prochainement...</p>
        </div>
      `;
      return;
    }

    gamesGrid.innerHTML = this.games
      .map((game, index) => `
        <div class="game-card" data-game-index="${index}" data-game-id="${game.id}">
          <div class="player-cursors" id="cursors-${index}"></div>
          <div class="game-icon">${game.icon}</div>
          <div class="game-title">${game.title}</div>
          <div class="game-players">${game.players}</div>
          ${game.status === 'coming-soon' ? '<div class="game-status coming-soon">Bientôt disponible</div>' : ''}
          ${game.status === 'available' ? '<div class="game-status available">✅ Disponible</div>' : ''}
        </div>
      `)
      .join('');

    // Initial cursor update
    this.updateGameCatalogCursors();
  }

  /**
   * GAME CATALOG: Update player cursors
   */
  updateGameCatalogCursors() {
    // Clear all cursors first
    document.querySelectorAll('.player-cursors').forEach(el => {
      el.innerHTML = '';
    });

    // Add cursor for each player
    this.playerPositions.forEach((position, deviceId) => {
      const player = this.players.get(deviceId);
      if (!player) return;

      const cursorsContainer = document.getElementById(`cursors-${position}`);
      if (!cursorsContainer) return;

      const cursor = document.createElement('div');
      cursor.className = 'player-cursor';
      cursor.style.background = player.color;
      cursor.title = player.nickname;
      cursorsContainer.appendChild(cursor);
    });

    // Highlight selected game if all players on same game
    this.updateSelectedGame();
  }

  /**
   * GAME CATALOG: Update selected game
   */
  updateSelectedGame() {
    // Remove all selected states
    document.querySelectorAll('.game-card').forEach(card => {
      card.classList.remove('selected');
    });

    // Check if all players are on the same game
    if (this.players.size === 0) return;

    const positions = Array.from(this.playerPositions.values());
    const allSame = positions.every(pos => pos === positions[0]);

    if (allSame) {
      const position = positions[0];
      const card = document.querySelector(`[data-game-index="${position}"]`);
      if (card) {
        card.classList.add('selected');
        this.selectedGame = this.games[position];
        this.log(`✅ Jeu sélectionné: ${this.selectedGame.title}`);
      }
    } else {
      this.selectedGame = null;
    }
  }

  /**
   * GAME CATALOG: Handle lobby navigation
   */
  handleLobbyNavigation(playerData, data) {
    // Handle D-pad for navigation
    if (data.input === 'dpad' && data.pressed) {
      const currentPos = this.playerPositions.get(playerData.deviceId) || 0;
      let newPos = currentPos;

      const cols = 3; // Grid columns (from CSS)
      const totalGames = this.games.length;

      switch (data.direction) {
        case 'left':
          if (currentPos % cols !== 0) newPos = currentPos - 1;
          break;
        case 'right':
          if ((currentPos + 1) % cols !== 0 && currentPos < totalGames - 1) newPos = currentPos + 1;
          break;
        case 'up':
          if (currentPos >= cols) newPos = currentPos - cols;
          break;
        case 'down':
          if (currentPos + cols < totalGames) newPos = currentPos + cols;
          break;
      }

      if (newPos !== currentPos) {
        this.playerPositions.set(playerData.deviceId, newPos);
        this.updateGameCatalogCursors();

        // Send feedback to controller
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 20
        });

        this.log(`🕹️ ${playerData.nickname}: ${this.games[newPos].title}`);
      }
    }

    // Handle button A to start game
    else if (data.input === 'action' && data.button === 'A' && data.pressed) {
      this.log(`🎮 ${playerData.nickname} a pressé A pour lancer le jeu`);

      // Check if can start game
      if (this.players.size < GAME_CONFIG.MIN_PLAYERS) {
        this.log(`⚠️ Pas assez de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100  // Short error vibration
        });
        return;
      }

      if (!this.selectedGame) {
        this.log(`⚠️ Aucun jeu sélectionné (tous les joueurs doivent être sur le même jeu)`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100
        });
        return;
      }

      if (this.selectedGame.status !== 'available') {
        this.log(`⚠️ ${this.selectedGame.title} n'est pas encore disponible`);
        this.sendTo(playerData.deviceId, {
          type: 'vibrate',
          duration: 100
        });
        return;
      }

      // All checks passed - start the game!
      this.log(`✅ Lancement de ${this.selectedGame.title} par ${playerData.nickname}`);

      // Send success vibration to all players
      this.players.forEach(player => {
        this.sendTo(player.deviceId, {
          type: 'vibrate',
          duration: 200
        });
      });

      this.handleStartGame();
    }
  }

  /**
   * GAME CATALOG: Check if can start selected game
   */
  checkStartGame() {
    const hasEnoughPlayers = this.players.size >= GAME_CONFIG.MIN_PLAYERS;
    const hasSelectedGame = this.selectedGame !== null;
    const isGameAvailable = hasSelectedGame && this.selectedGame.status === 'available';
    const canStart = hasEnoughPlayers && hasSelectedGame && isGameAvailable;
    const startBtn = document.getElementById('start-btn');

    if (startBtn) {
      startBtn.style.display = 'block'; // Always show button in lobby

      if (canStart) {
        startBtn.textContent = `🎮 Démarrer ${this.selectedGame.title}`;
        startBtn.disabled = false;
        startBtn.style.opacity = '1';
        startBtn.style.cursor = 'pointer';
      } else if (!hasEnoughPlayers) {
        startBtn.textContent = `⏳ En attente de joueurs (${this.players.size}/${GAME_CONFIG.MIN_PLAYERS})`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      } else if (!hasSelectedGame) {
        startBtn.textContent = `📚 Sélectionnez un jeu (tous les joueurs sur le même)`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      } else if (!isGameAvailable) {
        startBtn.textContent = `⚠️ ${this.selectedGame.title} - Bientôt disponible`;
        startBtn.disabled = true;
        startBtn.style.opacity = '0.5';
        startBtn.style.cursor = 'not-allowed';
      }
    }
  }

  /**
   * UI: Log message
   */
  log(message) {
    console.log(`[SCREEN] ${message}`);

    const messagesEl = document.getElementById('messages');
    if (!messagesEl) return;

    const time = new Date().toLocaleTimeString();
    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    messageEl.innerHTML = `<span class="message-time">[${time}]</span> ${message}`;

    messagesEl.insertBefore(messageEl, messagesEl.firstChild);

    // Keep only last 50 messages
    while (messagesEl.children.length > 51) { // +1 for h3
      messagesEl.removeChild(messagesEl.lastChild);
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ScreenApp());
} else {
  new ScreenApp();
}
