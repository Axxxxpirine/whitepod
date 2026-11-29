import { GRID_WIDTH, GRID_HEIGHT, TILE_SIZE } from '../constants';

export interface VisibleTileRange {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ViewportSnapshot {
  readonly centerX: number;
  readonly centerY: number;
  readonly zoom: number;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const VIEWPORT_PADDING = 2;
/** Zoom factor of one wheel notch or one zoom key press. */
export const ZOOM_STEP_FACTOR = 1.15;
/** Exponential easing rate of the smooth zoom, per second: 95 % of the way in about 0.17 s. */
const ZOOM_EASING_RATE = 18;
/** Below this log-distance to the target, the smooth zoom lands on it. */
const ZOOM_SNAP_LOG_DISTANCE = 0.002;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class Viewport {
  centerX: number;
  centerY: number;
  zoom: number;
  screenWidth: number;
  screenHeight: number;
  private readonly onChange: (() => void) | null;
  /** Zoom the smooth zoom eases toward, null when idle. */
  private zoomTarget: number | null = null;
  private zoomAnchorX = 0;
  private zoomAnchorY = 0;

  constructor(screenWidth: number, screenHeight: number, onChange: (() => void) | null = null) {
    this.screenWidth = screenWidth;
    this.screenHeight = screenHeight;
    this.zoom = 1;
    this.centerX = (GRID_WIDTH * TILE_SIZE) / 2;
    this.centerY = (GRID_HEIGHT * TILE_SIZE) / 2;
    this.onChange = onChange;
  }

  getVisibleTileRange(): VisibleTileRange {
    const halfW = this.screenWidth / 2 / this.zoom;
    const halfH = this.screenHeight / 2 / this.zoom;

    const x0 = Math.max(0, Math.floor((this.centerX - halfW) / TILE_SIZE) - VIEWPORT_PADDING);
    const y0 = Math.max(0, Math.floor((this.centerY - halfH) / TILE_SIZE) - VIEWPORT_PADDING);
    const x1 = Math.min(GRID_WIDTH - 1, Math.ceil((this.centerX + halfW) / TILE_SIZE) + VIEWPORT_PADDING);
    const y1 = Math.min(GRID_HEIGHT - 1, Math.ceil((this.centerY + halfH) / TILE_SIZE) + VIEWPORT_PADDING);

    return { x0, y0, x1, y1 };
  }

  pan(dx: number, dy: number): void {
    const nextCenterX = clamp(
      this.centerX + dx / this.zoom,
      0,
      GRID_WIDTH * TILE_SIZE,
    );
    const nextCenterY = clamp(
      this.centerY + dy / this.zoom,
      0,
      GRID_HEIGHT * TILE_SIZE,
    );
    if (nextCenterX === this.centerX && nextCenterY === this.centerY) return;
    this.centerX = nextCenterX;
    this.centerY = nextCenterY;
    this.onChange?.();
  }

  /** Zooms at once by `factor`, keeping the world point under the screen point fixed. */
  zoomAt(screenX: number, screenY: number, factor: number): void {
    this.zoomTarget = null;
    this.setZoomAt(screenX, screenY, clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM));
  }

  /**
   * Starts or extends an eased zoom by `factor` toward the screen point: notches that arrive
   * while it runs add up on the target, and `advance` moves the camera each frame.
   */
  zoomSmoothlyAt(screenX: number, screenY: number, factor: number): void {
    const target = clamp((this.zoomTarget ?? this.zoom) * factor, MIN_ZOOM, MAX_ZOOM);
    this.zoomAnchorX = screenX;
    this.zoomAnchorY = screenY;
    this.zoomTarget = target === this.zoom ? null : target;
  }

  get isZoomAnimating(): boolean {
    return this.zoomTarget !== null;
  }

  /** Moves the smooth zoom one frame forward. Exponential easing in log space: frame-rate independent. */
  advance(dtSeconds: number): void {
    const target = this.zoomTarget;
    if (target === null || dtSeconds <= 0) return;
    const logZoom = Math.log(this.zoom);
    const logTarget = Math.log(target);
    const nextLog = logZoom + (logTarget - logZoom) * (1 - Math.exp(-ZOOM_EASING_RATE * dtSeconds));
    const lands = Math.abs(logTarget - nextLog) < ZOOM_SNAP_LOG_DISTANCE;
    if (lands) this.zoomTarget = null;
    this.setZoomAt(this.zoomAnchorX, this.zoomAnchorY, lands ? target : Math.exp(nextLog));
  }

  private setZoomAt(screenX: number, screenY: number, newZoom: number): void {
    if (newZoom === this.zoom) return;

    // Keep the world point under the cursor fixed
    const worldX = this.centerX + (screenX - this.screenWidth / 2) / this.zoom;
    const worldY = this.centerY + (screenY - this.screenHeight / 2) / this.zoom;

    // Clamped like pan(): zooming on a corner of the screen at the edge of the
    // map must not carry the camera outside it.
    this.centerX = clamp(worldX - (screenX - this.screenWidth / 2) / newZoom, 0, GRID_WIDTH * TILE_SIZE);
    this.centerY = clamp(worldY - (screenY - this.screenHeight / 2) / newZoom, 0, GRID_HEIGHT * TILE_SIZE);
    this.zoom = newZoom;
    this.onChange?.();
  }

  resize(width: number, height: number): void {
    if (width === this.screenWidth && height === this.screenHeight) return;
    this.screenWidth = width;
    this.screenHeight = height;
    this.onChange?.();
  }

  getSnapshot(): ViewportSnapshot {
    return {
      centerX: this.centerX,
      centerY: this.centerY,
      zoom: this.zoom,
    };
  }

  restore(snapshot: ViewportSnapshot): void {
    this.zoomTarget = null;
    const nextCenterX = clamp(snapshot.centerX, 0, GRID_WIDTH * TILE_SIZE);
    const nextCenterY = clamp(snapshot.centerY, 0, GRID_HEIGHT * TILE_SIZE);
    const nextZoom = clamp(snapshot.zoom, MIN_ZOOM, MAX_ZOOM);
    const changed =
      nextCenterX !== this.centerX ||
      nextCenterY !== this.centerY ||
      nextZoom !== this.zoom;
    this.centerX = nextCenterX;
    this.centerY = nextCenterY;
    this.zoom = nextZoom;
    if (changed) {
      this.onChange?.();
    }
  }
}
