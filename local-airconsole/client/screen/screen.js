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

/**
 * Racing Game - Mode 7 Style (Nokia/SNES inspired)
 * Multiplayer split-screen with gyroscope controls
 */
class RacingGame {
  constructor(canvas, onGameOver) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onGameOver = onGameOver;
    this.running = false;

    // Canvas dimensions
    this.width = canvas.width;
    this.height = canvas.height;

    // Road parameters (Mode 7 style) - Wide road for easier gameplay
    this.roadWidth = 2800;
    this.segmentLength = 200;
    this.rumbleLength = 6; // Larger bands = less flickering
    this.trackLength = null;
    this.lanes = 3;
    this.fieldOfView = 100;
    this.cameraHeight = 1000;
    this.cameraDepth = 1 / Math.tan((this.fieldOfView / 2) * Math.PI / 180);
    this.drawDistance = 200;

    // Default car settings
    this.carDefaults = {
      maxSpeed: 250,
      accel: 4,
      braking: 6,
      decel: 1.5,
      offRoadDecel: 2,
      offRoadMaxSpeed: 180,
      centrifugal: 0.15,
      maxSteer: 0.025
    };

    // Track definition
    this.segments = [];
    this.trackColors = {
      road: { light: '#4a4a4a', dark: '#3a3a3a' },
      grass: { light: '#2d5a2d', dark: '#1f4a1f' },
      rumble: { light: '#ffffff', dark: '#ff0000' },
      lane: '#cccccc'
    };

    // Game state - MULTIPLAYER
    this.players = new Map();  // deviceId -> player data with car state
    this.playerOrder = [];     // Array of deviceIds for consistent ordering
    this.totalLaps = 2; // Shorter race
    this.countdown = 3;
    this.gamePhase = 'countdown';
    this.raceStartTime = 0;

    // Build track
    this.buildTrack();
  }

  addPlayer(deviceId, nickname, color) {
    const playerIndex = this.players.size;

    // Stagger start positions (side by side on the start line)
    const startXOffsets = [-0.3, 0.3, -0.6, 0.6];
    const startX = startXOffsets[playerIndex % 4] || 0;
    const startZ = 100; // All players start just after the start line

    this.players.set(deviceId, {
      deviceId,
      nickname,
      color,
      // Car state
      x: startX,
      z: startZ, // All players start just after the start line
      speed: 0,
      accelerating: false,
      braking: false,
      reversing: false,
      gyroSteer: 0,
      dpadSteer: 0,
      // Race state
      currentLap: 0,
      lapTimes: [],
      bestLapTime: null,
      currentLapStart: 0,
      totalRaceTime: 0,
      finished: false,
      finishPosition: 0
    });

    this.playerOrder.push(deviceId);
    console.log(`[RacingGame] Added player ${nickname} (${deviceId}) at position ${playerIndex}`);
  }

  buildTrack() {
    this.segments = [];

    // Helper to add road segments
    const addSegment = (curve, hill) => {
      const n = this.segments.length;
      this.segments.push({
        index: n,
        p1: { world: { z: n * this.segmentLength }, camera: {}, screen: {} },
        p2: { world: { z: (n + 1) * this.segmentLength }, camera: {}, screen: {} },
        curve: curve,
        hill: hill,
        sprites: [],
        color: Math.floor(n / this.rumbleLength) % 2 ? 'dark' : 'light'
      });
    };

    const addRoad = (enter, hold, leave, curve, hill) => {
      const total = enter + hold + leave;
      for (let i = 0; i < enter; i++) {
        addSegment(this.easeIn(0, curve, i / enter), this.easeInOut(0, hill, i / enter));
      }
      for (let i = 0; i < hold; i++) {
        addSegment(curve, hill);
      }
      for (let i = 0; i < leave; i++) {
        addSegment(this.easeInOut(curve, 0, i / leave), this.easeInOut(hill, 0, i / leave));
      }
    };

    const addStraight = (num) => addRoad(num, num, num, 0, 0);
    const addCurve = (num, curve, hill = 0) => addRoad(num, num, num, curve, hill);
    const addHill = (num, height) => addRoad(num, num, num, 0, height);

    // Build a varied track - Easier curves for gyro controls
    addStraight(60);                    // Start straight (longer)
    addCurve(60, 1.5, 0);               // Gentle right
    addHill(30, 15);                    // Small hill
    addCurve(60, -2, 0);                // Medium left
    addStraight(40);                    // Short straight
    addCurve(50, 2.5, 8);               // Right curve with small hill
    addCurve(40, -1.5, -8);             // Gentle left downhill
    addStraight(60);                    // Long straight
    addCurve(70, -2.5, 0);              // Long gentle left
    addHill(40, -20);                   // Downhill
    addCurve(50, 2, 0);                 // Medium right curve
    addStraight(80);                    // Finish straight

    this.trackLength = this.segments.length * this.segmentLength;

    // Add trackside objects (trees, signs)
    this.addTrackSprites();
  }

  addTrackSprites() {
    // Add trees and signs along the track
    for (let i = 0; i < this.segments.length; i += 20) {
      // Trees on sides
      if (Math.random() > 0.3) {
        this.segments[i].sprites.push({ type: 'tree', offset: -1.5 });
      }
      if (Math.random() > 0.3) {
        this.segments[i].sprites.push({ type: 'tree', offset: 1.5 });
      }
    }

    // Start/finish line
    this.segments[0].sprites.push({ type: 'startLine', offset: 0 });
  }

  easeIn(a, b, percent) {
    return a + (b - a) * Math.pow(percent, 2);
  }

  easeOut(a, b, percent) {
    return a + (b - a) * (1 - Math.pow(1 - percent, 2));
  }

  easeInOut(a, b, percent) {
    return a + (b - a) * ((-Math.cos(percent * Math.PI) / 2) + 0.5);
  }

  start() {
    this.running = true;
    this.gamePhase = 'countdown';
    this.countdown = 3;
    this.lastTime = performance.now();

    // Start countdown
    this.runCountdown();
  }

  runCountdown() {
    // Draw even during countdown
    this.draw();

    if (this.countdown > 0) {
      setTimeout(() => {
        this.countdown--;
        this.runCountdown();
      }, 1000);
    } else {
      this.startRace();
    }
  }

  startRace() {
    this.gamePhase = 'racing';
    this.raceStartTime = performance.now();

    // Initialize all players' lap timers
    this.players.forEach(player => {
      player.currentLapStart = this.raceStartTime;
      player.currentLap = 1;
      player.lapTimes = [];
      player.bestLapTime = null;
      player.finished = false;
      player.finishPosition = 0;
    });

    this.gameLoop();
  }

  stop() {
    this.running = false;
  }

  handleInput(deviceId, input, data) {
    const player = this.players.get(deviceId);
    if (!player) {
      console.log(`[RacingGame] Input from unknown player: ${deviceId}, known players:`, Array.from(this.players.keys()));
      return;
    }

    // Handle gyroscope input
    if (input === 'gyro') {
      // gamma is -90 to 90, normalize to -1 to 1
      // Clamp to -45 to 45 degrees for comfortable steering
      const gamma = Math.max(-45, Math.min(45, data.gamma));
      player.gyroSteer = gamma / 45;
    }
    // Handle D-pad as backup/additional controls
    else if (input === 'dpad') {
      if (data.direction === 'left') {
        player.dpadSteer = data.pressed ? -1 : 0;
      } else if (data.direction === 'right') {
        player.dpadSteer = data.pressed ? 1 : 0;
      } else if (data.direction === 'up') {
        player.accelerating = data.pressed;
      } else if (data.direction === 'down') {
        // Marche arrière
        player.reversing = data.pressed;
      }
    }
    // Handle action buttons
    else if (input === 'action') {
      if (data.button === 'A') {
        player.accelerating = data.pressed;
      } else if (data.button === 'B') {
        player.braking = data.pressed;
      } else if (data.button === 'Y') {
        // Marche arrière alternative
        player.reversing = data.pressed;
      }
    }
  }

  update(dt) {
    if (this.gamePhase !== 'racing') return;

    const carDefaults = this.carDefaults;

    // Update each player
    this.players.forEach((player, deviceId) => {
      if (player.finished) return;

      // Find current segment
      const playerSegment = this.findSegment(player.z);
      const speedPercent = player.speed / carDefaults.maxSpeed;
      const dx = dt * speedPercent;

      // Steering (combine gyro and dpad, gyro takes priority if active)
      const steer = player.gyroSteer !== 0 ? player.gyroSteer : player.dpadSteer;
      player.x += steer * carDefaults.maxSteer * speedPercent * dt * 60;

      // Apply centrifugal force in curves
      player.x -= dx * speedPercent * playerSegment.curve * carDefaults.centrifugal;

      // Accelerate
      if (player.accelerating) {
        player.speed += carDefaults.accel * dt * 60;
      }

      // Braking
      if (player.braking) {
        player.speed -= carDefaults.braking * dt * 60;
      }

      // Reverse (marche arrière)
      if (player.reversing) {
        if (player.speed > 0) {
          player.speed -= carDefaults.braking * dt * 60;
        } else {
          player.speed -= carDefaults.accel * 0.5 * dt * 60;
        }
      }

      // Natural deceleration
      if (!player.accelerating && !player.reversing) {
        if (player.speed > 0) {
          player.speed -= carDefaults.decel * dt * 60;
        } else if (player.speed < 0) {
          player.speed += carDefaults.decel * dt * 60;
        }
      }

      // Off-road slowdown
      if (Math.abs(player.x) > 1.2) {
        if (player.speed > 0) {
          player.speed -= carDefaults.offRoadDecel * dt * 60;
          player.speed = Math.min(player.speed, carDefaults.offRoadMaxSpeed);
        } else {
          player.speed += carDefaults.offRoadDecel * dt * 60;
          player.speed = Math.max(player.speed, -carDefaults.offRoadMaxSpeed / 2);
        }
      }

      // Clamp speed
      const maxReverse = -80;
      player.speed = Math.max(maxReverse, Math.min(player.speed, carDefaults.maxSpeed));

      // Move forward
      player.z += player.speed * dt * 60;

      // Barrier walls - hard limit at x = ±1.8, bounce back if hitting wall
      const wallLimit = 1.8;
      if (Math.abs(player.x) > wallLimit) {
        // Hit the wall - bounce back and lose speed
        player.x = Math.sign(player.x) * wallLimit;
        player.speed *= 0.5; // Lose 50% speed on wall hit
      }

      // Loop track / lap detection
      while (player.z >= this.trackLength) {
        player.z -= this.trackLength;
        this.completeLap(player);
      }
      while (player.z < 0) {
        player.z += this.trackLength;
      }
    });

    // Check if all players finished
    const allFinished = Array.from(this.players.values()).every(p => p.finished);
    if (allFinished && this.gamePhase === 'racing') {
      this.finishRace();
    }
  }

  completeLap(player) {
    const now = performance.now();
    const lapTime = now - player.currentLapStart;
    player.lapTimes.push(lapTime);

    // Update player's best lap
    if (!player.bestLapTime || lapTime < player.bestLapTime) {
      player.bestLapTime = lapTime;
    }

    player.currentLap++;
    player.currentLapStart = now;

    if (player.currentLap > this.totalLaps) {
      // Player finished the race
      player.finished = true;
      player.totalRaceTime = now - this.raceStartTime;
      player.finishPosition = Array.from(this.players.values()).filter(p => p.finished).length;
    }
  }

  finishRace() {
    this.gamePhase = 'finished';

    // Calculate results - sort by finish position, then by best lap time
    const results = [];
    this.players.forEach((player, deviceId) => {
      // Score: position bonus + best lap bonus
      // Position: 1st=500, 2nd=300, 3rd=150, 4th=50
      const positionScores = [500, 300, 150, 50];
      const positionScore = positionScores[player.finishPosition - 1] || 0;

      // Best lap bonus: 60000ms (1 min) = 0 pts, 20000ms (20s) = 500 pts
      const bestLapScore = player.bestLapTime
        ? Math.max(0, Math.floor((60000 - player.bestLapTime) / 80))
        : 0;

      const score = positionScore + bestLapScore;

      results.push({
        deviceId,
        nickname: player.nickname,
        color: player.color,
        position: player.finishPosition,
        bestLapTime: player.bestLapTime,
        totalRaceTime: player.totalRaceTime,
        lapTimes: player.lapTimes,
        score
      });
    });

    // Sort by position (finishers first), then by best lap time for non-finishers
    results.sort((a, b) => {
      if (a.position && b.position) return a.position - b.position;
      if (a.position && !b.position) return -1;
      if (!a.position && b.position) return 1;
      return (a.bestLapTime || Infinity) - (b.bestLapTime || Infinity);
    });

    setTimeout(() => {
      this.onGameOver({
        winner: results[0]?.deviceId,
        results: results
      });
    }, 3000);
  }

  findSegment(z) {
    return this.segments[Math.floor(z / this.segmentLength) % this.segments.length];
  }

  project(p, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
    p.camera.x = (p.world.x || 0) - cameraX;
    p.camera.y = (p.world.y || 0) - cameraY;
    p.camera.z = (p.world.z || 0) - cameraZ;

    const scale = cameraDepth / p.camera.z;
    p.screen.scale = scale;
    p.screen.x = Math.round((width / 2) + (scale * p.camera.x * width / 2));
    p.screen.y = Math.round((height / 2) - (scale * p.camera.y * height / 2));
    p.screen.w = Math.round(scale * roadWidth * width / 2);
  }

  draw() {
    const ctx = this.ctx;
    const fullWidth = this.width;
    const fullHeight = this.height;
    const playerCount = this.players.size;

    // Clear entire canvas
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, fullWidth, fullHeight);

    // Determine viewport layout
    const viewports = this.getViewports(playerCount, fullWidth, fullHeight);

    // Draw each player's viewport
    let viewportIndex = 0;
    this.players.forEach((player, deviceId) => {
      const vp = viewports[viewportIndex];
      if (!vp) return;

      ctx.save();
      ctx.beginPath();
      ctx.rect(vp.x, vp.y, vp.width, vp.height);
      ctx.clip();

      // Draw this player's view
      this.drawPlayerView(ctx, player, vp);

      // Draw other cars visible to this player
      this.drawOtherCars(ctx, player, vp);

      // Draw player's own car at bottom center of viewport
      this.drawPlayerCar(ctx, player, vp);

      // Draw HUD for this player
      this.drawPlayerHUD(ctx, player, vp, viewportIndex + 1, playerCount);

      ctx.restore();

      // Draw viewport border
      if (playerCount > 1) {
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.strokeRect(vp.x, vp.y, vp.width, vp.height);
      }

      viewportIndex++;
    });

    // Draw global countdown if applicable
    if (this.gamePhase === 'countdown') {
      this.drawGlobalCountdown(ctx, fullWidth, fullHeight);
    }

    // Draw global finished screen
    if (this.gamePhase === 'finished') {
      this.drawFinishedScreen(ctx, fullWidth, fullHeight);
    }
  }

  getViewports(playerCount, fullWidth, fullHeight) {
    if (playerCount === 1) {
      return [{ x: 0, y: 0, width: fullWidth, height: fullHeight }];
    } else if (playerCount === 2) {
      // Split horizontally (top/bottom)
      const h = fullHeight / 2;
      return [
        { x: 0, y: 0, width: fullWidth, height: h },
        { x: 0, y: h, width: fullWidth, height: h }
      ];
    } else {
      // 4 quadrants for 3-4 players
      const w = fullWidth / 2;
      const h = fullHeight / 2;
      return [
        { x: 0, y: 0, width: w, height: h },
        { x: w, y: 0, width: w, height: h },
        { x: 0, y: h, width: w, height: h },
        { x: w, y: h, width: w, height: h }
      ];
    }
  }

  drawPlayerView(ctx, player, vp) {
    const width = vp.width;
    const height = vp.height;

    // Beautiful sky gradient (sunset/dusk feel)
    const skyGrad = ctx.createLinearGradient(vp.x, vp.y, vp.x, vp.y + height * 0.48);
    skyGrad.addColorStop(0, '#1a1a2e');
    skyGrad.addColorStop(0.5, '#16213e');
    skyGrad.addColorStop(0.8, '#0f3460');
    skyGrad.addColorStop(1, '#e94560');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(vp.x, vp.y, width, height * 0.48);

    // Sun/moon
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(vp.x + width * 0.8, vp.y + height * 0.15, 20, 0, Math.PI * 2);
    ctx.fill();

    // Distant mountains silhouette
    ctx.fillStyle = '#1e1e3f';
    ctx.beginPath();
    ctx.moveTo(vp.x, vp.y + height * 0.48);
    for (let i = 0; i <= width; i += 40) {
      const mountainHeight = 20 + Math.sin(i * 0.02) * 15 + Math.sin(i * 0.05) * 10;
      ctx.lineTo(vp.x + i, vp.y + height * 0.48 - mountainHeight);
    }
    ctx.lineTo(vp.x + width, vp.y + height * 0.48);
    ctx.fill();

    // Horizon line
    const horizonY = vp.y + height * 0.48;
    const roadHeight = height * 0.52;

    // Get base segment and calculate curve accumulation
    const baseSegmentIndex = Math.floor(player.z / this.segmentLength) % this.segments.length;

    // Pre-calculate accumulated curves
    const curveData = [];
    let accumulatedCurve = 0;

    for (let i = 0; i < 100; i++) {
      const segIdx = (baseSegmentIndex + i) % this.segments.length;
      const seg = this.segments[segIdx];
      curveData.push({
        curve: accumulatedCurve,
        color: seg.color
      });
      accumulatedCurve += seg.curve * 0.03;
    }

    const camX = player.x;

    // OPTIMIZED: Draw every 2 pixels instead of every pixel
    const step = 2;
    for (let y = 0; y < roadHeight; y += step) {
      const screenY = horizonY + y;
      const perspective = (y + 1) / roadHeight;

      const zIndex = Math.floor((1 - perspective) * 60); // Reduced from 80
      const data = curveData[Math.min(zIndex, curveData.length - 1)];

      const roadW = perspective * width * 0.38;
      const playerOffset = camX * perspective * width * 0.4;
      const curveOffset = data.curve * (1 - perspective) * width * 1.5;
      const centerX = vp.x + width / 2 - playerOffset + curveOffset;

      const isLight = data.color === 'light';

      // Grass (simplified colors)
      ctx.fillStyle = isLight ? '#22c55e' : '#16a34a';
      ctx.fillRect(vp.x, screenY, width, step);

      // Road
      ctx.fillStyle = isLight ? '#52525b' : '#3f3f46';
      ctx.fillRect(centerX - roadW, screenY, roadW * 2, step);

      // Rumble strips
      const rumbleW = roadW * 0.1;
      ctx.fillStyle = isLight ? '#ef4444' : '#fafafa';
      ctx.fillRect(centerX - roadW - rumbleW, screenY, rumbleW, step);
      ctx.fillRect(centerX + roadW, screenY, rumbleW, step);

      // Center line (less frequent)
      if (isLight) {
        ctx.fillStyle = '#fafafa';
        ctx.fillRect(centerX - 2, screenY, 4, step);
      }

      // Barriers
      const barrierW = Math.max(3, 6 * perspective);
      ctx.fillStyle = isLight ? '#3b82f6' : '#1d4ed8';
      ctx.fillRect(centerX - roadW - rumbleW - barrierW - 2, screenY, barrierW, step);
      ctx.fillRect(centerX + roadW + rumbleW + 2, screenY, barrierW, step);
    }

    // BIG visible start/finish line
    const distToStart = player.z % this.trackLength;
    if (distToStart < 600 || distToStart > this.trackLength - 300) {
      // Draw a big banner
      const bannerY = horizonY + roadHeight * 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(vp.x + width * 0.1, bannerY, width * 0.8, 8);
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('START / FINISH', vp.x + width / 2, bannerY + 6);

      // Checkered pattern on road
      const lineY = horizonY + roadHeight * 0.85;
      const lineW = width * 0.6;
      const lineX = vp.x + width / 2 - lineW / 2;
      const squareSize = lineW / 16;

      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 16; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#1f2937';
          ctx.fillRect(lineX + col * squareSize, lineY + row * 3, squareSize, 3);
        }
      }
    }
  }

  drawSegmentWithPoints(ctx, vp, p1, p2, color, maxY) {
    // Grass
    ctx.fillStyle = this.trackColors.grass[color];
    ctx.fillRect(vp.x, p2.y, vp.width, p1.y - p2.y);

    // Road
    this.drawPolygon(ctx,
      p1.x - p1.w, p1.y,
      p1.x + p1.w, p1.y,
      p2.x + p2.w, p2.y,
      p2.x - p2.w, p2.y,
      this.trackColors.road[color]
    );

    // Rumble strips
    const rumbleW1 = p1.w / 5;
    const rumbleW2 = p2.w / 5;

    this.drawPolygon(ctx,
      p1.x - p1.w - rumbleW1, p1.y,
      p1.x - p1.w, p1.y,
      p2.x - p2.w, p2.y,
      p2.x - p2.w - rumbleW2, p2.y,
      this.trackColors.rumble[color]
    );

    this.drawPolygon(ctx,
      p1.x + p1.w, p1.y,
      p1.x + p1.w + rumbleW1, p1.y,
      p2.x + p2.w + rumbleW2, p2.y,
      p2.x + p2.w, p2.y,
      this.trackColors.rumble[color]
    );

    // Barrier walls (visual) - positioned at 1.8x road width
    const barrierScale = 1.8;
    const barrierW1 = p1.w * barrierScale;
    const barrierW2 = p2.w * barrierScale;
    const barrierHeight1 = Math.max(2, p1.w / 8);
    const barrierHeight2 = Math.max(1, p2.w / 8);

    // Left barrier
    ctx.fillStyle = color === 'light' ? '#dc2626' : '#991b1b';
    this.drawPolygon(ctx,
      p1.x - barrierW1 - 4, p1.y,
      p1.x - barrierW1, p1.y,
      p2.x - barrierW2, p2.y,
      p2.x - barrierW2 - 2, p2.y,
      ctx.fillStyle
    );
    // Barrier top highlight
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(p1.x - barrierW1 - 4, p1.y - barrierHeight1, 4, barrierHeight1);

    // Right barrier
    ctx.fillStyle = color === 'light' ? '#dc2626' : '#991b1b';
    this.drawPolygon(ctx,
      p1.x + barrierW1, p1.y,
      p1.x + barrierW1 + 4, p1.y,
      p2.x + barrierW2 + 2, p2.y,
      p2.x + barrierW2, p2.y,
      ctx.fillStyle
    );
    // Barrier top highlight
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(p1.x + barrierW1, p1.y - barrierHeight1, 4, barrierHeight1);

    // Lane markings
    if (color === 'light') {
      const laneW1 = p1.w / 30;
      const laneW2 = p2.w / 30;
      this.drawPolygon(ctx,
        p1.x - laneW1, p1.y,
        p1.x + laneW1, p1.y,
        p2.x + laneW2, p2.y,
        p2.x - laneW2, p2.y,
        this.trackColors.lane
      );
    }
  }

  drawOtherCars(ctx, viewingPlayer, vp) {
    // Get other players sorted by distance (furthest first for correct overlapping)
    const others = [];
    this.players.forEach((other, deviceId) => {
      if (other === viewingPlayer) return;

      // Calculate relative position
      let relZ = other.z - viewingPlayer.z;

      // Handle track wrapping
      if (relZ > this.trackLength / 2) relZ -= this.trackLength;
      if (relZ < -this.trackLength / 2) relZ += this.trackLength;

      // Only draw cars ahead within draw distance
      if (relZ > 50 && relZ < this.drawDistance * this.segmentLength) {
        others.push({ player: other, relZ, relX: other.x - viewingPlayer.x });
      }
    });

    // Sort by distance (furthest first)
    others.sort((a, b) => b.relZ - a.relZ);

    // Draw each car
    others.forEach(({ player, relZ, relX }) => {
      const scale = this.cameraDepth / (relZ / this.segmentLength);
      if (scale <= 0 || scale > 5) return;

      const carWidth = 60 * scale;
      const carHeight = 35 * scale;

      // Calculate screen position
      const screenX = vp.x + vp.width / 2 + relX * scale * vp.width * 0.3;
      const screenY = vp.y + vp.height / 2 + (this.cameraHeight * scale * vp.height / 2000);

      // Draw opponent car
      ctx.save();
      ctx.translate(screenX, screenY);

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(-carWidth / 2 + 2, 2, carWidth, carHeight / 3);

      // Body
      ctx.fillStyle = player.color;
      ctx.fillRect(-carWidth / 2, -carHeight, carWidth, carHeight);

      // Cockpit
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-carWidth / 4, -carHeight + carHeight * 0.2, carWidth / 2, carHeight / 3);

      // Nickname above car
      if (scale > 0.3) {
        ctx.fillStyle = '#fff';
        ctx.font = `${Math.max(10, Math.floor(14 * scale))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(player.nickname, 0, -carHeight - 5);
      }

      ctx.restore();
    });
  }

  drawPlayerCar(ctx, player, vp) {
    const carWidth = 80;
    const carHeight = 50;
    const carX = vp.x + vp.width / 2;
    const carY = vp.y + vp.height - carHeight - 20;

    // Get steer value for tilt
    const steer = player.gyroSteer !== 0 ? player.gyroSteer : player.dpadSteer;
    const tilt = steer * 0.1;

    ctx.save();
    ctx.translate(carX, carY + carHeight);
    ctx.rotate(tilt);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(-carWidth / 2 + 5, 5, carWidth, carHeight / 3);

    // Body
    ctx.fillStyle = player.color;
    ctx.fillRect(-carWidth / 2, -carHeight, carWidth, carHeight);

    // Cockpit
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-carWidth / 4, -carHeight + 10, carWidth / 2, carHeight / 3);

    // Headlights
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-carWidth / 2 + 5, -carHeight + 5, 10, 5);
    ctx.fillRect(carWidth / 2 - 15, -carHeight + 5, 10, 5);

    // Wheels
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(-carWidth / 2 - 5, -15, 10, 20);
    ctx.fillRect(carWidth / 2 - 5, -15, 10, 20);

    ctx.restore();
  }

  drawPlayerHUD(ctx, player, vp, playerNum, totalPlayers) {
    // HUD background
    const hudHeight = totalPlayers > 2 ? 50 : 70;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(vp.x, vp.y, vp.width, hudHeight);

    const fontSize = totalPlayers > 2 ? 14 : 18;
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.textAlign = 'left';

    // Player name with color indicator
    ctx.fillStyle = player.color;
    ctx.fillRect(vp.x + 10, vp.y + 8, 15, 15);
    ctx.fillStyle = '#fff';
    ctx.fillText(player.nickname, vp.x + 32, vp.y + 20);

    // Speed
    const speedKmh = Math.floor(Math.abs(player.speed) * 2);
    const isReversing = player.speed < 0;
    ctx.fillStyle = isReversing ? '#ef4444' : '#10b981';
    ctx.fillText(`${isReversing ? '◀' : ''}${speedKmh}km/h`, vp.x + 10, vp.y + (totalPlayers > 2 ? 42 : 48));

    // Lap
    ctx.fillStyle = '#fff';
    const lap = Math.min(player.currentLap || 1, this.totalLaps);
    ctx.textAlign = 'right';
    ctx.fillText(`LAP ${lap}/${this.totalLaps}`, vp.x + vp.width - 10, vp.y + 20);

    // Best lap time
    if (player.bestLapTime) {
      ctx.fillStyle = '#a855f7';
      ctx.fillText(`BEST: ${this.formatTime(player.bestLapTime)}`, vp.x + vp.width - 10, vp.y + (totalPlayers > 2 ? 42 : 48));
    }

    // Current lap time (center)
    if (this.gamePhase === 'racing' && player.currentLapStart) {
      const currentTime = performance.now() - player.currentLapStart;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fbbf24';
      ctx.font = `bold ${fontSize + 4}px monospace`;
      ctx.fillText(this.formatTime(currentTime), vp.x + vp.width / 2, vp.y + (totalPlayers > 2 ? 35 : 40));
    }

    // Finished indicator
    if (player.finished) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(vp.x, vp.y + vp.height / 2 - 30, vp.width, 60);
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`🏁 ${player.finishPosition}${player.finishPosition === 1 ? 'er' : 'ème'}!`, vp.x + vp.width / 2, vp.y + vp.height / 2 + 8);
    }
  }

  drawGlobalCountdown(ctx, width, height) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, width, height);

    ctx.font = 'bold 120px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(this.countdown > 0 ? this.countdown.toString() : 'GO!', width / 2, height / 2 + 40);
  }

  drawFinishedScreen(ctx, width, height) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('COURSE TERMINÉE!', width / 2, height / 2 - 80);

    // Show rankings
    const sorted = Array.from(this.players.values())
      .sort((a, b) => (a.finishPosition || 99) - (b.finishPosition || 99));

    let y = height / 2 - 20;
    sorted.forEach((p, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
      ctx.fillStyle = p.color;
      ctx.font = 'bold 28px monospace';
      ctx.fillText(`${medal} ${p.nickname}`, width / 2 - 150, y);

      ctx.fillStyle = '#a855f7';
      ctx.font = '24px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`Best: ${this.formatTime(p.bestLapTime)}`, width / 2 + 200, y);
      ctx.textAlign = 'center';

      y += 40;
    });
  }

  drawPolygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  formatTime(ms) {
    if (!ms) return '--:--.---';
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    const millis = Math.floor(ms % 1000);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${millis.toString().padStart(3, '0')}`;
  }

  gameLoop() {
    if (!this.running) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    this.update(dt);
    this.draw();

    requestAnimationFrame(() => this.gameLoop());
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
    this.sessionToken = null;
    this.players = new Map();
    this.currentState = GameState.LOBBY;
    this.selectedGame = null;
    this.currentGame = null; // Active game instance

    // Connection state
    this.connectionStatus = 'disconnected';
    this.reconnecting = false;
    this.pingInterval = null;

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
        title: 'Gyro Racing',
        icon: '🏎️',
        players: '1-4 joueurs (Gyroscope)',
        status: 'available'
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

    // Load stored session
    this.loadStoredSession();

    // Connect to Socket.IO server
    this.socket = io({
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000
    });

    this.setupSocketHandlers();
    this.joinAsScreen();
  }

  // Load stored session from localStorage
  loadStoredSession() {
    try {
      const stored = localStorage.getItem('airconsole_screen_session');
      if (stored) {
        const session = JSON.parse(stored);
        // Check if session is not too old (max 1 hour)
        if (Date.now() - session.timestamp < 60 * 60 * 1000) {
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
      localStorage.setItem('airconsole_screen_session', JSON.stringify({
        token: this.sessionToken,
        roomCode: this.roomCode,
        timestamp: Date.now()
      }));
    }
  }

  // Clear stored session
  clearStoredSession() {
    localStorage.removeItem('airconsole_screen_session');
    this.sessionToken = null;
  }

  // Start ping/keep-alive
  startPing() {
    if (this.pingInterval) return;
    this.pingInterval = setInterval(() => {
      if (this.socket.connected) {
        this.socket.emit('ping', () => {});
      }
    }, 15000);
  }

  // Stop ping
  stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  // Update connection status indicator
  updateConnectionIndicator() {
    let indicator = document.getElementById('screen-connection-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'screen-connection-indicator';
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
      connected: { color: '#10b981', bg: 'rgba(16, 185, 129, 0.2)', text: '●', label: 'En ligne' },
      disconnected: { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.2)', text: '●', label: 'Hors ligne' },
      reconnecting: { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.2)', text: '◌', label: 'Reconnexion...' }
    };

    const status = statusConfig[this.connectionStatus] || statusConfig.disconnected;
    indicator.style.background = status.bg;
    indicator.style.color = status.color;
    indicator.style.border = `1px solid ${status.color}`;
    indicator.innerHTML = `<span style="font-size: 16px;">${status.text}</span> ${status.label}`;
  }

  setupSocketHandlers() {
    this.socket.on('connect', () => {
      this.log('✅ Connecté au serveur');
      this.connectionStatus = 'connected';
      this.updateConnectionIndicator();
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
      // Re-join the room with session token
      this.joinAsScreen();
    });

    // Player events
    this.socket.on('player:connected', (playerData) => {
      this.onPlayerConnect(playerData);
    });

    this.socket.on('player:disconnected', (data) => {
      // Handle both old format (deviceId) and new format ({deviceId, temporary})
      const deviceId = data?.deviceId || data;
      const temporary = data?.temporary || false;
      this.onPlayerDisconnect(deviceId, temporary, data?.reconnectWindow);
    });

    this.socket.on('player:reconnected', ({ deviceId, nickname }) => {
      this.log(`🔄 Joueur reconnecté: ${nickname}`);
      const player = this.players.get(deviceId);
      if (player) {
        player.connected = true;
        this.updatePlayersList();
        this.showNotification(`${nickname} s'est reconnecté!`, 'success');
      }
    });

    this.socket.on('player:removed', ({ deviceId, nickname }) => {
      this.log(`❌ Joueur retiré: ${nickname}`);
      this.players.delete(deviceId);
      this.updatePlayersList();
      this.showNotification(`${nickname} a quitté la partie`, 'warning');
    });

    this.socket.on('player:ready', ({ deviceId, ready }) => {
      this.handlePlayerReady(deviceId, ready);
    });

    // Messages from controllers
    this.socket.on('controller:message', ({ from, playerData, data }) => {
      this.handleMessage(from, playerData, data);
    });
  }

  // Show notification toast
  showNotification(message, type = 'info') {
    // Add animation styles if not present
    if (!document.getElementById('notification-styles')) {
      const style = document.createElement('style');
      style.id = 'notification-styles';
      style.textContent = `
        @keyframes slideUp {
          from { transform: translateX(-50%) translateY(100px); opacity: 0; }
          to { transform: translateX(-50%) translateY(0); opacity: 1; }
        }
        @keyframes slideDown {
          from { transform: translateX(-50%) translateY(0); opacity: 1; }
          to { transform: translateX(-50%) translateY(100px); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }

    const notification = document.createElement('div');
    notification.className = 'notification';

    const colors = {
      success: { bg: 'rgba(16, 185, 129, 0.9)', border: '#10b981' },
      warning: { bg: 'rgba(245, 158, 11, 0.9)', border: '#f59e0b' },
      error: { bg: 'rgba(239, 68, 68, 0.9)', border: '#ef4444' },
      info: { bg: 'rgba(59, 130, 246, 0.9)', border: '#3b82f6' }
    };

    const color = colors[type] || colors.info;

    notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      padding: 12px 24px;
      background: ${color.bg};
      border: 2px solid ${color.border};
      border-radius: 8px;
      color: white;
      font-weight: bold;
      font-family: system-ui, sans-serif;
      z-index: 10001;
      animation: slideUp 0.3s ease;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideDown 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  joinAsScreen() {
    // Send session token if we have one (for reconnection)
    const joinData = this.sessionToken ? { sessionToken: this.sessionToken } : {};

    this.socket.emit('screen:join', joinData, (response) => {
      if (response.error) {
        this.log(`❌ Erreur: ${response.error}`);
        this.updateStatus(`❌ ${response.error}`);
        this.clearStoredSession();
        return;
      }

      this.roomCode = response.roomCode;
      this.sessionToken = response.sessionToken;
      this.saveSession();
      this.startPing();

      if (response.reconnected) {
        this.log(`✅ Reconnecté à la room: ${this.roomCode}`);
        this.showNotification('Reconnecté à la salle!', 'success');

        // Restore players from response
        this.players.clear();
        if (response.controllers) {
          response.controllers.forEach(player => {
            this.players.set(player.deviceId, player);
          });
        }
        this.updatePlayersList();

        // Restore game state if needed
        if (response.gameState !== undefined) {
          this.currentState = response.gameState;
        }
      } else {
        this.log(`✅ Room créée: ${this.roomCode}`);
      }

      // Show room code
      document.getElementById('code-display').textContent = this.roomCode;
      document.getElementById('room-code').style.display = 'block';

      // Start in lobby if not already in a different state
      if (this.currentState === GameState.LOBBY || !response.reconnected) {
        this.transitionToState(GameState.LOBBY);
      }

      // Add already connected controllers (for new rooms)
      if (response.controllers && !response.reconnected) {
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
        case 'racing':
          this.startRacing();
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

  startRacing() {
    const canvas = document.getElementById('game-canvas');
    this.currentGame = new RacingGame(canvas, (result) => {
      this.handleGameOver(result);
    });

    // Add all players to game
    this.players.forEach(player => {
      this.currentGame.addPlayer(player.deviceId, player.nickname, player.color);
    });

    // Notify controllers to enable gyroscope
    this.broadcast({
      type: 'enable_gyro',
      game: 'racing'
    });

    // Start game
    this.currentGame.start();
    this.log('🏎️ Gyro Racing démarré!');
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
  onPlayerDisconnect(deviceId, temporary = false, reconnectWindow = 30) {
    const player = this.players.get(deviceId);
    if (!player) return;

    if (temporary) {
      // Temporary disconnect - mark player as disconnected but don't remove
      this.log(`⚠️ ${player.nickname} déconnecté temporairement (${reconnectWindow}s pour reconnecter)`);
      player.connected = false;
      player.disconnectedAt = Date.now();
      this.showNotification(`${player.nickname} s'est déconnecté (${reconnectWindow}s)`, 'warning');
      this.updatePlayersList();
    } else {
      // Permanent disconnect - remove player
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

    // Count only connected players
    const connectedCount = Array.from(this.players.values()).filter(p => p.connected !== false).length;

    if (countEl) {
      countEl.textContent = `${connectedCount}/${this.players.size}`;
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
        .map(player => {
          const isDisconnected = player.connected === false;
          const disconnectStyle = isDisconnected ? 'opacity: 0.5; filter: grayscale(50%);' : '';
          const statusText = isDisconnected
            ? '<span style="color: #f59e0b;">⚠ Reconnexion...</span>'
            : (player.ready ? '<span style="color: #10b981;">✓ Prêt</span>' : '<span style="opacity: 0.5;">En attente</span>');

          return `
            <div class="player" style="${disconnectStyle}">
              <div class="player-color" style="background: ${player.color}"></div>
              <div style="flex: 1;">
                <strong>${player.nickname}</strong>
                <div style="font-size: 0.85rem; opacity: 0.8;">
                  ${player.totalScore || 0} pts • ${player.gamesPlayed || 0} parties • ${player.wins || 0} 👑
                </div>
              </div>
              ${statusText}
            </div>
          `;
        })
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
