import { describe, it, expect } from 'vitest';
import { WheelGestureClassifier, type WheelSample } from '@/game/input/wheelGesture';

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

// Chrome on macOS: a mouse notch is a multiple of this value, whatever the acceleration.
const MAC_CHROME_NOTCH = 4.000244140625;

describe('WheelGestureClassifier', () => {
  it('zooms from the first notch of a macOS mouse wheel, before acceleration grows the delta', () => {
    const classifier = new WheelGestureClassifier();
    expect(classifier.classify(sample({ deltaY: -MAC_CHROME_NOTCH, timeStamp: 0 }))).toEqual({
      kind: 'zoom',
      notches: 1,
    });
    expect(classifier.classify(sample({ deltaY: -2 * MAC_CHROME_NOTCH, timeStamp: 30 }))).toMatchObject({
      kind: 'zoom',
    });
  });

  it('recognizes a mouse notch by its legacy wheelDelta, which a trackpad ties to deltaY', () => {
    const classifier = new WheelGestureClassifier();
    expect(classifier.classify(sample({ deltaY: 3, wheelDeltaY: -120 }))).toEqual({ kind: 'zoom', notches: -1 });

    const trackpad = new WheelGestureClassifier();
    expect(trackpad.classify(sample({ deltaY: 3, wheelDeltaY: -9 }))).toEqual({ kind: 'pan', dx: 0, dy: 3 });
  });

  it('zooms on line and page wheels and on large pixel notches', () => {
    expect(new WheelGestureClassifier().classify(sample({ deltaY: 3, deltaMode: 1 }))).toEqual({
      kind: 'zoom',
      notches: -1,
    });
    expect(new WheelGestureClassifier().classify(sample({ deltaY: -1, deltaMode: 2 }))).toEqual({
      kind: 'zoom',
      notches: 1,
    });
    expect(new WheelGestureClassifier().classify(sample({ deltaY: 100 }))).toEqual({ kind: 'zoom', notches: -1 });
  });

  it('counts several notches in one event, capped', () => {
    expect(new WheelGestureClassifier().classify(sample({ deltaY: -2, wheelDeltaY: 240 }))).toEqual({
      kind: 'zoom',
      notches: 2,
    });
    expect(new WheelGestureClassifier().classify(sample({ deltaY: 1200 }))).toEqual({ kind: 'zoom', notches: -3 });
  });

  it('pans with a trackpad two-finger scroll, even when a fast swipe grows past a mouse notch', () => {
    const classifier = new WheelGestureClassifier();
    expect(classifier.classify(sample({ deltaX: 1.5, deltaY: 2.25, timeStamp: 0 }))).toEqual({
      kind: 'pan',
      dx: 1.5,
      dy: 2.25,
    });
    expect(classifier.classify(sample({ deltaX: 4, deltaY: 80, timeStamp: 16 }))).toEqual({
      kind: 'pan',
      dx: 4,
      dy: 80,
    });
  });

  it('starts a new gesture after a pause, so a wheel used after a trackpad scroll zooms', () => {
    const classifier = new WheelGestureClassifier();
    classifier.classify(sample({ deltaY: 2.5, timeStamp: 0 }));
    expect(classifier.classify(sample({ deltaY: 100, timeStamp: 16 }))).toMatchObject({ kind: 'pan' });
    expect(classifier.classify(sample({ deltaY: 100, timeStamp: 1000 }))).toMatchObject({ kind: 'zoom' });
  });

  it('keeps zooming for the rest of a mouse gesture', () => {
    const classifier = new WheelGestureClassifier();
    classifier.classify(sample({ deltaY: 100, timeStamp: 0 }));
    expect(classifier.classify(sample({ deltaY: 7, timeStamp: 40 }))).toEqual({ kind: 'zoom', notches: -1 });
  });

  it('turns a pinch into a proportional zoom', () => {
    const intent = new WheelGestureClassifier().classify(sample({ deltaY: -10, ctrlKey: true }));
    expect(intent).toMatchObject({ kind: 'pinch' });
    expect(intent?.kind === 'pinch' && intent.factor).toBeCloseTo(Math.pow(1.01, 10));
  });

  it('zooms by notches with Ctrl and a mouse wheel instead of a huge pinch jump', () => {
    expect(new WheelGestureClassifier().classify(sample({ deltaY: 100, ctrlKey: true }))).toEqual({
      kind: 'zoom',
      notches: -1,
    });
  });

  it('zooms with Shift, including when the browser turns the wheel horizontal', () => {
    expect(new WheelGestureClassifier().classify(sample({ deltaX: -3, shiftKey: true }))).toEqual({
      kind: 'zoom',
      notches: 1,
    });
    expect(new WheelGestureClassifier().classify(sample({ shiftKey: true }))).toBeNull();
  });
});
