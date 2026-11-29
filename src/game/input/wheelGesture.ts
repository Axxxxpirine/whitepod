/**
 * Tells a mouse wheel from a trackpad scroll, so the wheel zooms and two fingers pan.
 *
 * Browsers report both as `wheel` events in pixels. Delta size alone misleads: on macOS a mouse
 * notch starts around 4 px and only grows with acceleration, so the first notches looked like a
 * trackpad and panned the map before the zoom kicked in. The classifier reads the signals a mouse
 * leaves from its first notch, and decides once per gesture: a trackpad swipe that speeds up keeps
 * panning, a wheel keeps zooming.
 */

export interface WheelSample {
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. Read it before the deltas: Firefox reports pixels otherwise. */
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  /** Legacy `WheelEvent.wheelDeltaY` (Chrome, Safari, Firefox): 120 per notch for a mouse. */
  readonly wheelDeltaY?: number;
  /** Event time in milliseconds. */
  readonly timeStamp: number;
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
  /** `notches` > 0 zooms in. */
  | { readonly kind: 'zoom'; readonly notches: number }
  /** Trackpad pinch: an exact factor, applied as is. */
  | { readonly kind: 'pinch'; readonly factor: number }
  | { readonly kind: 'pan'; readonly dx: number; readonly dy: number };

/** Events closer than this belong to the same gesture (trackpad momentum included). */
const GESTURE_GAP_MS = 200;
/** Chrome on macOS: a mouse notch is a multiple of this delta. */
const MAC_CHROME_NOTCH_DELTA = 4.000244140625;
/** Smallest pixel delta that only a mouse notch produces at the start of a gesture (Windows, Linux). */
const LARGE_NOTCH_DELTA = 50;
const PIXELS_PER_NOTCH = 100;
const LINES_PER_NOTCH = 3;
const WHEEL_DELTA_PER_NOTCH = 120;
const MAX_NOTCHES_PER_EVENT = 3;
const PINCH_BASE = 1.01;

/** Signals that only a mouse wheel produces, at any point of a gesture. */
function hasMouseSignature(sample: WheelSample): boolean {
  if (sample.deltaMode !== 0) return true;
  const { deltaX, deltaY, wheelDeltaY } = sample;
  if (deltaX === 0 && deltaY !== 0 && Math.abs(deltaY) % MAC_CHROME_NOTCH_DELTA === 0) return true;
  // A trackpad's legacy wheelDelta is -3 × deltaY; a mouse's counts notches of 120.
  return (
    wheelDeltaY !== undefined &&
    Math.abs(wheelDeltaY) >= WHEEL_DELTA_PER_NOTCH &&
    Math.abs(wheelDeltaY + 3 * deltaY) > 1.5
  );
}

function notchesOf(sample: WheelSample, delta: number): number {
  let count: number;
  if (sample.wheelDeltaY !== undefined && Math.abs(sample.wheelDeltaY) >= WHEEL_DELTA_PER_NOTCH) {
    count = Math.abs(sample.wheelDeltaY) / WHEEL_DELTA_PER_NOTCH;
  } else if (sample.deltaMode === 1) {
    count = Math.abs(delta) / LINES_PER_NOTCH;
  } else if (sample.deltaMode === 2) {
    count = 1;
  } else {
    count = Math.abs(delta) / PIXELS_PER_NOTCH;
  }
  const clamped = Math.min(MAX_NOTCHES_PER_EVENT, Math.max(1, count));
  return delta < 0 ? clamped : -clamped;
}

export class WheelGestureClassifier {
  private gesture: 'zoom' | 'pan' | null = null;
  private lastTimeStamp = Number.NEGATIVE_INFINITY;

  classify(sample: WheelSample): WheelIntent | null {
    const isNewGesture = sample.timeStamp - this.lastTimeStamp > GESTURE_GAP_MS;
    this.lastTimeStamp = sample.timeStamp;
    if (isNewGesture) this.gesture = null;

    const mouse = hasMouseSignature(sample);

    if (sample.ctrlKey) {
      // Ctrl + wheel on Windows sends 100 px notches: a pinch formula would jump ×0.37 at once.
      if (sample.deltaY === 0) return null;
      if (mouse || Math.abs(sample.deltaY) >= LARGE_NOTCH_DELTA) {
        return { kind: 'zoom', notches: notchesOf(sample, sample.deltaY) };
      }
      return { kind: 'pinch', factor: Math.pow(PINCH_BASE, -sample.deltaY) };
    }

    if (sample.shiftKey) {
      // With Shift held, macOS and Chrome turn a vertical wheel into a horizontal one (deltaY 0).
      const delta = sample.deltaY !== 0 ? sample.deltaY : sample.deltaX;
      if (delta === 0) return null;
      return { kind: 'zoom', notches: notchesOf(sample, delta) };
    }

    if (this.gesture === null) {
      this.gesture = mouse || Math.abs(sample.deltaY) >= LARGE_NOTCH_DELTA ? 'zoom' : 'pan';
    } else if (this.gesture === 'pan' && mouse) {
      this.gesture = 'zoom';
    }

    if (this.gesture === 'zoom') {
      if (sample.deltaY === 0) return null;
      return { kind: 'zoom', notches: notchesOf(sample, sample.deltaY) };
    }
    return { kind: 'pan', dx: sample.deltaX, dy: sample.deltaY };
  }
}
