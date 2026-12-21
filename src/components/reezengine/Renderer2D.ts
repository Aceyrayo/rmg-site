import type { Entity } from './EngineCore';
import type { EngineSettings } from './EngineSettings';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export class Renderer2D {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private spriteCache = new Map<string, HTMLImageElement>();
  private particles: Particle[] = [];
  private shake: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  addParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 5;
      this.particles.push({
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
  }

  setShake(intensity: number): void {
    this.shake = Math.max(this.shake, intensity);
  }

  updateParticles(dt: number): void {
    this.particles = this.particles.map((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 14 * dt;
      p.life -= dt;
      return p;
    }).filter((p) => p.life > 0);

    this.shake = Math.max(0, this.shake - dt * 3);
  }

  private getSprite(url: string): HTMLImageElement | null {
    const existing = this.spriteCache.get(url);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.src = url;
    this.spriteCache.set(url, img);
    return null;
  }

  private getLayout(gridSize: number) {
    const width = this.canvas.clientWidth || 800;
    const height = this.canvas.clientHeight || 520;
    const cell = Math.max(18, Math.min(width, height) / (gridSize + 2));
    const originX = width / 2;
    const originY = height / 2;
    const halfArena = ((gridSize - 1) * cell) / 2;
    return { width, height, cell, originX, originY, halfArena };
  }

  render(
    entities: Entity[],
    selectedId: string | null,
    gridSize: number,
    settings: EngineSettings
  ): void {
    const { width, height, cell, originX, originY, halfArena } = this.getLayout(gridSize);
    const ctx = this.ctx;
    const env = settings.environment;
    const isDark = env.preset === 'obsidian-arena';

    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 4 : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 4 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = env.skyTop;
    ctx.fillRect(0, 0, width, height);

    const arenaLeft = originX - halfArena - cell / 2;
    const arenaTop = originY - halfArena - cell / 2;
    const arenaSpan = gridSize * cell;

    ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(arenaLeft, arenaTop, arenaSpan, arenaSpan);

    if (settings.showGrid) {
      ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      const halfGrid = Math.floor(gridSize / 2);
      for (let i = -halfGrid; i <= halfGrid; i++) {
        const x = originX + i * cell;
        ctx.beginPath();
        ctx.moveTo(x, arenaTop);
        ctx.lineTo(x, arenaTop + arenaSpan);
        ctx.stroke();

        const y = originY + i * cell;
        ctx.beginPath();
        ctx.moveTo(arenaLeft, y);
        ctx.lineTo(arenaLeft + arenaSpan, y);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = isDark ? '#38bdf8' : '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(arenaLeft, arenaTop, arenaSpan, arenaSpan);

    const segments = entities.filter((e) => e.kind === 'segment');
    const totalSegments = Math.max(1, segments.length);

    for (const entity of entities) {
      if (entity.kind === 'plane') continue;

      const x = originX + entity.position.x * cell;
      const y = originY + entity.position.z * cell;
      let size = Math.max(12, cell * (entity.scale.x || 0.9));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(entity.rotation.y);

      if (entity.kind === 'segment') {
        const idx = segments.indexOf(entity);
        const taper = settings.snakeVariant === 'ribbon3d' ? 1 - (idx / totalSegments) * 0.45 : 1;
        size *= taper;

        if (settings.snakeVariant === 'neon') {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#0284c7';
        } else {
          ctx.fillStyle = entity.color;
        }

        ctx.beginPath();
        ctx.roundRect(-size / 2, -size / 2, size, size, settings.snakeVariant === 'ribbon3d' ? size / 2 : 6);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (entity.kind === 'player') {
        const spriteUrl = typeof entity.meta?.spriteUrl === 'string' ? entity.meta.spriteUrl : undefined;
        const img = spriteUrl ? this.getSprite(spriteUrl) : null;

        if (img) {
          const dir = Number(entity.meta?.lastDirX ?? 1);
          if (dir < 0) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(img, -size * 0.65, -size * 0.65, size * 1.3, size * 1.3);
        } else {
          if (settings.snakeVariant === 'neon') {
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 14;
          }
          ctx.fillStyle = entity.color;
          ctx.beginPath();
          ctx.roundRect(-size / 2, -size / 2, size, size, 9);
          ctx.fill();
          ctx.shadowBlur = 0;

          const dir = Number(entity.meta?.lastDirX ?? 1);
          const vx = dir < 0 ? -1 : 1;
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-size * 0.3 * vx, -size * 0.42, size * 0.6, size * 0.2);
        }
      } else if (entity.kind === 'coin') {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (entity.kind === 'food' || entity.kind === 'sphere') {
        if (settings.snakeVariant === 'neon') {
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 12;
        }
        const pulse = Number(entity.meta?.pulse ?? 0);
        const pulseSize = size * (1 + pulse * 0.3);
        ctx.fillStyle = entity.color;
        ctx.beginPath();
        ctx.arc(0, 0, pulseSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (pulse > 0) {
          entity.meta = { ...entity.meta, pulse: Math.max(0, pulse - 0.02) };
        }
      } else {
        ctx.fillStyle = entity.color;
        ctx.beginPath();
        ctx.roundRect(-size / 2, -size / 2, size, size, 6);
        ctx.fill();
      }

      if (entity.id === selectedId) {
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6);
      }

      if (settings.showLabels && (entity.kind === 'player' || entity.kind === 'food' || entity.kind === 'coin')) {
        ctx.rotate(-entity.rotation.y);
        ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(entity.name, 0, size / 2 + 13);
      }

      ctx.restore();
    }

    // Particles (burst on coin pickup / crash).
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  pickEntity(clientX: number, clientY: number, entities: Entity[], gridSize = 16): string | null {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const { cell, originX, originY } = this.getLayout(gridSize);

    for (let i = entities.length - 1; i >= 0; i--) {
      const entity = entities[i];
      if (entity.kind === 'plane') continue;
      const x = originX + entity.position.x * cell;
      const y = originY + entity.position.z * cell;
      const half = Math.max(14, (cell * (entity.scale.x || 0.9)) / 2);
      if (Math.abs(px - x) <= half && Math.abs(py - y) <= half) {
        return entity.id;
      }
    }
    return null;
  }
}
