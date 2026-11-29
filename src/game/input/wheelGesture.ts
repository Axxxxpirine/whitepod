import { ZOOM_STEP_FACTOR } from '../engine/Viewport';

/**
 * Turns wheel events into camera intents: by default every wheel zooms, like most games and maps.
 *
 * A browser cannot reliably tell a mouse from a trackpad: both arrive as pixel `wheel` events, and
 * a mouse with smooth scrolling (Logitech Logi Options+) sends each notch as a burst of small
 * deltas, exactly like a two-finger scroll. Zooming on every wheel works for all of them; players
 * who prefer two fingers to pan turn on `twoFingerPan`, and a classic mouse wheel still zooms then.
 */

export interface WheelSample {
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. Read it before the deltas: Firefox reports pixels otherwise. */
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  /** Legacy `WheelEvent.wheelDeltaY` (Chrome, Safari, Firefox): 120 per notch for a classic mouse. */
  readonly wheelDeltaY?: number;
  /** Event time in milliseconds. */
  readonly timeStamp: number;
}

export interface WheelOptions {
  /** Continuous scrolls (trackpad, smooth-scrolling mouse) pan instead of zooming. */
  readonly twoFingerPan: boolean;
}

/** Reads a DOM wheel event, `deltaMode` first: Firefox reports pixels once the deltas are read. */
export function wheelSampleOf(event: WheelEvent): WheelSample {
  const deltaMode = event.deltaMode;
  const legacy = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
  return {
    deltaMode,
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    wheelDeltaY: typeof legacy === 'number' ? legacy : undefined,
    timeStamp: event.timeStamp,
  };
}

export type WheelIntent =
  /** Eased zoom by `factor` (> 1 zooms in): notches that follow add up. */
  | { readonly kind: 'zoom'; readonly factor: number }
  /** Trackpad pinch: an exact factor, applied at once. */
  | { readonly kind: 'pinch'; readonly factor: number }
  | { readonly kind: 'pan'; readonly dx: number; readonly dy: number };

/** Events closer than this belong to the same gesture (trackpad momentum included). */
const GESTURE_GAP_MS = 200;
const LINES_PER_NOTCH = 3;
const WHEEL_DELTA_PER_NOTCH = 120;
const MAX_NOTCHES_PER_EVENT = 3;
/**
 * Zoom of a continuous scroll per pixel, in natural log: a Logitech smooth notch (≈ 340 px) zooms
 * about ×1.22, a 300 px trackpad swipe ×1.2.
 */
const CONTINUOUS_ZOOM_PER_PIXEL = 0.0006;
const PINCH_BASE = 1.01;

/** A classic wheel notch: lines, pages, or the legacy wheelDelta counting notches of 120. */
function notchCountOf(sample: WheelSample, delta: number): number | null {
  if (sample.deltaMode === 1) return Math.abs(delta) / LINES_PER_NOTCH;
  if (sample.deltaMode === 2) return 1;
  const { wheelDeltaY } = sample;
  if (sample.deltaX === 0 && wheelDeltaY !== undefined && wheelDeltaY !== 0 && wheelDeltaY % WHEEL_DELTA_PER_NOTCH === 0) {
    return Math.abs(wheelDeltaY) / WHEEL_DELTA_PER_NOTCH;
  }
  return null;
}

/** Zoom factor for a wheel delta (pixels, lines or pages per `deltaMode`); negative deltas zoom in. */
function zoomFactorOf(sample: WheelSample, delta: number): number {
  const maxLog = MAX_NOTCHES_PER_EVENT * Math.log(ZOOM_STEP_FACTOR);
  const notches = notchCountOf(sample, delta);
  const magnitude =
    notches !== null
      ? Math.min(MAX_NOTCHES_PER_EVENT, Math.max(1, notches)) * Math.log(ZOOM_STEP_FACTOR)
      : Math.min(maxLog, Math.abs(delta) * CONTINUOUS_ZOOM_PER_PIXEL);
  return Math.exp(delta < 0 ? magnitude : -magnitude);
}

export class WheelGestureClassifier {
  private gesture: 'zoom' | 'pan' | null = null;
  private lastTimeStamp = Number.NEGATIVE_INFINITY;

  classify(sample: WheelSample, options: WheelOptions = { twoFingerPan: false }): WheelIntent | null {
    const isNewGesture = sample.timeStamp - this.lastTimeStamp > GESTURE_GAP_MS;
    this.lastTimeStamp = sample.timeStamp;
    if (isNewGesture) this.gesture = null;

    if (sample.ctrlKey) {
      if (sample.deltaY === 0) return null;
      // Ctrl + wheel on Windows sends 100 px notches: the pinch formula would jump ×0.37 at once.
      if (notchCountOf(sample, sample.deltaY) !== null) {
        return { kind: 'zoom', factor: zoomFactorOf(sample, sample.deltaY) };
      }
      return { kind: 'pinch', factor: Math.pow(PINCH_BASE, -sample.deltaY) };
    }

    if (sample.shiftKey) {
      // With Shift held, macOS and Chrome turn a vertical wheel into a horizontal one (deltaY 0).
      const delta = sample.deltaY !== 0 ? sample.deltaY : sample.deltaX;
      if (delta === 0) return null;
      return { kind: 'zoom', factor: zoomFactorOf(sample, delta) };
    }

    if (options.twoFingerPan) {
      // Decided once per gesture: a swipe whose delta happens to look like a notch keeps panning.
      this.gesture ??= notchCountOf(sample, sample.deltaY) !== null ? 'zoom' : 'pan';
      if (this.gesture === 'pan') return { kind: 'pan', dx: sample.deltaX, dy: sample.deltaY };
    }

    if (sample.deltaY === 0) return null;
    return { kind: 'zoom', factor: zoomFactorOf(sample, sample.deltaY) };
  }
}
