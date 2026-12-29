import React, { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

type WeaponId = 1 | 2 | 3 | 4 | 5 | 6;
type GamePhase = 'idle' | 'playing' | 'gameover';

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
    color: '#f472b6',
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
const PLAYER_X = ARENA_W / 2;
const PLAYER_Y = ARENA_H / 2;
const PLAYER_R = 13;
const MAX_HP = 5;
const ROLL_COOLDOWN = 2.0;
const ROLL_ANIM_TIME = 0.42;
const BEST_SCORE_KEY = 'portfolio_dice_game_best';

interface Enemy {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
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
  x2: number;
  y2: number;
  timer: number;
  color: string;
}

interface RingEffect {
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
  enemies: Enemy[];
  projectiles: Projectile[];
  lasers: LaserEffect[];
  rings: RingEffect[];
  particles: Particle[];
}

function createInitialState(): GameState {
  return {
    phase: 'idle',
    hp: MAX_HP,
    score: 0,
    elapsed: 0,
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

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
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
    });
  }, []);

  const triggerRoll = useCallback(() => {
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
  }, [syncHud]);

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
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      const pad = 16;
      if (side === 0) {
        x = Math.random() * ARENA_W;
        y = -pad;
      } else if (side === 1) {
        x = ARENA_W + pad;
        y = Math.random() * ARENA_H;
      } else if (side === 2) {
        x = Math.random() * ARENA_W;
        y = ARENA_H + pad;
      } else {
        x = -pad;
        y = Math.random() * ARENA_H;
      }

      const roll = Math.random();
      const wave = Math.floor(s.elapsed / 15) + 1;
      const speedScale = 1 + Math.min(0.65, (wave - 1) * 0.08);

      let enemy: Enemy;
      if (roll < 0.2 && wave >= 2) {
        enemy = {
          id: s.nextEnemyId++,
          x,
          y,
          vx: 0,
          vy: 0,
          r: 14,
          hp: 4 + Math.floor(wave / 3),
          maxHp: 4 + Math.floor(wave / 3),
          speed: 38 * speedScale,
          color: '#a78bfa',
          stuckTimer: 0,
          hitFlash: 0,
          swordHitCooldown: 0,
        };
      } else if (roll < 0.45) {
        enemy = {
          id: s.nextEnemyId++,
          x,
          y,
          vx: 0,
          vy: 0,
          r: 8,
          hp: 1,
          maxHp: 1,
          speed: 82 * speedScale,
          color: '#fbbf24',
          stuckTimer: 0,
          hitFlash: 0,
          swordHitCooldown: 0,
        };
      } else {
        enemy = {
          id: s.nextEnemyId++,
          x,
          y,
          vx: 0,
          vy: 0,
          r: 11,
          hp: 2,
          maxHp: 2,
          speed: 55 * speedScale,
          color: '#fb7185',
          stuckTimer: 0,
          hitFlash: 0,
          swordHitCooldown: 0,
        };
      }
      s.enemies.push(enemy);
    };

    const findNearest = (s: GameState): Enemy | null => {
      let best: Enemy | null = null;
      let bestDist = Infinity;
      for (const e of s.enemies) {
        const d = Math.hypot(e.x - PLAYER_X, e.y - PLAYER_Y);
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
          s.score += e.maxHp >= 4 ? 3 : e.maxHp === 2 ? 2 : 1;
          burstParticles(s, e.x, e.y, e.color, 7);
          s.enemies.splice(i, 1);
        }
      }
    };

    const update = (s: GameState, dt: number) => {
      if (s.phase !== 'playing') {
        s.swordAngle += dt * 1.4;
        return;
      }

      s.elapsed += dt;
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
      if (s.rollCooldown > 0) s.rollCooldown = Math.max(0, s.rollCooldown - dt);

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
      const spawnInterval = Math.max(0.45, 1.35 - (wave - 1) * 0.11);
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = spawnInterval;
        spawnEnemy(s);
        if (wave >= 3 && Math.random() < 0.3) spawnEnemy(s);
      }

      // Active weapon auto-fire
      const weapon = s.weapon;
      if (weapon === 3) {
        // Spinning sword orbits continuously
        s.swordAngle += dt * 5.2;
        const swordLen = 84;
        const sx = PLAYER_X + Math.cos(s.swordAngle) * swordLen;
        const sy = PLAYER_Y + Math.sin(s.swordAngle) * swordLen;
        const sx2 = PLAYER_X + Math.cos(s.swordAngle + Math.PI) * swordLen;
        const sy2 = PLAYER_Y + Math.sin(s.swordAngle + Math.PI) * swordLen;
        for (const e of s.enemies) {
          if (e.swordHitCooldown > 0) {
            e.swordHitCooldown -= dt;
            continue;
          }
          const hitA = distToSegment(e.x, e.y, PLAYER_X, PLAYER_Y, sx, sy) < e.r + 10;
          const hitB = distToSegment(e.x, e.y, PLAYER_X, PLAYER_Y, sx2, sy2) < e.r + 10;
          if (hitA || hitB) {
            e.hp -= 2;
            e.hitFlash = 0.12;
            e.swordHitCooldown = 0.25;
            const ang = Math.atan2(e.y - PLAYER_Y, e.x - PLAYER_X);
            e.x += Math.cos(ang) * 20;
            e.y += Math.sin(ang) * 20;
            burstParticles(s, e.x, e.y, '#38bdf8', 4);
          }
        }
      } else {
        s.fireTimer -= dt;
        if (s.fireTimer <= 0 && s.enemies.length > 0) {
          const target = findNearest(s);
          if (target) {
            const baseAngle = Math.atan2(target.y - PLAYER_Y, target.x - PLAYER_X);
            if (weapon === 1) {
              s.fireTimer = 0.36;
              s.projectiles.push({
                x: PLAYER_X,
                y: PLAYER_Y,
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
                x: PLAYER_X,
                y: PLAYER_Y,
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
                x: PLAYER_X,
                y: PLAYER_Y,
                vx: Math.cos(baseAngle) * 280,
                vy: Math.sin(baseAngle) * 280,
                r: 9,
                damage: 1,
                color: '#f472b6',
                kind: 'gum',
                life: 2.0,
              });
            } else if (weapon === 5) {
              s.fireTimer = 0.65;
              const rayLen = 460;
              const x2 = PLAYER_X + Math.cos(baseAngle) * rayLen;
              const y2 = PLAYER_Y + Math.sin(baseAngle) * rayLen;
              s.lasers.push({ x2, y2, timer: 0.16, color: '#a78bfa' });
              for (const e of s.enemies) {
                if (distToSegment(e.x, e.y, PLAYER_X, PLAYER_Y, x2, y2) < e.r + 8) {
                  e.hp -= 3;
                  e.hitFlash = 0.14;
                  burstParticles(s, e.x, e.y, '#a78bfa', 5);
                }
              }
            } else if (weapon === 6) {
              s.fireTimer = 0.95;
              const blastR = 165;
              s.rings.push({
                r: PLAYER_R,
                maxR: blastR,
                timer: 0.35,
                duration: 0.35,
                color: '#fb7185',
              });
              for (const e of s.enemies) {
                const d = Math.hypot(e.x - PLAYER_X, e.y - PLAYER_Y);
                if (d < blastR) {
                  e.hp -= 3;
                  e.hitFlash = 0.15;
                  const ang = Math.atan2(e.y - PLAYER_Y, e.x - PLAYER_X);
                  e.x += Math.cos(ang) * 44;
                  e.y += Math.sin(ang) * 44;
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
              burstParticles(s, p.x, p.y, '#f472b6', 6);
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

      // Update enemies
      for (let i = s.enemies.length - 1; i >= 0; i--) {
        const e = s.enemies[i];
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.stuckTimer > 0) {
          e.stuckTimer = Math.max(0, e.stuckTimer - dt);
        } else {
          const ang = Math.atan2(PLAYER_Y - e.y, PLAYER_X - e.x);
          e.x += Math.cos(ang) * e.speed * dt;
          e.y += Math.sin(ang) * e.speed * dt;
        }

        if (Math.hypot(e.x - PLAYER_X, e.y - PLAYER_Y) < e.r + PLAYER_R) {
          if (s.invulnTimer <= 0) {
            s.hp -= 1;
            s.invulnTimer = 0.7;
            burstParticles(s, PLAYER_X, PLAYER_Y, '#ffffff', 10);
            s.rings.push({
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

      // Center marker dot grid cue
      ctx.strokeStyle = '#272733';
      ctx.beginPath();
      ctx.arc(PLAYER_X, PLAYER_Y, 30, 0, Math.PI * 2);
      ctx.stroke();

      // Ring effects
      for (const ring of s.rings) {
        const alpha = Math.max(0, ring.timer / ring.duration);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(PLAYER_X, PLAYER_Y, ring.r, 0, Math.PI * 2);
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
        ctx.moveTo(PLAYER_X, PLAYER_Y);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * alpha;
        ctx.beginPath();
        ctx.moveTo(PLAYER_X, PLAYER_Y);
        ctx.lineTo(laser.x2, laser.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Spinning sword
      if (s.phase === 'playing' && s.weapon === 3) {
        const swordLen = 84;
        ctx.save();
        ctx.translate(PLAYER_X, PLAYER_Y);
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

      // Enemies (colorful dots)
      for (const e of s.enemies) {
        if (e.stuckTimer > 0) {
          ctx.fillStyle = 'rgba(244, 114, 182, 0.32)';
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
        if (e.stuckTimer > 0) {
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      // Player dot
      const playerColor = s.phase === 'playing' ? WEAPONS[s.weapon].color : '#38bdf8';
      ctx.save();
      if (s.invulnTimer > 0 && Math.floor(s.invulnTimer * 18) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(PLAYER_X, PLAYER_Y, PLAYER_R + 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = playerColor;
      ctx.beginPath();
      ctx.arc(PLAYER_X, PLAYER_Y, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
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

      // Subtle overlay message for idle / game over
      if (s.phase !== 'playing') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
        ctx.fillStyle = '#f5f5f5';
        ctx.font = '700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          s.phase === 'idle' ? 'Dice Defense' : 'Game Over',
          PLAYER_X,
          PLAYER_Y - 12
        );
        ctx.fillStyle = '#d4d4d8';
        ctx.font = '400 15px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(
          s.phase === 'idle'
            ? 'One button rolls a die for your next auto-weapon.'
            : `Score: ${s.score}  |  Best: ${bestScoreRef.current}`,
          PLAYER_X,
          PLAYER_Y + 20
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
        One button control. Roll the die to swap your auto-weapon and survive the dots. Press Space or click the button.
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
                  ? 'Six weapons: Pea Shooter, Machine Gun, Sword, Bubblegum, Laser, Nova.'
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
