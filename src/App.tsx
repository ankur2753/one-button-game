import React, { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

type WeaponId = 1 | 2 | 3 | 4 | 5 | 6;
type GamePhase = 'idle' | 'playing' | 'gameover';
type GhostRole = 'blinky' | 'pinky' | 'inky' | 'clyde';
type ControlMode = 'auto' | 'gyro';

interface WeaponDef {
  id: WeaponId;
  name: string;
  color: string;
  summary: string;
}

const WEAPONS: Record<WeaponId, WeaponDef> = {
  1: {
    id: 1,
    name: 'Pea Shooter',
    color: '#34d399',
    summary: 'Steady auto-aim shots at the closest dot.',
  },
  2: {
    id: 2,
    name: 'Machine Gun',
    color: '#fbbf24',
    summary: 'Rapid spray of bullets toward nearby dots.',
  },
  3: {
    id: 3,
    name: 'Spinning Sword',
    color: '#38bdf8',
    summary: 'Blade swings in a circle and slices close dots.',
  },
  4: {
    id: 4,
    name: 'Bubblegum',
    color: '#ec4899',
    summary: 'Sticky pink globs freeze dots in place.',
  },
  5: {
    id: 5,
    name: 'Laser Beam',
    color: '#a78bfa',
    summary: 'Piercing beam zaps every dot in a line.',
  },
  6: {
    id: 6,
    name: 'Nova Burst',
    color: '#fb7185',
    summary: 'Shockwave pushes and damages everything nearby.',
  },
};

const DIE_PIPS: Record<WeaponId, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

const GRID_COLS = 16;
const GRID_ROWS = 10;
const CELL_SIZE = 44;
const ARENA_W = GRID_COLS * CELL_SIZE;
const ARENA_H = GRID_ROWS * CELL_SIZE;
const START_X = ARENA_W / 2;
const START_Y = ARENA_H / 2;
const PLAYER_R = 13;
const PLAYER_SPEED = 94;
const MAX_HP = 5;
const ROLL_COOLDOWN = 2.0;
const ROLL_ANIM_TIME = 0.42;
const BEST_SCORE_KEY = 'portfolio_dice_game_best';
const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const ROLE_META: Record<
  GhostRole,
  { color: string; r: number; speed: number; baseHp: number; corner: [number, number] }
> = {
  // Chaser: targets player's current tile
  blinky: {
    color: '#fb7185',
    r: 11,
    speed: 62,
    baseHp: 2,
    corner: [GRID_COLS - 1, 0],
  },
  // Ambusher: targets 3 tiles ahead of player's direction
  pinky: {
    color: '#f9a8d4',
    r: 11,
    speed: 66,
    baseHp: 2,
    corner: [0, 0],
  },
  // Flanker: doubles vector from nearest Blinky to 2 tiles ahead of player
  inky: {
    color: '#2dd4bf',
    r: 12,
    speed: 58,
    baseHp: 3,
    corner: [GRID_COLS - 1, GRID_ROWS - 1],
  },
  // Shy wanderer: chases when far, scatters to bottom-left corner when close
  clyde: {
    color: '#fbbf24',
    r: 9,
    speed: 74,
    baseHp: 1,
    corner: [0, GRID_ROWS - 1],
  },
};

interface GyroInput {
  active: boolean;
  calibrated: boolean;
  baseBeta: number;
  baseGamma: number;
  x: number;
  y: number;
}

interface Enemy {
  id: number;
  role: GhostRole;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  lastDecisionCol: number;
  lastDecisionRow: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  color: string;
  stuckTimer: number;
  hitFlash: number;
  swordHitCooldown: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  color: string;
  kind: 'bullet' | 'gum';
  life: number;
}

interface LaserEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  timer: number;
  color: string;
}

interface RingEffect {
  x: number;
  y: number;
  r: number;
  maxR: number;
  timer: number;
  duration: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface GameState {
  phase: GamePhase;
  hp: number;
  score: number;
  elapsed: number;
  playerX: number;
  playerY: number;
  playerAngle: number;
  targetAngle: number;
  wanderTimer: number;
  playerDirX: number;
  playerDirY: number;
  weapon: WeaponId;
  rolling: boolean;
  rollTimer: number;
  rollDisplayFace: WeaponId;
  rollFaceTick: number;
  rollCooldown: number;
  fireTimer: number;
  spawnTimer: number;
  swordAngle: number;
  nextEnemyId: number;
  invulnTimer: number;
  scatterMode: boolean;
  enemies: Enemy[];
  projectiles: Projectile[];
  lasers: LaserEffect[];
  rings: RingEffect[];
  particles: Particle[];
}

function createInitialState(): GameState {
  const startAngle = Math.random() * Math.PI * 2;
  return {
    phase: 'idle',
    hp: MAX_HP,
    score: 0,
    elapsed: 0,
    playerX: START_X,
    playerY: START_Y,
    playerAngle: startAngle,
    targetAngle: startAngle,
    wanderTimer: 0.9,
    playerDirX: Math.cos(startAngle),
    playerDirY: Math.sin(startAngle),
    weapon: 1,
    rolling: false,
    rollTimer: 0,
    rollDisplayFace: 1,
    rollFaceTick: 0,
    rollCooldown: 0,
    fireTimer: 0.2,
    spawnTimer: 0.6,
    swordAngle: 0,
    nextEnemyId: 1,
    invulnTimer: 0,
    scatterMode: false,
    enemies: [],
    projectiles: [],
    lasers: [],
    rings: [],
    particles: [],
  };
}

function randomDieFace(): WeaponId {
  return (Math.floor(Math.random() * 6) + 1) as WeaponId;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function toTile(x: number, y: number): [number, number] {
  return [
    clamp(Math.floor(x / CELL_SIZE), 0, GRID_COLS - 1),
    clamp(Math.floor(y / CELL_SIZE), 0, GRID_ROWS - 1),
  ];
}

function tileCenter(col: number, row: number): [number, number] {
  return [col * CELL_SIZE + CELL_SIZE / 2, row * CELL_SIZE + CELL_SIZE / 2];
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pickRandomWanderAngle(x: number, y: number): number {
  const margin = 95;
  const nearEdge =
    x < margin || x > ARENA_W - margin || y < margin || y > ARENA_H - margin;
  if (nearEdge) {
    const towardCenter = Math.atan2(START_Y - y, START_X - x);
    return towardCenter + (Math.random() - 0.5) * 1.1;
  }
  return Math.random() * Math.PI * 2;
}

function getGhostTargetTile(s: GameState, e: Enemy): [number, number] {
  const [pCol, pRow] = toTile(s.playerX, s.playerY);
  const meta = ROLE_META[e.role];

  if (s.scatterMode) {
    return meta.corner;
  }

  if (e.role === 'blinky') {
    return [pCol, pRow];
  }

  if (e.role === 'pinky') {
    // Ambush 3 tiles ahead of player's heading
    return [
      clamp(Math.round(pCol + s.playerDirX * 3), 0, GRID_COLS - 1),
      clamp(Math.round(pRow + s.playerDirY * 3), 0, GRID_ROWS - 1),
    ];
  }

  if (e.role === 'inky') {
    // Classic Pac-Man pincer vector using nearest Blinky + 2 tiles ahead of player
    const pivotCol = pCol + s.playerDirX * 2;
    const pivotRow = pRow + s.playerDirY * 2;
    const anchor = s.enemies.find((other) => other.role === 'blinky');
    const [aCol, aRow] = anchor ? toTile(anchor.x, anchor.y) : [Math.floor(GRID_COLS / 2), Math.floor(GRID_ROWS / 2)];
    return [
      clamp(Math.round(pivotCol + (pivotCol - aCol)), 0, GRID_COLS - 1),
      clamp(Math.round(pivotRow + (pivotRow - aRow)), 0, GRID_ROWS - 1),
    ];
  }

  // Clyde: chase when far (>5 tiles), peel back to corner when close
  const [eCol, eRow] = toTile(e.x, e.y);
  const tileDist = Math.hypot(pCol - eCol, pRow - eRow);
  return tileDist > 5 ? [pCol, pRow] : meta.corner;
}

function chooseNextCardinalDir(
  e: Enemy,
  col: number,
  row: number,
  targetCol: number,
  targetRow: number
): [number, number] {
  const valid = CARDINAL_DIRS.filter(([dx, dy]) => {
    const nc = col + dx;
    const nr = row + dy;
    return nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS;
  });

  if (valid.length === 0) return [e.dirX, e.dirY];

  // Classic Pac-Man rule: don't immediately reverse unless forced
  const nonReverse = valid.filter(([dx, dy]) => !(dx === -e.dirX && dy === -e.dirY));
  const candidates = nonReverse.length > 0 ? nonReverse : valid;

  let best = candidates[0];
  let bestDist = Infinity;
  for (const dir of candidates) {
    const nc = col + dir[0];
    const nr = row + dir[1];
    const d = Math.hypot(targetCol - nc, targetRow - nr);
    if (d < bestDist) {
      bestDist = d;
      best = dir;
    }
  }
  return best;
}

function isTouchPhone(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
}

const DieIcon: React.FC<{ face: WeaponId; color: string; rolling?: boolean }> = ({
  face,
  color,
  rolling,
}) => (
  <svg
    className={`die-svg ${rolling ? 'rolling' : ''}`}
    viewBox="0 0 100 100"
    aria-hidden="true"
  >
    <rect
      x="6"
      y="6"
      width="88"
      height="88"
      rx="18"
      fill="#111"
      stroke={color}
      strokeWidth="6"
    />
    {DIE_PIPS[face].map(([cx, cy], idx) => (
      <circle key={idx} cx={cx} cy={cy} r="9" fill={color} />
    ))}
  </svg>
);

const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(createInitialState());
  const bestScoreRef = useRef<number>(0);
  const gyroRef = useRef<GyroInput>({
    active: false,
    calibrated: false,
    baseBeta: 0,
    baseGamma: 0,
    x: 0,
    y: 0,
  });
  const gyroListenerAttachedRef = useRef(false);

  const [hud, setHud] = useState({
    phase: 'idle' as GamePhase,
    hp: MAX_HP,
    score: 0,
    best: 0,
    wave: 1,
    weapon: 1 as WeaponId,
    displayFace: 1 as WeaponId,
    rolling: false,
    cooldownRatio: 0,
    controlMode: 'auto' as ControlMode,
    scatterMode: false,
  });

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) {
        bestScoreRef.current = saved;
        setHud((prev) => ({ ...prev, best: saved }));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleOrientation = useCallback((ev: DeviceOrientationEvent) => {
    if (ev.beta === null || ev.gamma === null) return;
    const g = gyroRef.current;
    if (!g.calibrated) {
      g.baseBeta = ev.beta;
      g.baseGamma = ev.gamma;
      g.calibrated = true;
    }
    const rawX = ev.gamma - g.baseGamma;
    const rawY = ev.beta - g.baseBeta;
    const deadzone = 3;
    const maxTilt = 28;
    const nx = Math.abs(rawX) < deadzone ? 0 : clamp(rawX / maxTilt, -1, 1);
    const ny = Math.abs(rawY) < deadzone ? 0 : clamp(rawY / maxTilt, -1, 1);
    g.x = nx;
    g.y = ny;
    g.active = true;
  }, []);

  const attachGyro = useCallback(async () => {
    if (gyroListenerAttachedRef.current) {
      gyroRef.current.calibrated = false;
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return;
    }
    if (!isTouchPhone()) {
      return;
    }
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    try {
      if (typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') return;
      }
      window.addEventListener('deviceorientation', handleOrientation);
      gyroListenerAttachedRef.current = true;
      gyroRef.current.calibrated = false;
    } catch {
      // fall back silently to random wander
    }
  }, [handleOrientation]);

  useEffect(() => {
    return () => {
      if (gyroListenerAttachedRef.current) {
        window.removeEventListener('deviceorientation', handleOrientation);
      }
    };
  }, [handleOrientation]);

  const syncHud = useCallback((s: GameState) => {
    if (s.score > bestScoreRef.current) {
      bestScoreRef.current = s.score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(s.score));
      } catch {
        // ignore storage errors
      }
    }
    setHud({
      phase: s.phase,
      hp: s.hp,
      score: s.score,
      best: bestScoreRef.current,
      wave: Math.floor(s.elapsed / 15) + 1,
      weapon: s.weapon,
      displayFace: s.rolling ? s.rollDisplayFace : s.weapon,
      rolling: s.rolling,
      cooldownRatio: Math.max(0, Math.min(1, s.rollCooldown / ROLL_COOLDOWN)),
      controlMode: gyroRef.current.active ? 'gyro' : 'auto',
      scatterMode: s.scatterMode,
    });
  }, []);

  const triggerRoll = useCallback(() => {
    void attachGyro();
    const s = stateRef.current;

    if (s.phase === 'idle' || s.phase === 'gameover') {
      const fresh = createInitialState();
      fresh.phase = 'playing';
      fresh.rolling = true;
      fresh.rollTimer = ROLL_ANIM_TIME;
      fresh.rollDisplayFace = randomDieFace();
      fresh.rollCooldown = ROLL_COOLDOWN;
      stateRef.current = fresh;
      syncHud(fresh);
      return;
    }

    if (s.rolling || s.rollCooldown > 0) {
      return;
    }

    s.rolling = true;
    s.rollTimer = ROLL_ANIM_TIME;
    s.rollFaceTick = 0;
    s.rollDisplayFace = randomDieFace();
    s.rollCooldown = ROLL_COOLDOWN;
    syncHud(s);
  }, [attachGyro, syncHud]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        triggerRoll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerRoll]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ARENA_W * dpr;
    canvas.height = ARENA_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const burstParticles = (s: GameState, x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 110;
        const life = 0.25 + Math.random() * 0.25;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 2 + Math.random() * 3,
          color,
          life,
          maxLife: life,
        });
      }
    };

    const spawnEnemy = (s: GameState) => {
      const wave = Math.floor(s.elapsed / 15) + 1;
      const rolePool: GhostRole[] = ['blinky', 'pinky', 'clyde'];
      if (wave >= 2) rolePool.push('inky');
      const role = rolePool[(s.nextEnemyId - 1) % rolePool.length];
      const meta = ROLE_META[role];
      const speedScale = 1 + Math.min(0.6, (wave - 1) * 0.07);

      // Pick a perimeter spawn cell away from the player
      let spawnCol = 0;
      let spawnRow = 0;
      let bestScore = -1;
      for (let attempt = 0; attempt < 6; attempt++) {
        const side = Math.floor(Math.random() * 4);
        let c = 0;
        let r = 0;
        if (side === 0) {
          c = Math.floor(Math.random() * GRID_COLS);
          r = 0;
        } else if (side === 1) {
          c = GRID_COLS - 1;
          r = Math.floor(Math.random() * GRID_ROWS);
        } else if (side === 2) {
          c = Math.floor(Math.random() * GRID_COLS);
          r = GRID_ROWS - 1;
        } else {
          c = 0;
          r = Math.floor(Math.random() * GRID_ROWS);
        }
        const [tx, ty] = tileCenter(c, r);
        const dist = Math.hypot(tx - s.playerX, ty - s.playerY);
        if (dist > bestScore) {
          bestScore = dist;
          spawnCol = c;
          spawnRow = r;
        }
      }

      const [sx, sy] = tileCenter(spawnCol, spawnRow);
      const hp = meta.baseHp + (role === 'inky' ? Math.floor(wave / 3) : 0);
      const initDir = chooseNextCardinalDir(
        {
          id: 0,
          role,
          x: sx,
          y: sy,
          dirX: 0,
          dirY: 0,
          lastDecisionCol: -1,
          lastDecisionRow: -1,
          r: meta.r,
          hp,
          maxHp: hp,
          speed: meta.speed * speedScale,
          color: meta.color,
          stuckTimer: 0,
          hitFlash: 0,
          swordHitCooldown: 0,
        },
        spawnCol,
        spawnRow,
        ...toTile(s.playerX, s.playerY)
      );

      s.enemies.push({
        id: s.nextEnemyId++,
        role,
        x: sx,
        y: sy,
        dirX: initDir[0],
        dirY: initDir[1],
        lastDecisionCol: spawnCol,
        lastDecisionRow: spawnRow,
        r: meta.r,
        hp,
        maxHp: hp,
        speed: meta.speed * speedScale,
        color: meta.color,
        stuckTimer: 0,
        hitFlash: 0,
        swordHitCooldown: 0,
      });
    };

    const findNearest = (s: GameState): Enemy | null => {
      let best: Enemy | null = null;
      let bestDist = Infinity;
      for (const e of s.enemies) {
        const d = Math.hypot(e.x - s.playerX, e.y - s.playerY);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      return best;
    };

    const killDeadEnemies = (s: GameState) => {
      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i];
        if (e.hp <= 0) {
          s.score += e.maxHp >= 3 ? 3 : e.maxHp === 2 ? 2 : 1;
          burstParticles(s, e.x, e.y, e.color, 7);
          s.enemies.splice(i, 1);
        }
      }
    };

    const updatePlayer = (s: GameState, dt: number) => {
      const g = gyroRef.current;
      if (g.active) {
        const mag = Math.hypot(g.x, g.y);
        if (mag > 0.05) {
          const speed = PLAYER_SPEED * 1.45 * Math.min(1, mag);
          const nx = g.x / mag;
          const ny = g.y / mag;
          s.playerX += nx * speed * dt;
          s.playerY += ny * speed * dt;
          s.playerDirX = nx;
          s.playerDirY = ny;
          s.playerAngle = Math.atan2(ny, nx);
        }
      } else {
        s.wanderTimer -= dt;
        if (s.wanderTimer <= 0) {
          s.targetAngle = pickRandomWanderAngle(s.playerX, s.playerY);
          s.wanderTimer = 0.85 + Math.random() * 1.35;
        }
        const diff = normalizeAngle(s.targetAngle - s.playerAngle);
        s.playerAngle += clamp(diff, -3.2 * dt, 3.2 * dt);
        s.playerDirX = Math.cos(s.playerAngle);
        s.playerDirY = Math.sin(s.playerAngle);
        s.playerX += s.playerDirX * PLAYER_SPEED * dt;
        s.playerY += s.playerDirY * PLAYER_SPEED * dt;
      }

      // Clamp to arena and bounce random heading inward
      const minX = PLAYER_R + 8;
      const maxX = ARENA_W - PLAYER_R - 8;
      const minY = PLAYER_R + 8;
      const maxY = ARENA_H - PLAYER_R - 8;
      let bounced = false;
      if (s.playerX < minX) {
        s.playerX = minX;
        s.playerDirX = Math.abs(s.playerDirX);
        bounced = true;
      } else if (s.playerX > maxX) {
        s.playerX = maxX;
        s.playerDirX = -Math.abs(s.playerDirX);
        bounced = true;
      }
      if (s.playerY < minY) {
        s.playerY = minY;
        s.playerDirY = Math.abs(s.playerDirY);
        bounced = true;
      } else if (s.playerY > maxY) {
        s.playerY = maxY;
        s.playerDirY = -Math.abs(s.playerDirY);
        bounced = true;
      }
      if (bounced && !g.active) {
        s.playerAngle = Math.atan2(s.playerDirY, s.playerDirX);
        s.targetAngle = normalizeAngle(s.playerAngle + (Math.random() - 0.5) * 0.8);
        s.wanderTimer = 0.6 + Math.random() * 0.7;
      }
    };

    const update = (s: GameState, dt: number) => {
      if (s.phase !== 'playing') {
        s.swordAngle += dt * 1.4;
        return;
      }

      s.elapsed += dt;
      // Classic Pac-Man style scatter/chase rhythm (16s chase, 4s scatter)
      s.scatterMode = s.elapsed % 20 >= 16;

      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      if (s.rollCooldown > 0) s.rollCooldown = Math.max(0, s.rollCooldown - dt);

      updatePlayer(s, dt);

      if (s.rolling) {
        s.rollTimer -= dt;
        s.rollFaceTick += dt;
        if (s.rollFaceTick >= 0.07) {
          s.rollFaceTick = 0;
          s.rollDisplayFace = randomDieFace();
        }
        if (s.rollTimer <= 0) {
          s.rolling = false;
          s.weapon = randomDieFace();
          s.rollDisplayFace = s.weapon;
          s.fireTimer = 0.05;
          s.rings.push({
            x: s.playerX,
            y: s.playerY,
            r: PLAYER_R,
            maxR: 62,
            timer: 0.32,
            duration: 0.32,
            color: WEAPONS[s.weapon].color,
          });
          syncHud(s);
        }
      }

      // Enemy spawning
      const wave = Math.floor(s.elapsed / 15) + 1;
      const spawnInterval = Math.max(0.55, 1.45 - (wave - 1) * 0.1);
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = spawnInterval;
        spawnEnemy(s);
        if (wave >= 3 && Math.random() < 0.28) spawnEnemy(s);
      }

      // Active weapon auto-fire
      const weapon = s.weapon;
      if (weapon === 3) {
        s.swordAngle += dt * 5.2;
        const swordLen = 84;
        const sx = s.playerX + Math.cos(s.swordAngle) * swordLen;
        const sy = s.playerY + Math.sin(s.swordAngle) * swordLen;
        const sx2 = s.playerX + Math.cos(s.swordAngle + Math.PI) * swordLen;
        const sy2 = s.playerY + Math.sin(s.swordAngle + Math.PI) * swordLen;
        for (const e of s.enemies) {
          if (e.swordHitCooldown > 0) {
            e.swordHitCooldown -= dt;
            continue;
          }
          const hitA = distToSegment(e.x, e.y, s.playerX, s.playerY, sx, sy) < e.r + 10;
          const hitB = distToSegment(e.x, e.y, s.playerX, s.playerY, sx2, sy2) < e.r + 10;
          if (hitA || hitB) {
            e.hp -= 2;
            e.hitFlash = 0.12;
            e.swordHitCooldown = 0.25;
            const ang = Math.atan2(e.y - s.playerY, e.x - s.playerX);
            e.x = clamp(e.x + Math.cos(ang) * 20, e.r, ARENA_W - e.r);
            e.y = clamp(e.y + Math.sin(ang) * 20, e.r, ARENA_H - e.r);
            burstParticles(s, e.x, e.y, '#38bdf8', 4);
          }
        }
      } else {
        s.fireTimer -= dt;
        if (s.fireTimer <= 0 && s.enemies.length > 0) {
          const target = findNearest(s);
          if (target) {
            const baseAngle = Math.atan2(target.y - s.playerY, target.x - s.playerX);
            if (weapon === 1) {
              s.fireTimer = 0.36;
              s.projectiles.push({
                x: s.playerX,
                y: s.playerY,
                vx: Math.cos(baseAngle) * 390,
                vy: Math.sin(baseAngle) * 390,
                r: 5,
                damage: 2,
                color: '#34d399',
                kind: 'bullet',
                life: 1.8,
              });
            } else if (weapon === 2) {
              s.fireTimer = 0.09;
              const spread = (Math.random() - 0.5) * 0.24;
              s.projectiles.push({
                x: s.playerX,
                y: s.playerY,
                vx: Math.cos(baseAngle + spread) * 460,
                vy: Math.sin(baseAngle + spread) * 460,
                r: 4,
                damage: 1,
                color: '#fbbf24',
                kind: 'bullet',
                life: 1.5,
              });
            } else if (weapon === 4) {
              s.fireTimer = 0.48;
              s.projectiles.push({
                x: s.playerX,
                y: s.playerY,
                vx: Math.cos(baseAngle) * 280,
                vy: Math.sin(baseAngle) * 280,
                r: 9,
                damage: 1,
                color: '#ec4899',
                kind: 'gum',
                life: 2.0,
              });
            } else if (weapon === 5) {
              s.fireTimer = 0.65;
              const rayLen = 620;
              const x2 = s.playerX + Math.cos(baseAngle) * rayLen;
              const y2 = s.playerY + Math.sin(baseAngle) * rayLen;
              s.lasers.push({ x1: s.playerX, y1: s.playerY, x2, y2, timer: 0.16, color: '#a78bfa' });
              for (const e of s.enemies) {
                if (distToSegment(e.x, e.y, s.playerX, s.playerY, x2, y2) < e.r + 8) {
                  e.hp -= 3;
                  e.hitFlash = 0.14;
                  burstParticles(s, e.x, e.y, '#a78bfa', 5);
                }
              }
            } else if (weapon === 6) {
              s.fireTimer = 0.95;
              const blastR = 165;
              s.rings.push({
                x: s.playerX,
                y: s.playerY,
                r: PLAYER_R,
                maxR: blastR,
                timer: 0.35,
                duration: 0.35,
                color: '#fb7185',
              });
              for (const e of s.enemies) {
                const d = Math.hypot(e.x - s.playerX, e.y - s.playerY);
                if (d < blastR) {
                  e.hp -= 3;
                  e.hitFlash = 0.15;
                  const ang = Math.atan2(e.y - s.playerY, e.x - s.playerX);
                  e.x = clamp(e.x + Math.cos(ang) * 44, e.r, ARENA_W - e.r);
                  e.y = clamp(e.y + Math.sin(ang) * 44, e.r, ARENA_H - e.r);
                }
              }
            }
          }
        }
      }

      // Update projectiles
      for (let i = s.projectiles.length - 1; i >= 0; i--) {
        const p = s.projectiles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        let hit = false;
        for (const e of s.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
            e.hp -= p.damage;
            e.hitFlash = 0.1;
            if (p.kind === 'gum') {
              e.stuckTimer = 3.2;
              burstParticles(s, p.x, p.y, '#ec4899', 6);
              for (const other of s.enemies) {
                if (Math.hypot(other.x - p.x, other.y - p.y) < 58) {
                  other.stuckTimer = Math.max(other.stuckTimer, 2.2);
                }
              }
            } else {
              burstParticles(s, p.x, p.y, p.color, 3);
            }
            hit = true;
            break;
          }
        }
        if (
          hit ||
          p.life <= 0 ||
          p.x < -30 ||
          p.x > ARENA_W + 30 ||
          p.y < -30 ||
          p.y > ARENA_H + 30
        ) {
          s.projectiles.splice(i, 1);
        }
      }

      killDeadEnemies(s);

      // Update enemies with Pac-Man tile-targeting + optional gyro drift
      const g = gyroRef.current;
      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i];
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

        if (e.stuckTimer > 0) {
          e.stuckTimer = Math.max(0, e.stuckTimer - dt);
        } else {
          const [col, row] = toTile(e.x, e.y);
          const [cx, cy] = tileCenter(col, row);
          const nearCenter = Math.hypot(e.x - cx, e.y - cy) <= Math.max(6, e.speed * dt + 2);
          if (nearCenter && (col !== e.lastDecisionCol || row !== e.lastDecisionRow)) {
            const [tCol, tRow] = getGhostTargetTile(s, e);
            const [ndx, ndy] = chooseNextCardinalDir(e, col, row, tCol, tRow);
            e.dirX = ndx;
            e.dirY = ndy;
            e.lastDecisionCol = col;
            e.lastDecisionRow = row;
          }

          // Move along chosen cardinal direction while gently centering on the grid lane
          let vx = e.dirX * e.speed;
          let vy = e.dirY * e.speed;
          if (e.dirX !== 0) {
            vy += clamp((cy - e.y) * 5, -e.speed * 0.6, e.speed * 0.6);
          } else {
            vx += clamp((cx - e.x) * 5, -e.speed * 0.6, e.speed * 0.6);
          }

          // Phone tilt shifts enemy flow too
          if (g.active) {
            vx += g.x * 42;
            vy += g.y * 42;
          }

          e.x = clamp(e.x + vx * dt, e.r + 2, ARENA_W - e.r - 2);
          e.y = clamp(e.y + vy * dt, e.r + 2, ARENA_H - e.r - 2);
        }

        if (Math.hypot(e.x - s.playerX, e.y - s.playerY) < e.r + PLAYER_R) {
          if (s.invulnTimer <= 0) {
            s.hp -= 1;
            s.invulnTimer = 0.7;
            burstParticles(s, s.playerX, s.playerY, '#ffffff', 10);
            s.rings.push({
              x: s.playerX,
              y: s.playerY,
              r: PLAYER_R,
              maxR: 75,
              timer: 0.25,
              duration: 0.25,
              color: '#ff0f7b',
            });
          }
          s.enemies.splice(i, 1);
          if (s.hp <= 0) {
            s.hp = 0;
            s.phase = 'gameover';
            syncHud(s);
            break;
          }
        }
      }

      // Effects
      for (let i = s.lasers.length - 1; i >= 0; i--) {
        s.lasers[i].timer -= dt;
        if (s.lasers[i].timer <= 0) s.lasers.splice(i, 1);
      }
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const ring = s.rings[i];
        ring.timer -= dt;
        const progress = 1 - ring.timer / ring.duration;
        ring.r = PLAYER_R + (ring.maxR - PLAYER_R) * Math.max(0, progress);
        if (ring.timer <= 0) s.rings.splice(i, 1);
      }
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
    };

    const draw = (s: GameState) => {
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // 2D Grid
      ctx.strokeStyle = '#18181f';
      ctx.lineWidth = 1;
      for (let x = 0; x <= ARENA_W; x += CELL_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, ARENA_H);
        ctx.stroke();
      }
      for (let y = 0; y <= ARENA_H; y += CELL_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(ARENA_W, y + 0.5);
        ctx.stroke();
      }

      // Ring effects
      for (const ring of s.rings) {
        const alpha = Math.max(0, ring.timer / ring.duration);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Laser beams
      for (const laser of s.lasers) {
        const alpha = Math.max(0, laser.timer / 0.16);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = laser.color;
        ctx.lineWidth = 8 * alpha;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(laser.x1, laser.y1);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.moveTo(laser.x1, laser.y1);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Spinning sword
      if (s.phase === 'playing' && s.weapon === 3) {
        const swordLen = 84;
        ctx.save();
        ctx.translate(s.playerX, s.playerY);
        ctx.rotate(s.swordAngle);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-swordLen, 0);
        ctx.lineTo(swordLen, 0);
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-swordLen + 4, 0);
        ctx.lineTo(swordLen - 4, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Projectiles
      for (const p of s.projectiles) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.kind === 'gum') {
          ctx.strokeStyle = '#fbcfe8';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Enemies (colorful Pac-Man style dots)
      for (const e of s.enemies) {
        if (e.stuckTimer > 0) {
          ctx.fillStyle = 'rgba(236, 72, 153, 0.34)';
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
        if (e.stuckTimer > 0) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = '#fbcfe8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          // Tiny facing dot so grid direction reads clearly
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.beginPath();
          ctx.arc(e.x + e.dirX * (e.r * 0.45), e.y + e.dirY * (e.r * 0.45), 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Player dot with weapon ring and facing pip
      const playerColor = s.phase === 'playing' ? WEAPONS[s.weapon].color : '#38bdf8';
      ctx.save();
      if (s.invulnTimer > 0 && Math.floor(s.invulnTimer * 18) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(s.playerX, s.playerY, PLAYER_R + 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.playerX, s.playerY, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = playerColor;
      ctx.lineWidth = 4;
      ctx.stroke();
      // Facing indicator
      ctx.fillStyle = playerColor;
      ctx.beginPath();
      ctx.arc(
        s.playerX + s.playerDirX * (PLAYER_R * 0.52),
        s.playerY + s.playerDirY * (PLAYER_R * 0.52),
        3.2,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      // Particles
      for (const pt of s.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Overlay message for idle / game over
      if (s.phase !== 'playing') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
        ctx.fillStyle = '#f5f5f5';
        ctx.font = '700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          s.phase === 'idle' ? 'Dice Defense' : 'Game Over',
          START_X,
          START_Y - 12
        );
        ctx.fillStyle = '#d4d4d8';
        ctx.font = '400 15px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(
          s.phase === 'idle'
            ? 'One button rolls a die. Player wanders or follows phone tilt.'
            : `Score: ${s.score}  |  Best: ${bestScoreRef.current}`,
          START_X,
          START_Y + 20
        );
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = stateRef.current;
      update(s, dt);
      draw(s);

      hudTick += dt;
      if (hudTick >= 0.08) {
        hudTick = 0;
        syncHud(s);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  const activeWeapon = WEAPONS[hud.displayFace];
  const buttonDisabled = hud.phase === 'playing' && (hud.rolling || hud.cooldownRatio > 0);
  const buttonLabel =
    hud.phase === 'idle'
      ? 'Start & Roll Die'
      : hud.phase === 'gameover'
      ? 'Play Again'
      : hud.rolling
      ? 'Rolling...'
      : hud.cooldownRatio > 0
      ? 'Recharging...'
      : 'Roll Die';

  return (
    <div className="game-section">
      <h2>Dice Defense</h2>
      <p className="game-subtitle">
        One button rolls the die to swap your auto-weapon. Desktop wanders at random; phones tilt with the gyro to steer the player and shift enemies.
      </p>

      <div className="game-shell">
        <div className="game-hud">
          <div className="hud-stat">
            <span className="hud-label">Score</span>
            <span className="hud-value">{hud.score}</span>
          </div>
          <div className="hud-stat">
            <span className="hud-label">Best</span>
            <span className="hud-value">{hud.best}</span>
          </div>
          <div className="hud-stat">
            <span className="hud-label">Wave</span>
            <span className="hud-value">{hud.wave}</span>
          </div>
          <div className="hud-stat">
            <span className="hud-label">Move</span>
            <span className="hud-pill">{hud.controlMode === 'gyro' ? 'Tilt' : 'Auto'}</span>
          </div>
          <div className="hud-stat hud-hp">
            <span className="hud-label">HP</span>
            <span className="hp-dots" aria-label={`${hud.hp} of ${MAX_HP} HP`}>
              {Array.from({ length: MAX_HP }).map((_, i) => (
                <span key={i} className={`hp-dot ${i < hud.hp ? 'alive' : ''}`} />
              ))}
            </span>
          </div>
        </div>

        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            className="game-canvas"
            aria-label="2D grid game arena"
          />
        </div>

        <div className="game-controls">
          <div className="weapon-readout">
            <DieIcon
              face={hud.displayFace}
              color={activeWeapon.color}
              rolling={hud.rolling}
            />
            <div>
              <div className="weapon-name" style={{ color: activeWeapon.color }}>
                {hud.phase === 'idle' ? 'Roll to equip' : activeWeapon.name}
              </div>
              <div className="weapon-summary">
                {hud.phase === 'idle'
                  ? 'Enemies use Pac-Man ghost roles: chase, ambush, flank, and scatter.'
                  : activeWeapon.summary}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="roll-button"
            onClick={triggerRoll}
            disabled={buttonDisabled}
          >
            {hud.phase === 'playing' && hud.cooldownRatio > 0 && (
              <span
                className="roll-cooldown-fill"
                style={{ width: `${(1 - hud.cooldownRatio) * 100}%` }}
              />
            )}
            <span className="roll-button-text">{buttonLabel}</span>
          </button>
        </div>
      </div>
      <footer className="game-footer">
        <a href="https://ankur2753.github.io/portfolio/" rel="noopener noreferrer">
          Back to Portfolio
        </a>
      </footer>
    </div>
  );
};

export default App;
