import React, { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

type WeaponId = 1 | 2 | 3 | 4 | 5 | 6;
type GamePhase = 'idle' | 'playing' | 'dying' | 'gameover';
type GhostRole = 'blinky' | 'pinky' | 'inky' | 'clyde';
type ControlMode = 'auto' | 'gyro';
type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Very Rare';
type PickupKind = 'health' | 'shield' | 'overclock';

interface WeaponDef {
  id: WeaponId;
  name: string;
  color: string;
  rarity: Rarity;
  weight: number;
  fireDrain: number;
  summary: string;
}

const WEAPONS: Record<WeaponId, WeaponDef> = {
  1: {
    id: 1,
    name: 'Pea Shooter',
    color: '#34d399',
    rarity: 'Common',
    weight: 26,
    fireDrain: 1.05,
    summary: 'Steady auto-aim shots. Release Fire near pickups!',
  },
  2: {
    id: 2,
    name: 'Machine Gun',
    color: '#fbbf24',
    rarity: 'Uncommon',
    weight: 18,
    fireDrain: 0.42,
    summary: 'Rapid spray. Easy to shatter pickups if held blindly.',
  },
  3: {
    id: 3,
    name: 'Spinning Sword',
    color: '#38bdf8',
    rarity: 'Uncommon',
    weight: 18,
    fireDrain: 3.2,
    summary: 'Hold Fire to spin blade; release to let pickups in.',
  },
  4: {
    id: 4,
    name: 'Bubblegum',
    color: '#ec4899',
    rarity: 'Common',
    weight: 26,
    fireDrain: 1.35,
    summary: 'Sticky pink globs freeze dots (still breaks pickups).',
  },
  5: {
    id: 5,
    name: 'Laser Beam',
    color: '#a78bfa',
    rarity: 'Very Rare',
    weight: 4,
    fireDrain: 2.6,
    summary: 'Rare piercing beam. Aim carefully around pickups!',
  },
  6: {
    id: 6,
    name: 'Nova Burst',
    color: '#fb7185',
    rarity: 'Rare',
    weight: 8,
    fireDrain: 3.4,
    summary: 'Shockwave ring. Wait before pulsing near pickups!',
  },
};

const WEAPON_IDS: WeaponId[] = [1, 2, 3, 4, 5, 6];

const PICKUP_META: Record<PickupKind, { color: string; r: number; speed: number }> = {
  health: { color: '#4ade80', r: 11, speed: 44 },
  shield: { color: '#facc15', r: 11, speed: 40 },
  overclock: { color: '#67e8f9', r: 11, speed: 48 },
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
const SWAP_MIN = 10.0;
const SWAP_MAX = 13.0;
const IDLE_SWAP_DRAIN_RATE = 0.18;
const ROLL_ANIM_TIME = 0.48;
const DYING_DURATION = 1.05;
const BEST_SCORE_KEY = 'portfolio_dice_game_best';
const CARDINAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const ROLE_META: Record<GhostRole, { color: string; r: number; speed: number; baseHp: number }> = {
  blinky: { color: '#fb7185', r: 11, speed: 62, baseHp: 2 },
  pinky: { color: '#f9a8d4', r: 11, speed: 66, baseHp: 2 },
  inky: { color: '#2dd4bf', r: 12, speed: 58, baseHp: 3 },
  clyde: { color: '#fbbf24', r: 9, speed: 74, baseHp: 1 },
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

interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  r: number;
  color: string;
  speed: number;
  pulse: number;
  life: number;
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

interface FloatingText {
  x: number;
  y: number;
  text: string;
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
  swapTimer: number;
  swapDuration: number;
  rolling: boolean;
  rollTimer: number;
  rollDisplayFace: WeaponId;
  rollFaceTick: number;
  fireHeld: boolean;
  fireBufferTimer: number;
  fireCooldown: number;
  spawnTimer: number;
  pickupTimer: number;
  lastWave: number;
  shieldTimer: number;
  overclockTimer: number;
  swordAngle: number;
  nextEnemyId: number;
  nextPickupId: number;
  invulnTimer: number;
  dyingTimer: number;
  gameoverRevealTimer: number;
  enemies: Enemy[];
  pickups: Pickup[];
  projectiles: Projectile[];
  lasers: LaserEffect[];
  rings: RingEffect[];
  particles: Particle[];
  texts: FloatingText[];
}

function randomSwapDuration(): number {
  return SWAP_MIN + Math.random() * (SWAP_MAX - SWAP_MIN);
}

function rollWeightedWeapon(exclude?: WeaponId): WeaponId {
  const pool = exclude ? WEAPON_IDS.filter((id) => id !== exclude) : WEAPON_IDS;
  const totalWeight = pool.reduce((sum, id) => sum + WEAPONS[id].weight, 0);
  let pick = Math.random() * totalWeight;
  for (const id of pool) {
    pick -= WEAPONS[id].weight;
    if (pick <= 0) return id;
  }
  return pool[0];
}

function randomDisplayFace(): WeaponId {
  return (Math.floor(Math.random() * 6) + 1) as WeaponId;
}

function createInitialState(): GameState {
  const startAngle = Math.random() * Math.PI * 2;
  const firstWeapon = rollWeightedWeapon();
  const swapDuration = randomSwapDuration();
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
    weapon: firstWeapon,
    swapTimer: swapDuration,
    swapDuration,
    rolling: false,
    rollTimer: 0,
    rollDisplayFace: firstWeapon,
    rollFaceTick: 0,
    fireHeld: false,
    fireBufferTimer: 0,
    fireCooldown: 0,
    spawnTimer: 0.9,
    pickupTimer: 5.0,
    lastWave: 1,
    shieldTimer: 0,
    overclockTimer: 0,
    swordAngle: 0,
    nextEnemyId: 1,
    nextPickupId: 1,
    invulnTimer: 0,
    dyingTimer: 0,
    gameoverRevealTimer: 0,
    enemies: [],
    pickups: [],
    projectiles: [],
    lasers: [],
    rings: [],
    particles: [],
    texts: [],
  };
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
  const [eCol, eRow] = toTile(e.x, e.y);
  const distToPlayer = Math.hypot(pCol - eCol, pRow - eRow);

  if (distToPlayer <= 2.2) {
    return [pCol, pRow];
  }

  if (e.role === 'blinky') {
    return [pCol, pRow];
  }

  if (e.role === 'pinky') {
    const lead = distToPlayer > 5 ? 3 : 2;
    return [
      clamp(Math.round(pCol + s.playerDirX * lead), 0, GRID_COLS - 1),
      clamp(Math.round(pRow + s.playerDirY * lead), 0, GRID_ROWS - 1),
    ];
  }

  if (e.role === 'inky') {
    const pivotCol = pCol + s.playerDirX * 1.5;
    const pivotRow = pRow + s.playerDirY * 1.5;
    const anchor = s.enemies.find((other) => other.role === 'blinky' && other.id !== e.id);
    const [aCol, aRow] = anchor
      ? toTile(anchor.x, anchor.y)
      : [Math.floor(GRID_COLS / 2), Math.floor(GRID_ROWS / 2)];
    const rawOffX = clamp(pivotCol + (pivotCol - aCol) - pCol, -3, 3);
    const rawOffY = clamp(pivotRow + (pivotRow - aRow) - pRow, -3, 3);
    return [
      clamp(Math.round(pCol + rawOffX), 0, GRID_COLS - 1),
      clamp(Math.round(pRow + rawOffY), 0, GRID_ROWS - 1),
    ];
  }

  if (distToPlayer > 4.5) {
    return [pCol, pRow];
  }
  const side = e.id % 2 === 0 ? 1 : -1;
  return [
    clamp(Math.round(pCol - s.playerDirY * 2 * side), 0, GRID_COLS - 1),
    clamp(Math.round(pRow + s.playerDirX * 2 * side), 0, GRID_ROWS - 1),
  ];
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
    swapRatio: 1,
    displayFace: 1 as WeaponId,
    rolling: false,
    firing: false,
    shieldActive: false,
    overclockActive: false,
    controlMode: 'auto' as ControlMode,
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
      swapRatio: s.swapDuration > 0 ? clamp(s.swapTimer / s.swapDuration, 0, 1) : 0,
      displayFace: s.rolling ? s.rollDisplayFace : s.weapon,
      rolling: s.rolling,
      firing: s.phase === 'playing' && s.fireHeld,
      shieldActive: s.shieldTimer > 0,
      overclockActive: s.overclockTimer > 0,
      controlMode: gyroRef.current.active ? 'gyro' : 'auto',
    });
  }, []);

  const pressFire = useCallback(() => {
    void attachGyro();
    const s = stateRef.current;

    if (s.phase === 'dying') {
      return;
    }

    if (s.phase === 'idle' || s.phase === 'gameover') {
      const fresh = createInitialState();
      fresh.phase = 'playing';
      fresh.rolling = true;
      fresh.rollTimer = ROLL_ANIM_TIME;
      fresh.rollDisplayFace = randomDisplayFace();
      fresh.fireHeld = false;
      stateRef.current = fresh;
      syncHud(fresh);
      return;
    }

    s.fireHeld = true;
    s.fireBufferTimer = 0.16;
    syncHud(s);
  }, [attachGyro, syncHud]);

  const releaseFire = useCallback(() => {
    const s = stateRef.current;
    if (s.fireHeld) {
      s.fireHeld = false;
      syncHud(s);
    }
  }, [syncHud]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        if (!e.repeat) {
          pressFire();
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        releaseFire();
      }
    };
    const handleBlur = () => releaseFire();
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [pressFire, releaseFire]);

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

    const addText = (s: GameState, x: number, y: number, text: string, color: string) => {
      s.texts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    };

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

    const destroyPickup = (s: GameState, index: number) => {
      const pk = s.pickups[index];
      burstParticles(s, pk.x, pk.y, pk.color, 6);
      burstParticles(s, pk.x, pk.y, '#ef4444', 5);
      s.rings.push({
        x: pk.x,
        y: pk.y,
        r: pk.r,
        maxR: 34,
        timer: 0.22,
        duration: 0.22,
        color: '#ef4444',
      });
      addText(s, pk.x, pk.y - 12, 'DESTROYED', '#fca5a5');
      s.pickups.splice(index, 1);
    };

    const collectPickup = (s: GameState, index: number) => {
      const pk = s.pickups[index];
      burstParticles(s, pk.x, pk.y, pk.color, 10);
      s.rings.push({
        x: s.playerX,
        y: s.playerY,
        r: PLAYER_R,
        maxR: 48,
        timer: 0.3,
        duration: 0.3,
        color: pk.color,
      });
      if (pk.kind === 'health') {
        if (s.hp < MAX_HP) {
          s.hp += 1;
          addText(s, pk.x, pk.y - 14, '+1 HP', '#4ade80');
        } else {
          s.score += 5;
          addText(s, pk.x, pk.y - 14, '+5 BONUS', '#4ade80');
        }
      } else if (pk.kind === 'shield') {
        s.shieldTimer = 4.5;
        addText(s, pk.x, pk.y - 14, 'SHIELD', '#facc15');
      } else {
        s.overclockTimer = 5.0;
        s.score += 10;
        addText(s, pk.x, pk.y - 14, '2X FIRE +10', '#67e8f9');
      }
      s.pickups.splice(index, 1);
      syncHud(s);
    };

    const pickEdgeSpawn = (s: GameState): [number, number] => {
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
      return [spawnCol, spawnRow];
    };

    const spawnPickup = (s: GameState) => {
      if (s.pickups.length >= 2) return;
      const roll = Math.random();
      const kind: PickupKind =
        s.hp < MAX_HP && roll < 0.48
          ? 'health'
          : roll < 0.72
          ? 'shield'
          : 'overclock';
      const meta = PICKUP_META[kind];
      // Spawn near an active enemy if possible so pickups mix right into the swarm
      let x = 0;
      let y = 0;
      if (s.enemies.length > 0 && Math.random() < 0.65) {
        const host = s.enemies[Math.floor(Math.random() * s.enemies.length)];
        const ang = Math.random() * Math.PI * 2;
        x = clamp(host.x + Math.cos(ang) * 28, meta.r + 8, ARENA_W - meta.r - 8);
        y = clamp(host.y + Math.sin(ang) * 28, meta.r + 8, ARENA_H - meta.r - 8);
      } else {
        const [c, r] = pickEdgeSpawn(s);
        [x, y] = tileCenter(c, r);
      }
      s.pickups.push({
        id: s.nextPickupId++,
        kind,
        x,
        y,
        r: meta.r,
        color: meta.color,
        speed: meta.speed,
        pulse: Math.random() * Math.PI * 2,
        life: 14,
      });
    };

    const spawnEnemy = (s: GameState) => {
      const wave = Math.floor(s.elapsed / 15) + 1;
      const rolePool: GhostRole[] = wave === 1 ? ['blinky', 'clyde'] : ['blinky', 'pinky', 'clyde', 'inky'];
      const role = rolePool[(s.nextEnemyId - 1) % rolePool.length];
      const meta = ROLE_META[role];
      const speedScale = wave === 1 ? 0.82 : 1 + Math.min(0.65, (wave - 2) * 0.09);
      const [spawnCol, spawnRow] = pickEdgeSpawn(s);
      const [sx, sy] = tileCenter(spawnCol, spawnRow);
      const hp = meta.baseHp + Math.floor((wave - 1) / (role === 'inky' ? 2 : 4));
      const enemy: Enemy = {
        id: s.nextEnemyId++,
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
      };
      const initDir = chooseNextCardinalDir(enemy, spawnCol, spawnRow, ...toTile(s.playerX, s.playerY));
      enemy.dirX = initDir[0];
      enemy.dirY = initDir[1];
      enemy.lastDecisionCol = spawnCol;
      enemy.lastDecisionRow = spawnRow;
      s.enemies.push(enemy);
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

    const fireCurrentWeapon = (s: GameState) => {
      const target = findNearest(s);
      const baseAngle = target
        ? Math.atan2(target.y - s.playerY, target.x - s.playerX)
        : s.playerAngle;
      const speedMult = s.overclockTimer > 0 ? 0.52 : 1;

      if (s.weapon === 1) {
        s.fireCooldown = 0.3 * speedMult;
        s.swapTimer = Math.max(0, s.swapTimer - WEAPONS[1].fireDrain);
        s.projectiles.push({
          x: s.playerX,
          y: s.playerY,
          vx: Math.cos(baseAngle) * 390,
          vy: Math.sin(baseAngle) * 390,
          r: 5,
          damage: 1,
          color: '#34d399',
          kind: 'bullet',
          life: 1.4,
        });
      } else if (s.weapon === 2) {
        s.fireCooldown = 0.11 * speedMult;
        s.swapTimer = Math.max(0, s.swapTimer - WEAPONS[2].fireDrain);
        const spread = (Math.random() - 0.5) * 0.3;
        s.projectiles.push({
          x: s.playerX,
          y: s.playerY,
          vx: Math.cos(baseAngle + spread) * 435,
          vy: Math.sin(baseAngle + spread) * 435,
          r: 4,
          damage: 1,
          color: '#fbbf24',
          kind: 'bullet',
          life: 0.9,
        });
      } else if (s.weapon === 4) {
        s.fireCooldown = 0.45 * speedMult;
        s.swapTimer = Math.max(0, s.swapTimer - WEAPONS[4].fireDrain);
        s.projectiles.push({
          x: s.playerX,
          y: s.playerY,
          vx: Math.cos(baseAngle) * 280,
          vy: Math.sin(baseAngle) * 280,
          r: 8,
          damage: 1,
          color: '#ec4899',
          kind: 'gum',
          life: 1.6,
        });
      } else if (s.weapon === 5) {
        s.fireCooldown = 0.72 * speedMult;
        s.swapTimer = Math.max(0, s.swapTimer - WEAPONS[5].fireDrain);
        const rayLen = 400;
        const x2 = s.playerX + Math.cos(baseAngle) * rayLen;
        const y2 = s.playerY + Math.sin(baseAngle) * rayLen;
        s.lasers.push({ x1: s.playerX, y1: s.playerY, x2, y2, timer: 0.16, color: '#a78bfa' });
        for (const e of s.enemies) {
          if (distToSegment(e.x, e.y, s.playerX, s.playerY, x2, y2) < e.r + 7) {
            e.hp -= 2;
            e.hitFlash = 0.14;
            burstParticles(s, e.x, e.y, '#a78bfa', 5);
          }
        }
        for (let i = s.pickups.length - 1; i >= 0; i--) {
          const pk = s.pickups[i];
          if (distToSegment(pk.x, pk.y, s.playerX, s.playerY, x2, y2) < pk.r + 7) {
            destroyPickup(s, i);
          }
        }
      } else if (s.weapon === 6) {
        s.fireCooldown = 1.1 * speedMult;
        s.swapTimer = Math.max(0, s.swapTimer - WEAPONS[6].fireDrain);
        const blastR = 120;
        s.rings.push({
          x: s.playerX,
          y: s.playerY,
          r: PLAYER_R,
          maxR: blastR,
          timer: 0.32,
          duration: 0.32,
          color: '#fb7185',
        });
        for (const e of s.enemies) {
          const d = Math.hypot(e.x - s.playerX, e.y - s.playerY);
          if (d < blastR) {
            e.hp -= 2;
            e.hitFlash = 0.15;
            const ang = Math.atan2(e.y - s.playerY, e.x - s.playerX);
            e.x = clamp(e.x + Math.cos(ang) * 24, e.r + 2, ARENA_W - e.r - 2);
            e.y = clamp(e.y + Math.sin(ang) * 24, e.r + 2, ARENA_H - e.r - 2);
            e.lastDecisionCol = -1;
            e.lastDecisionRow = -1;
          }
        }
        for (let i = s.pickups.length - 1; i >= 0; i--) {
          const pk = s.pickups[i];
          if (Math.hypot(pk.x - s.playerX, pk.y - s.playerY) < blastR) {
            destroyPickup(s, i);
          }
        }
      }
    };

    const update = (s: GameState, dt: number) => {
      // Keep rings, particles, and floating text animating during dying and gameover
      const updateVisualEffects = () => {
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
        for (let i = s.texts.length - 1; i >= 0; i--) {
          const t = s.texts[i];
          t.y -= 28 * dt;
          t.life -= dt;
          if (t.life <= 0) s.texts.splice(i, 1);
        }
      };

      if (s.phase === 'dying') {
        s.dyingTimer -= dt;
        // Pull every enemy tightly onto the player within ~1s
        for (const e of s.enemies) {
          e.stuckTimer = 0;
          e.hitFlash = 0;
          const dx = s.playerX - e.x;
          const dy = s.playerY - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const swarmSpeed = Math.max(190, dist * 4.2);
            const step = Math.min(dist, swarmSpeed * dt);
            e.x += (dx / dist) * step;
            e.y += (dy / dist) * step;
            e.dirX = dx / dist;
            e.dirY = dy / dist;
          }
        }
        updateVisualEffects();
        if (s.dyingTimer <= 0) {
          // Blast the player and kill every enemy visually (score stays unchanged)
          for (const e of s.enemies) {
            burstParticles(s, e.x, e.y, e.color, 9);
          }
          s.enemies = [];
          burstParticles(s, s.playerX, s.playerY, '#ffffff', 22);
          burstParticles(s, s.playerX, s.playerY, '#ff0f7b', 18);
          burstParticles(s, s.playerX, s.playerY, '#f89b29', 14);
          s.rings.push({
            x: s.playerX,
            y: s.playerY,
            r: PLAYER_R,
            maxR: 380,
            timer: 0.55,
            duration: 0.55,
            color: '#ffffff',
          });
          s.rings.push({
            x: s.playerX,
            y: s.playerY,
            r: PLAYER_R,
            maxR: 260,
            timer: 0.45,
            duration: 0.45,
            color: '#ff0f7b',
          });
          s.phase = 'gameover';
          s.gameoverRevealTimer = 0;
          syncHud(s);
        }
        return;
      }

      if (s.phase === 'gameover') {
        s.gameoverRevealTimer = Math.min(1, s.gameoverRevealTimer + dt * 2.2);
        updateVisualEffects();
        return;
      }

      if (s.phase !== 'playing') {
        s.swordAngle += dt * 1.4;
        return;
      }

      s.elapsed += dt;
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      if (s.shieldTimer > 0) s.shieldTimer = Math.max(0, s.shieldTimer - dt);
      if (s.overclockTimer > 0) s.overclockTimer = Math.max(0, s.overclockTimer - dt);
      if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);
      if (s.fireBufferTimer > 0) s.fireBufferTimer = Math.max(0, s.fireBufferTimer - dt);

      updatePlayer(s, dt);

      // Automatic random weapon swap
      if (s.rolling) {
        s.rollTimer -= dt;
        s.rollFaceTick += dt;
        if (s.rollFaceTick >= 0.07) {
          s.rollFaceTick = 0;
          s.rollDisplayFace = randomDisplayFace();
        }
        if (s.rollTimer <= 0) {
          s.rolling = false;
          const next = rollWeightedWeapon(s.weapon);
          s.weapon = next;
          s.rollDisplayFace = next;
          s.swapDuration = randomSwapDuration();
          s.swapTimer = s.swapDuration;
          s.fireCooldown = 0.05;
          s.rings.push({
            x: s.playerX,
            y: s.playerY,
            r: PLAYER_R,
            maxR: 54,
            timer: 0.3,
            duration: 0.3,
            color: WEAPONS[next].color,
          });
          syncHud(s);
        }
      } else {
        s.swapTimer -= dt * IDLE_SWAP_DRAIN_RATE;
        if (s.swapTimer <= 0) {
          s.rolling = true;
          s.rollTimer = ROLL_ANIM_TIME;
          s.rollFaceTick = 0;
          s.rollDisplayFace = randomDisplayFace();
          syncHud(s);
        }
      }

      // Enemy & pickup spawning (gentle Wave 1, horde starts Wave 2)
      const wave = Math.floor(s.elapsed / 15) + 1;
      if (wave > s.lastWave) {
        s.lastWave = wave;
        addText(
          s,
          s.playerX,
          Math.max(24, s.playerY - 26),
          wave === 2 ? 'WAVE 2 - HORDE!' : `WAVE ${wave}`,
          '#fbbf24'
        );
      }
      const spawnInterval =
        wave === 1 ? 2.0 : Math.max(0.45, 1.15 - (wave - 2) * 0.11);
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = spawnInterval;
        if (wave === 1) {
          if (s.enemies.length < 5) spawnEnemy(s);
        } else {
          spawnEnemy(s);
          if (Math.random() < Math.min(0.6, 0.22 + (wave - 2) * 0.1)) {
            spawnEnemy(s);
          }
        }
      }

      s.pickupTimer -= dt;
      if (s.pickupTimer <= 0) {
        s.pickupTimer = 7.0 + Math.random() * 4.5;
        spawnPickup(s);
      }

      // Manual firing
      const wantsFire = s.fireHeld || s.fireBufferTimer > 0;
      if (s.weapon === 3) {
        if (wantsFire) {
          s.swordAngle += dt * (s.overclockTimer > 0 ? 11.2 : 7.8);
          s.swapTimer = Math.max(0, s.swapTimer - dt * WEAPONS[3].fireDrain);
          const swordLen = 68;
          const sx = s.playerX + Math.cos(s.swordAngle) * swordLen;
          const sy = s.playerY + Math.sin(s.swordAngle) * swordLen;
          const sx2 = s.playerX + Math.cos(s.swordAngle + Math.PI) * swordLen;
          const sy2 = s.playerY + Math.sin(s.swordAngle + Math.PI) * swordLen;
          for (const e of s.enemies) {
            if (e.swordHitCooldown > 0) {
              e.swordHitCooldown -= dt;
              continue;
            }
            const hitA = distToSegment(e.x, e.y, s.playerX, s.playerY, sx, sy) < e.r + 8;
            const hitB = distToSegment(e.x, e.y, s.playerX, s.playerY, sx2, sy2) < e.r + 8;
            if (hitA || hitB) {
              e.hp -= 1;
              e.hitFlash = 0.12;
              e.swordHitCooldown = 0.3;
              const ang = Math.atan2(e.y - s.playerY, e.x - s.playerX);
              e.x = clamp(e.x + Math.cos(ang) * 14, e.r + 2, ARENA_W - e.r - 2);
              e.y = clamp(e.y + Math.sin(ang) * 14, e.r + 2, ARENA_H - e.r - 2);
              e.lastDecisionCol = -1;
              e.lastDecisionRow = -1;
              burstParticles(s, e.x, e.y, '#38bdf8', 4);
            }
          }
          for (let i = s.pickups.length - 1; i >= 0; i--) {
            const pk = s.pickups[i];
            const hitA = distToSegment(pk.x, pk.y, s.playerX, s.playerY, sx, sy) < pk.r + 8;
            const hitB = distToSegment(pk.x, pk.y, s.playerX, s.playerY, sx2, sy2) < pk.r + 8;
            if (hitA || hitB) {
              destroyPickup(s, i);
            }
          }
        } else {
          for (const e of s.enemies) {
            if (e.swordHitCooldown > 0) e.swordHitCooldown = Math.max(0, e.swordHitCooldown - dt);
          }
        }
      } else if (wantsFire && s.fireCooldown <= 0 && !s.rolling) {
        fireCurrentWeapon(s);
        s.fireBufferTimer = 0;
      }

      // Update projectiles (can destroy friendly pickups!)
      for (let i = s.projectiles.length - 1; i >= 0; i--) {
        const p = s.projectiles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        let hit = false;

        for (let j = s.pickups.length - 1; j >= 0; j--) {
          const pk = s.pickups[j];
          if (Math.hypot(pk.x - p.x, pk.y - p.y) < pk.r + p.r) {
            destroyPickup(s, j);
            hit = true;
            break;
          }
        }

        if (!hit) {
          for (const e of s.enemies) {
            if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
              e.hp -= p.damage;
              e.hitFlash = 0.1;
              if (p.kind === 'gum') {
                e.stuckTimer = 2.4;
                burstParticles(s, p.x, p.y, '#ec4899', 6);
                for (const other of s.enemies) {
                  if (Math.hypot(other.x - p.x, other.y - p.y) < 48) {
                    other.stuckTimer = Math.max(other.stuckTimer, 1.8);
                  }
                }
              } else {
                burstParticles(s, p.x, p.y, p.color, 3);
              }
              hit = true;
              break;
            }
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

      // Update pickups (drift toward player to reward trigger discipline)
      for (let i = s.pickups.length - 1; i >= 0; i--) {
        const pk = s.pickups[i];
        pk.pulse += dt * 4.5;
        pk.life -= dt;
        const ang = Math.atan2(s.playerY - pk.y, s.playerX - pk.x);
        pk.x = clamp(pk.x + Math.cos(ang) * pk.speed * dt, pk.r + 6, ARENA_W - pk.r - 6);
        pk.y = clamp(pk.y + Math.sin(ang) * pk.speed * dt, pk.r + 6, ARENA_H - pk.r - 6);

        if (Math.hypot(pk.x - s.playerX, pk.y - s.playerY) < pk.r + PLAYER_R + 2) {
          collectPickup(s, i);
        } else if (pk.life <= 0) {
          s.pickups.splice(i, 1);
        }
      }

      // Update enemies
      const g = gyroRef.current;
      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i];
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

        if (e.stuckTimer > 0) {
          e.stuckTimer = Math.max(0, e.stuckTimer - dt);
        } else {
          const [col, row] = toTile(e.x, e.y);
          const [cx, cy] = tileCenter(col, row);
          const nearCenter = Math.hypot(e.x - cx, e.y - cy) <= Math.max(8, e.speed * dt + 3);
          const needsInitial = e.lastDecisionCol === -1 || e.lastDecisionRow === -1;
          if (needsInitial || (nearCenter && (col !== e.lastDecisionCol || row !== e.lastDecisionRow))) {
            const [tCol, tRow] = getGhostTargetTile(s, e);
            const [ndx, ndy] = chooseNextCardinalDir(e, col, row, tCol, tRow);
            e.dirX = ndx;
            e.dirY = ndy;
            e.lastDecisionCol = col;
            e.lastDecisionRow = row;
          }

          let vx = e.dirX * e.speed;
          let vy = e.dirY * e.speed;
          if (e.dirX !== 0) {
            vy += clamp((cy - e.y) * 4.5, -e.speed * 0.55, e.speed * 0.55);
          } else {
            vx += clamp((cx - e.x) * 4.5, -e.speed * 0.55, e.speed * 0.55);
          }

          if (g.active) {
            vx += g.x * 36;
            vy += g.y * 36;
          }

          e.x = clamp(e.x + vx * dt, e.r + 2, ARENA_W - e.r - 2);
          e.y = clamp(e.y + vy * dt, e.r + 2, ARENA_H - e.r - 2);
        }
      }

      // Soft separation
      for (let i = 0; i < s.enemies.length; i++) {
        for (let j = i + 1; j < s.enemies.length; j++) {
          const a = s.enemies[i];
          const b = s.enemies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r + 4;
          if (dist > 0.001 && dist < minDist) {
            const push = (minDist - dist) * 0.35;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x = clamp(a.x - nx * push, a.r + 2, ARENA_W - a.r - 2);
            a.y = clamp(a.y - ny * push, a.r + 2, ARENA_H - a.r - 2);
            b.x = clamp(b.x + nx * push, b.r + 2, ARENA_W - b.r - 2);
            b.y = clamp(b.y + ny * push, b.r + 2, ARENA_H - b.r - 2);
          }
        }
      }

      // Player collision check
      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i];
        const hitDist = s.shieldTimer > 0 ? e.r + PLAYER_R + 10 : e.r + PLAYER_R;
        if (Math.hypot(e.x - s.playerX, e.y - s.playerY) < hitDist) {
          if (s.shieldTimer > 0) {
            const ang = Math.atan2(e.y - s.playerY, e.x - s.playerX);
            e.x = clamp(e.x + Math.cos(ang) * 34, e.r + 2, ARENA_W - e.r - 2);
            e.y = clamp(e.y + Math.sin(ang) * 34, e.r + 2, ARENA_H - e.r - 2);
            e.lastDecisionCol = -1;
            e.lastDecisionRow = -1;
            burstParticles(s, e.x, e.y, '#facc15', 5);
            continue;
          }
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
          if (s.hp <= 0) {
            s.hp = 0;
            s.fireHeld = false;
            s.fireBufferTimer = 0;
            s.projectiles = [];
            s.lasers = [];
            s.pickups = [];
            s.rolling = false;
            s.phase = 'dying';
            s.dyingTimer = DYING_DURATION;
            syncHud(s);
            break;
          }
          s.enemies.splice(i, 1);
        }
      }

      updateVisualEffects();
    };

    const drawPickup = (pk: Pickup) => {
      const pulseScale = 1 + Math.sin(pk.pulse) * 0.14;
      const r = pk.r;
      ctx.save();
      ctx.translate(pk.x, pk.y);

      // Soft pulsing halo
      ctx.fillStyle = pk.color;
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, (r + 6) * pulseScale, 0, Math.PI * 2);
      ctx.fill();

      // Dark backing + colored ring so pickups look unmistakably friendly vs solid enemies
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pk.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Distinct icon glyph
      ctx.fillStyle = pk.color;
      if (pk.kind === 'health') {
        ctx.fillRect(-2, -6, 4, 12);
        ctx.fillRect(-6, -2, 12, 4);
      } else if (pk.kind === 'shield') {
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 === 0 ? 6.5 : 2.6;
          const a = (i * Math.PI) / 4 - Math.PI / 2;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    };

    const draw = (s: GameState) => {
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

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

      for (const laser of s.lasers) {
        const alpha = Math.max(0, laser.timer / 0.16);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = laser.color;
        ctx.lineWidth = 7 * alpha;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(laser.x1, laser.y1);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * alpha;
        ctx.beginPath();
        ctx.moveTo(laser.x1, laser.y1);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.restore();
      }

      if (s.phase === 'playing' && s.weapon === 3) {
        const active = s.fireHeld || s.fireBufferTimer > 0;
        const swordLen = active ? 68 : 26;
        ctx.save();
        ctx.translate(s.playerX, s.playerY);
        ctx.rotate(s.swordAngle);
        ctx.globalAlpha = active ? 1 : 0.35;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = active ? 6 : 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-swordLen, 0);
        ctx.lineTo(swordLen, 0);
        ctx.stroke();
        if (active) {
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-swordLen + 4, 0);
          ctx.lineTo(swordLen - 4, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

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
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.beginPath();
          ctx.arc(e.x + e.dirX * (e.r * 0.45), e.y + e.dirY * (e.r * 0.45), 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Friendly fragile pickups rendered above enemies so you spot them clearly
      for (const pk of s.pickups) {
        drawPickup(pk);
      }

      // Player dot (fades slowly during dying swarm, hidden after the blast)
      if (s.phase !== 'gameover') {
        const dyingProgress =
          s.phase === 'dying' ? clamp(1 - s.dyingTimer / DYING_DURATION, 0, 1) : 0;
        const jitterX = s.phase === 'dying' ? (Math.random() - 0.5) * 4 * dyingProgress : 0;
        const jitterY = s.phase === 'dying' ? (Math.random() - 0.5) * 4 * dyingProgress : 0;
        const px = s.playerX + jitterX;
        const py = s.playerY + jitterY;
        const playerColor =
          s.phase === 'dying'
            ? `rgba(113, 113, 122, ${Math.max(0.15, 1 - dyingProgress * 0.85)})`
            : s.phase === 'playing'
            ? WEAPONS[s.weapon].color
            : '#38bdf8';
        ctx.save();
        if (s.phase === 'dying') {
          ctx.globalAlpha = Math.max(0.12, 1 - dyingProgress * 0.88);
        } else if (s.invulnTimer > 0 && Math.floor(s.invulnTimer * 18) % 2 === 0) {
          ctx.globalAlpha = 0.45;
        }
        if (s.shieldTimer > 0 && s.phase === 'playing') {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px, py, PLAYER_R + 10, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(px, py, PLAYER_R + 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          s.phase === 'dying'
            ? `rgb(${Math.round(255 - dyingProgress * 200)}, ${Math.round(255 - dyingProgress * 200)}, ${Math.round(255 - dyingProgress * 195)})`
            : '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, PLAYER_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = playerColor;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = playerColor;
        ctx.beginPath();
        ctx.arc(
          px + s.playerDirX * (PLAYER_R * 0.52),
          py + s.playerDirY * (PLAYER_R * 0.52),
          3.2,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
      }

      for (const pt of s.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const t of s.texts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
        ctx.fillStyle = t.color;
        ctx.font = '700 12px source-code-pro, Menlo, Monaco, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }

      if (s.phase === 'idle' || s.phase === 'gameover') {
        const revealAlpha = s.phase === 'gameover' ? clamp(s.gameoverRevealTimer, 0, 1) : 1;
        ctx.save();
        ctx.globalAlpha = revealAlpha;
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
            ? 'Release Fire when health or powerups cross your line.'
            : `Score: ${s.score}  |  Best: ${bestScoreRef.current}`,
          START_X,
          START_Y + 20
        );
        ctx.restore();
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

  const activeWeapon = WEAPONS[hud.weapon];
  const buttonLabel =
    hud.phase === 'idle'
      ? 'Start Game'
      : hud.phase === 'dying'
      ? '...'
      : hud.phase === 'gameover'
      ? 'Play Again'
      : hud.firing
      ? 'Firing'
      : 'Hold / Tap Fire';

  return (
    <div className="game-section">
      <h2>Dice Defense</h2>
      <p className="game-subtitle">
        Weapons drain slowly while idle and faster as you fire, swapping on empty. Press Space (or hold Fire / touch the grid) to shoot, and release around pickups.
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
          {(hud.shieldActive || hud.overclockActive) && (
            <div className="hud-stat">
              {hud.shieldActive && (
                <span className="hud-pill" style={{ borderColor: '#facc15', color: '#facc15' }}>
                  Shield
                </span>
              )}
              {hud.overclockActive && (
                <span className="hud-pill" style={{ borderColor: '#67e8f9', color: '#67e8f9' }}>
                  2X Fire
                </span>
              )}
            </div>
          )}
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
            aria-label="2D grid game arena, touch or hold to fire"
            onPointerDown={(e) => {
              e.preventDefault();
              pressFire();
            }}
            onPointerUp={releaseFire}
            onPointerLeave={releaseFire}
            onPointerCancel={releaseFire}
          />
        </div>

        <div className="pickup-legend">
          <span>
            <i style={{ borderColor: '#4ade80', color: '#4ade80' }}>+</i> Health (don't shoot)
          </span>
          <span>
            <i style={{ borderColor: '#facc15', color: '#facc15' }}>◆</i> Shield
          </span>
          <span>
            <i style={{ borderColor: '#67e8f9', color: '#67e8f9' }}>✦</i> 2x Fire +10
          </span>
        </div>

        <div className="game-controls">
          <div className="weapon-readout">
            <DieIcon
              face={hud.displayFace}
              color={hud.phase === 'idle' ? '#38bdf8' : activeWeapon.color}
              rolling={hud.rolling}
            />
            <div className="weapon-meta">
              <div className="weapon-title-row">
                <span
                  className="weapon-name"
                  style={{ color: hud.phase === 'idle' ? '#38bdf8' : activeWeapon.color }}
                >
                  {hud.phase === 'idle' ? 'Auto-Swapping Die' : activeWeapon.name}
                </span>
                {hud.phase === 'playing' && (
                  <span
                    className="rarity-badge"
                    style={{
                      borderColor: activeWeapon.color,
                      color: activeWeapon.color,
                    }}
                  >
                    {activeWeapon.rarity}
                  </span>
                )}
              </div>
              <div className="weapon-summary">
                {hud.phase === 'idle'
                  ? 'Health and powerups drift in among enemies. Hold fire carelessly and you break them.'
                  : activeWeapon.summary}
              </div>
              {hud.phase === 'playing' && (
                <div className={`weapon-timer-track ${hud.firing ? "burning" : "idle"}`} aria-label="Weapon meter until next random swap">
                  <div
                    className="weapon-timer-fill"
                    style={{
                      width: `${hud.swapRatio * 100}%`,
                      backgroundColor: activeWeapon.color,
                      boxShadow: hud.firing ? `0 0 10px ${activeWeapon.color}` : "none",
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className={`roll-button ${hud.firing ? 'firing' : ''}`}
            disabled={hud.phase === 'dying'}
            onPointerDown={(e) => {
              e.preventDefault();
              pressFire();
            }}
            onPointerUp={releaseFire}
            onPointerLeave={releaseFire}
            onPointerCancel={releaseFire}
          >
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
