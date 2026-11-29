import { describe, it, expect } from 'vitest';
import { WheelGestureClassifier, type WheelSample, type WheelIntent } from '@/game/input/wheelGesture';
import { ZOOM_STEP_FACTOR } from '@/game/engine/Viewport';

function sample(partial: Partial<WheelSample>): WheelSample {
  return {
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    ctrlKey: false,
    shiftKey: false,
    timeStamp: 0,
    ...partial,
  };
}

function zoomOf(intent: WheelIntent | null): number {
  if (intent?.kind !== 'zoom') throw new Error(`expected a zoom, got ${JSON.stringify(intent)}`);
  return intent.factor;
}

/** One notch of a Logitech mouse with Logi Options+ smooth scrolling, as recorded in Chrome on macOS. */
const LOGITECH_SMOOTH_NOTCH_DOWN = [13, 13, 20, 70, 111, 111];

describe('WheelGestureClassifier', () => {
  describe('by default, every wheel zooms', () => {
    it('zooms one step per classic mouse notch', () => {
      const classifier = new WheelGestureClassifier();
      // Chrome on macOS: 40 px and a legacy wheelDelta of 120 per notch.
      expect(zoomOf(classifier.classify(sample({ deltaY: -40, wheelDeltaY: 120 })))).toBeCloseTo(ZOOM_STEP_FACTOR);
      // Windows: 100 px per notch.
      expect(zoomOf(classifier.classify(sample({ deltaY: 100, wheelDeltaY: -120, timeStamp: 500 })))).toBeCloseTo(
        1 / ZOOM_STEP_FACTOR,
      );
      // Firefox: lines.
      expect(zoomOf(classifier.classify(sample({ deltaY: 3, deltaMode: 1, timeStamp: 1000 })))).toBeCloseTo(
        1 / ZOOM_STEP_FACTOR,
      );
      expect(zoomOf(classifier.classify(sample({ deltaY: -1, deltaMode: 2, timeStamp: 1500 })))).toBeCloseTo(
        ZOOM_STEP_FACTOR,
      );
    });

    it('counts several notches in one event, capped at three', () => {
      const classifier = new WheelGestureClassifier();
      expect(zoomOf(classifier.classify(sample({ deltaY: -80, wheelDeltaY: 240 })))).toBeCloseTo(ZOOM_STEP_FACTOR ** 2);
      expect(zoomOf(classifier.classify(sample({ deltaY: 30, deltaMode: 1 })))).toBeCloseTo(ZOOM_STEP_FACTOR ** -3);
    });

    it('zooms out on a Logitech smooth-scrolling notch, about as much as a few classic notches', () => {
      const classifier = new WheelGestureClassifier();
      let factor = 1;
      LOGITECH_SMOOTH_NOTCH_DOWN.forEach((deltaY, i) => {
        factor *= zoomOf(classifier.classify(sample({ deltaY, wheelDeltaY: -3 * deltaY, timeStamp: i * 30 })));
      });
      expect(factor).toBeLessThan(1 / ZOOM_STEP_FACTOR);
      expect(factor).toBeGreaterThan(ZOOM_STEP_FACTOR ** -3);
    });

    it('zooms in proportion to a trackpad two-finger scroll', () => {
      const classifier = new WheelGestureClassifier();
      const small = zoomOf(classifier.classify(sample({ deltaX: 0.5, deltaY: -2.5, wheelDeltaY: 7 })));
      const large = zoomOf(classifier.classify(sample({ deltaX: 1, deltaY: -25, wheelDeltaY: 75, timeStamp: 16 })));
      expect(small).toBeGreaterThan(1);
      expect(large).toBeGreaterThan(small);
    });

    it('ignores a purely horizontal trackpad swipe', () => {
      expect(new WheelGestureClassifier().classify(sample({ deltaX: 12 }))).toBeNull();
    });
  });

  describe('with two-finger panning turned on', () => {
    const options = { twoFingerPan: true };

    it('pans with a trackpad scroll, even when a fast swipe grows large', () => {
      const classifier = new WheelGestureClassifier();
      expect(classifier.classify(sample({ deltaX: 1.5, deltaY: 2.25 }), options)).toEqual({
        kind: 'pan',
        dx: 1.5,
        dy: 2.25,
      });
      // 40 px happens to look like a mouse notch (wheelDelta 120): the gesture is already a pan.
      expect(classifier.classify(sample({ deltaY: 40, wheelDeltaY: -120, timeStamp: 16 }), options)).toEqual({
        kind: 'pan',
        dx: 0,
        dy: 40,
      });
    });

    it('still zooms with a classic mouse wheel, for the whole gesture', () => {
      const classifier = new WheelGestureClassifier();
      expect(zoomOf(classifier.classify(sample({ deltaY: -40, wheelDeltaY: 120 }), options))).toBeCloseTo(
        ZOOM_STEP_FACTOR,
      );
      expect(classifier.classify(sample({ deltaY: -7, timeStamp: 40 }), options)).toMatchObject({ kind: 'zoom' });
    });

    it('starts a new gesture after a pause', () => {
      const classifier = new WheelGestureClassifier();
      classifier.classify(sample({ deltaY: 2.5 }), options);
      expect(classifier.classify(sample({ deltaY: -40, wheelDeltaY: 120, timeStamp: 16 }), options)).toMatchObject({
        kind: 'pan',
      });
      expect(classifier.classify(sample({ deltaY: -40, wheelDeltaY: 120, timeStamp: 1000 }), options)).toMatchObject({
        kind: 'zoom',
      });
    });
  });

  it('turns a pinch into an exact zoom', () => {
    const intent = new WheelGestureClassifier().classify(sample({ deltaY: -10, ctrlKey: true }));
    expect(intent).toMatchObject({ kind: 'pinch' });
    expect(intent?.kind === 'pinch' && intent.factor).toBeCloseTo(Math.pow(1.01, 10));
  });

  it('zooms by notches with Ctrl and a mouse wheel instead of a huge pinch jump', () => {
    expect(zoomOf(new WheelGestureClassifier().classify(sample({ deltaY: 100, wheelDeltaY: -120, ctrlKey: true })))).toBeCloseTo(
      1 / ZOOM_STEP_FACTOR,
    );
  });

  it('zooms with Shift, including when the browser turns the wheel horizontal', () => {
    const options = { twoFingerPan: true };
    expect(zoomOf(new WheelGestureClassifier().classify(sample({ deltaX: -40, shiftKey: true }), options))).toBeGreaterThan(1);
    expect(new WheelGestureClassifier().classify(sample({ shiftKey: true }), options)).toBeNull();
  });
});
