export type Vec3 = { x: number; y: number; z: number };
export type EntityKind = 'box' | 'sphere' | 'plane' | 'player' | 'food' | 'coin' | 'segment';
export type EngineMode = '3d' | '2d';
export type BehaviorKind = 'none' | 'spin' | 'bounce' | 'wasd' | 'script';
export type SnakeVariant = 'classic' | 'neon' | 'ribbon3d';

export interface Entity {
  id: string;
  name: string;
  kind: EntityKind;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  behavior: BehaviorKind;
  script: string;
  meta: Record<string, unknown>;
}

export interface RunnerConfig {
  trackSpeed: number;
  spawnRate: number;
  obstacleScale: number;
}

export interface SceneData {
  name: string;
  mode: EngineMode;
  gridSize: number;
  entities: Entity[];
  runnerConfig?: RunnerConfig;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface RuntimeState {
  score: number;
  gameOver: boolean;
  elapsed: number;
  tickAccum: number;
  tickRate: number;
  direction: { x: number; z: number };
  inputQueue: Array<{ x: number; z: number }>;
  segments: Array<{ x: number; z: number }>;
  combo: number;
  comboTimer: number;
  particles: Particle[];
  hitStop: number;
  screenShake: number;
  coyoteTime: number;
  jumpBuffer: number;
  wrapAround: boolean;
}

export interface EngineAPI {
  scene: SceneData;
  runtime: RuntimeState;
  dt: number;
  elapsed: number;
  keys: Set<string>;
  gridSize: number;
  restart: () => void;
  spawn: (entity: Entity) => void;
  destroy: (id: string) => void;
  setScore: (value: number) => void;
  addScore: (delta: number) => void;
  setGameOver: (over: boolean) => void;
  queueDir: (x: number, z: number) => void;
  overlap: (a: Entity, b: Entity, threshold?: number) => boolean;
  spawnParticles: (x: number, y: number, color: string, count?: number) => void;
  hitStop: (seconds: number) => void;
  screenShake: (intensity: number) => void;
}

const SNAKE_HEAD_SCRIPT = `
if (runtime.gameOver) {
  if (keys.has('Space')) api.restart();
  return;
}

runtime.tickAccum += dt;
if (runtime.tickAccum < runtime.tickRate) return;
runtime.tickAccum = 0;

while (runtime.inputQueue.length > 0) {
  const next = runtime.inputQueue.shift();
  const isOpposite = next.x === -runtime.direction.x && next.z === -runtime.direction.z;
  if (!isOpposite) {
    runtime.direction = next;
    break;
  }
}

const prevHead = { x: entity.position.x, z: entity.position.z };
const bound = Math.floor(gridSize / 2) - 1;
const nextX = entity.position.x + runtime.direction.x;
const nextZ = entity.position.z + runtime.direction.z;

let finalX = nextX;
let finalZ = nextZ;

if (runtime.wrapAround) {
  if (nextX > bound) finalX = -bound;
  else if (nextX < -bound) finalX = bound;
  if (nextZ > bound) finalZ = -bound;
  else if (nextZ < -bound) finalZ = bound;
} else {
  if (Math.abs(nextX) > bound || Math.abs(nextZ) > bound) {
    api.hitStop(0.15);
    api.screenShake(8);
    api.setGameOver(true);
    return;
  }
}

for (let i = 0; i < runtime.segments.length; i++) {
  if (runtime.segments[i].x === finalX && runtime.segments[i].z === finalZ) {
    api.hitStop(0.15);
    api.screenShake(8);
    api.setGameOver(true);
    return;
  }
}

if (runtime.segments.length > 0) {
  for (let i = runtime.segments.length - 1; i > 0; i--) {
    runtime.segments[i].x = runtime.segments[i - 1].x;
    runtime.segments[i].z = runtime.segments[i - 1].z;
  }
  runtime.segments[0].x = prevHead.x;
  runtime.segments[0].z = prevHead.z;
}

entity.position.x = finalX;
entity.position.z = finalZ;
entity.meta = { ...(entity.meta || {}), speed: 4 };

const food = scene.entities.find((e) => e.kind === 'food');
if (food && Math.round(food.position.x) === finalX && Math.round(food.position.z) === finalZ) {
  api.addScore(10 * (runtime.combo + 1));
  runtime.combo = Math.min(10, runtime.combo + 1);
  runtime.comboTimer = 1.5;
  api.spawnParticles(food.position.x, food.position.y, '#ef4444', 8);
  food.meta = { ...(food.meta || {}), pulse: 1.0 };
  const tail = runtime.segments.length > 0
    ? { ...runtime.segments[runtime.segments.length - 1] }
    : { ...prevHead };
  runtime.segments.push(tail);
  runtime.tickRate = Math.max(0.05, runtime.tickRate * 0.97);

  let fx = 0, fz = 0, tries = 0;
  do {
    fx = Math.floor(Math.random() * (bound * 2 + 1)) - bound;
    fz = Math.floor(Math.random() * (bound * 2 + 1)) - bound;
    tries++;
  } while (
    tries < 100 &&
    ((fx === finalX && fz === finalZ) || runtime.segments.some((s) => s.x === fx && s.z === fz))
  );
  food.position.x = fx;
  food.position.z = fz;
}

for (const s of scene.entities.filter((e) => e.kind === 'segment')) {
  api.destroy(s.id);
}

runtime.segments.forEach((seg, idx) => {
  api.spawn({
    id: 'snake-seg-' + idx,
    name: 'Segment ' + (idx + 1),
    kind: 'segment',
    position: { x: seg.x, y: 0.5, z: seg.z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 0.88, y: 0.88, z: 0.88 },
    color: idx % 2 === 0 ? '#1d4ed8' : '#3b82f6',
    behavior: 'none',
    script: '',
    meta: {},
  });
});
`.trim();

const RUNNER_SCRIPT = `
if (runtime.gameOver) {
  if (keys.has('Space')) api.restart();
  return;
}

entity.meta = entity.meta || {};
const bound = Math.floor(gridSize / 2) - 1;
const lanes = [-2, 0, 2];
const cfg = scene.runnerConfig ?? { trackSpeed: 9, spawnRate: 2, obstacleScale: 1.2 };

// Coyote time: jumpable window after leaving the ground.
const grounded = entity.position.y <= 0.02;
if (grounded) runtime.coyoteTime = 0.12;
else runtime.coyoteTime = Math.max(0, runtime.coyoteTime - dt);

// Jump buffer: remember a jump pressed just before landing.
if (keys.has('Space') && !entity.meta._jumpPressed) {
  runtime.jumpBuffer = 0.08;
  entity.meta._jumpPressed = true;
}
if (!keys.has('Space')) entity.meta._jumpPressed = false;

// Lane snapping / smooth strafing.
if ((keys.has('KeyA') || keys.has('ArrowLeft')) && !entity.meta._laneMoving) {
  const idx = lanes.findIndex((l) => l >= entity.position.x);
  entity.meta._laneTarget = idx > 0 ? lanes[idx - 1] : lanes[lanes.length - 1];
  entity.meta._laneStart = entity.position.x;
  entity.meta._laneT = 0;
  entity.meta._laneMoving = true;
}
if ((keys.has('KeyD') || keys.has('ArrowRight')) && !entity.meta._laneMoving) {
  const idx = lanes.findIndex((l) => l > entity.position.x);
  entity.meta._laneTarget = idx < lanes.length ? lanes[idx] : lanes[0];
  entity.meta._laneStart = entity.position.x;
  entity.meta._laneT = 0;
  entity.meta._laneMoving = true;
}

if (entity.meta._laneMoving) {
  entity.meta._laneT = Math.min(1, (entity.meta._laneT ?? 0) + dt * 7);
  const ease = entity.meta._laneT * entity.meta._laneT * (3 - 2 * entity.meta._laneT);
  entity.position.x = entity.meta._laneStart + (entity.meta._laneTarget - entity.meta._laneStart) * ease;
  if (entity.meta._laneT >= 1) {
    entity.meta._laneMoving = false;
    entity.meta._laneT = undefined;
  }
}

entity.position.x = Math.max(-bound, Math.min(bound, entity.position.x));
entity.position.z = Math.max(-bound + 2, Math.min(bound - 1, entity.position.z));

// Jump physics.
let vy = typeof entity.meta?.vy === 'number' ? entity.meta.vy : 0;
if (runtime.jumpBuffer > 0 && (runtime.coyoteTime > 0 || grounded)) {
  vy = 10.5;
  runtime.jumpBuffer = 0;
  runtime.coyoteTime = 0;
}
runtime.jumpBuffer = Math.max(0, runtime.jumpBuffer - dt);

if (keys.has('Space') && runtime.coyoteTime > 0 && grounded) {
  vy = 10.5;
  runtime.coyoteTime = 0;
}

vy -= 26 * dt;
entity.position.y += vy * dt;
if (entity.position.y <= 0) {
  entity.position.y = 0;
  vy = 0;
}
entity.meta = { ...entity.meta, vy };

const trackSpeed = cfg.trackSpeed + Math.min(6, runtime.elapsed * 0.12);

// Obstacles: move toward player, telegraph when far, respawn past player.
for (const obs of scene.entities.filter((e) => e.id.startsWith('obstacle-'))) {
  obs.position.z += trackSpeed * dt;
  obs.meta = { ...(obs.meta || {}), telegraphed: obs.position.z < -5 };
  if (obs.position.z > bound) {
    obs.position.z = -bound;
    obs.position.x = lanes[Math.floor(Math.random() * lanes.length)];
    obs.scale = { x: cfg.obstacleScale, y: 1, z: cfg.obstacleScale };
    api.addScore(5);
    runtime.combo = 0;
    runtime.comboTimer = 0;
  }
  if (api.overlap(entity, obs, 0.75) && entity.position.y < 1.0) {
    api.hitStop(0.12);
    api.screenShake(7);
    api.setGameOver(true);
    return;
  }
}

// Coins: collect for score + combo, burst particles, miss resets combo.
for (const coin of scene.entities.filter((e) => e.kind === 'coin')) {
  coin.position.z += trackSpeed * dt;
  coin.rotation.y += 5 * dt;
  if (api.overlap(entity, coin, 0.85)) {
    api.addScore(25 * (runtime.combo + 1));
    runtime.combo = Math.min(10, runtime.combo + 1);
    runtime.comboTimer = 1.5;
    api.spawnParticles(coin.position.x, coin.position.y, '#eab308', 8);
    coin.position.z = -bound;
    coin.position.x = lanes[Math.floor(Math.random() * lanes.length)];
  } else if (coin.position.z > bound) {
    coin.position.z = -bound;
    coin.position.x = lanes[Math.floor(Math.random() * lanes.length)];
    runtime.combo = Math.max(0, runtime.combo - 1);
    runtime.comboTimer = 0;
  }
}
`.trim();

export function createRunnerScene(mode: EngineMode = '3d'): SceneData {
  return {
    name: 'Character Runner (3D + 2D)',
    mode,
    gridSize: 16,
    runnerConfig: { trackSpeed: 9, spawnRate: 2, obstacleScale: 1.2 },
    entities: [
      {
        id: 'ground-1',
        name: 'Track Floor',
        kind: 'plane',
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: -Math.PI / 2, y: 0, z: 0 },
        scale: { x: 16, y: 24, z: 1 },
        color: '#e2e8f0',
        behavior: 'none',
        script: '',
        meta: {},
      },
      {
        id: 'runner-player',
        name: 'Runner',
        kind: 'player',
        position: { x: 0, y: 0, z: 4 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        color: '#2563eb',
        behavior: 'script',
        script: RUNNER_SCRIPT,
        meta: { vy: 0, speed: 0 },
      },
      {
        id: 'obstacle-1',
        name: 'Barrier A',
        kind: 'box',
        position: { x: -2, y: 0.5, z: -6 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1.2, y: 1, z: 1.2 },
        color: '#ef4444',
        behavior: 'none',
        script: '',
        meta: {},
      },
      {
        id: 'obstacle-2',
        name: 'Barrier B',
        kind: 'box',
        position: { x: 3, y: 0.5, z: -12 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1.2, y: 1, z: 1.2 },
        color: '#ef4444',
        behavior: 'none',
        script: '',
        meta: {},
      },
      {
        id: 'coin-1',
        name: 'Coin',
        kind: 'coin',
        position: { x: 0, y: 0.8, z: -9 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.7, y: 0.7, z: 0.7 },
        color: '#eab308',
        behavior: 'spin',
        script: '',
        meta: {},
      },
    ],
  };
}

export function createSnakeScene(mode: EngineMode = '2d'): SceneData {
  return {
    name: 'Snake Arena (2D + 3D)',
    mode,
    gridSize: 16,
    entities: [
      {
        id: 'ground-1',
        name: 'Arena Floor',
        kind: 'plane',
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: -Math.PI / 2, y: 0, z: 0 },
        scale: { x: 16, y: 16, z: 1 },
        color: '#e2e8f0',
        behavior: 'none',
        script: '',
        meta: {},
      },
      {
        id: 'snake-head',
        name: 'Snake Head',
        kind: 'player',
        position: { x: 0, y: 0.5, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.94, y: 0.94, z: 0.94 },
        color: '#0f172a',
        behavior: 'script',
        script: SNAKE_HEAD_SCRIPT,
        meta: { speed: 0 },
      },
      {
        id: 'food-1',
        name: 'Food',
        kind: 'food',
        position: { x: 4, y: 0.5, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.8, y: 0.8, z: 0.8 },
        color: '#ef4444',
        behavior: 'spin',
        script: '',
        meta: { pulse: 0 },
      },
    ],
  };
}

export function createRuntimeState(): RuntimeState {
  return {
    score: 0,
    gameOver: false,
    elapsed: 0,
    tickAccum: 0,
    tickRate: 0.16,
    direction: { x: 1, z: 0 },
    inputQueue: [],
    segments: [{ x: -1, z: 0 }, { x: -2, z: 0 }],
    combo: 0,
    comboTimer: 0,
    particles: [],
    hitStop: 0,
    screenShake: 0,
    coyoteTime: 0,
    jumpBuffer: 0,
    wrapAround: false,
  };
}

export function cloneScene(scene: SceneData): SceneData {
  return structuredClone(scene);
}

const scriptCache = new Map<string, (entity: Entity, api: EngineAPI) => void>();

function compileScript(code: string) {
  const cached = scriptCache.get(code);
  if (cached) return cached;
  const fn = new Function(
    'entity',
    'api',
    'scene',
    'runtime',
    'dt',
    'elapsed',
    'keys',
    'gridSize',
    code
  ) as (
    entity: Entity,
    api: EngineAPI,
    scene: SceneData,
    runtime: RuntimeState,
    dt: number,
    elapsed: number,
    keys: Set<string>,
    gridSize: number
  ) => void;
  const wrapped = (entity: Entity, api: EngineAPI) =>
    fn(entity, api, api.scene, api.runtime, api.dt, api.elapsed, api.keys, api.gridSize);
  scriptCache.set(code, wrapped);
  return wrapped;
}

export function stepScene(
  scene: SceneData,
  runtime: RuntimeState,
  dt: number,
  keys: Set<string>,
  restart: () => void,
  runnerConfig?: { trackSpeed?: number; spawnRate?: number; obstacleScale?: number }
): void {
  if (runnerConfig) {
    scene.runnerConfig = {
      trackSpeed: runnerConfig.trackSpeed ?? scene.runnerConfig?.trackSpeed ?? 9,
      spawnRate: runnerConfig.spawnRate ?? scene.runnerConfig?.spawnRate ?? 2,
      obstacleScale: runnerConfig.obstacleScale ?? scene.runnerConfig?.obstacleScale ?? 1.2,
    };
  }

  // Hit-stop freezes the simulation but lets particles/shake decay.
  if (runtime.hitStop > 0) {
    runtime.hitStop = Math.max(0, runtime.hitStop - dt);
    runtime.screenShake = Math.max(0, runtime.screenShake - dt * 2);
    runtime.comboTimer = Math.max(0, runtime.comboTimer - dt);
    if (runtime.comboTimer <= 0) runtime.combo = 0;
    runtime.particles = runtime.particles.map((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p;
    }).filter((p) => p.life > 0);
    return;
  }

  runtime.elapsed += dt;

  runtime.screenShake = Math.max(0, runtime.screenShake - dt * 3);
  runtime.comboTimer = Math.max(0, runtime.comboTimer - dt);
  if (runtime.comboTimer <= 0) runtime.combo = 0;

  runtime.particles = runtime.particles.map((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 14 * dt;
    p.life -= dt;
    return p;
  }).filter((p) => p.life > 0);

  const api: EngineAPI = {
    scene,
    runtime,
    dt,
    elapsed: runtime.elapsed,
    keys,
    gridSize: scene.gridSize,
    restart,
    spawn: (ent) => {
      const idx = scene.entities.findIndex((e) => e.id === ent.id);
      if (idx >= 0) scene.entities[idx] = ent;
      else scene.entities.push(ent);
    },
    destroy: (id) => {
      scene.entities = scene.entities.filter((e) => e.id !== id);
    },
    setScore: (v) => {
      runtime.score = v;
    },
    addScore: (d) => {
      runtime.score += d;
    },
    setGameOver: (over) => {
      runtime.gameOver = over;
    },
    queueDir: (x, z) => {
      const last = runtime.inputQueue[runtime.inputQueue.length - 1] ?? runtime.direction;
      if (last.x === x && last.z === z) return;
      if (last.x === -x && last.z === -z) return;
      if (runtime.inputQueue.length < 3) runtime.inputQueue.push({ x, z });
    },
    overlap: (a, b, threshold = 0.85) =>
      Math.abs(a.position.x - b.position.x) < threshold &&
      Math.abs(a.position.z - b.position.z) < threshold,
    spawnParticles: (x, y, color, count = 6) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2 + Math.random() * 5;
        runtime.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          color,
          size: 2 + Math.random() * 3,
        });
      }
    },
    hitStop: (seconds) => {
      runtime.hitStop = seconds;
    },
    screenShake: (intensity) => {
      runtime.screenShake = intensity;
    },
  };

  const snapshot = [...scene.entities];

  for (const entity of snapshot) {
    if (!scene.entities.some((e) => e.id === entity.id)) continue;

    if (entity.behavior === 'spin') {
      entity.rotation.y += 2.2 * dt;
    } else if (entity.behavior === 'bounce') {
      entity.position.y = 0.5 + Math.abs(Math.sin(runtime.elapsed * 4)) * 1.1;
    } else if (entity.behavior === 'wasd' && !runtime.gameOver) {
      const speed = 6 * dt;
      if (keys.has('KeyW') || keys.has('ArrowUp')) entity.position.z -= speed;
      if (keys.has('KeyS') || keys.has('ArrowDown')) entity.position.z += speed;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) entity.position.x -= speed;
      if (keys.has('KeyD') || keys.has('ArrowRight')) entity.position.x += speed;
    } else if (entity.behavior === 'script' && entity.script.trim()) {
      try {
        compileScript(entity.script)(entity, api);
      } catch (err) {
        console.error(`Script error on ${entity.name}:`, err);
      }
    }
  }
}
