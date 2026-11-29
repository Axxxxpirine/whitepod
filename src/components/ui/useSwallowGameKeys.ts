import { useEffect, useLayoutEffect, useRef } from 'react';

type KeyHandler = (event: KeyboardEvent) => void;

interface KeyLayer {
  /** Stacking level (`DESIGN_TOKENS.layer`): the highest open layer gets the keys. */
  readonly layer: number;
  readonly handler: { current: KeyHandler | undefined };
}

/** Modal layers open now, in the order they opened. */
const open: KeyLayer[] = [];

/** The layer drawn on top: highest level, the latest one among equals. */
function topmost(): KeyLayer | undefined {
  let top: KeyLayer | undefined;
  for (const layer of open) if (!top || layer.layer >= top.layer) top = layer;
  return top;
}

function onWindowKeyDown(event: KeyboardEvent): void {
  const top = topmost();
  if (!top) return;
  // Every game shortcut listens on window (bubble) or document: stopped here, in the
  // capture phase, none of them runs. The browser's own handling (typing in a
  // field, Tab, Enter or Space on a button) still happens.
  event.stopPropagation();
  top.handler.current?.(event);
}

export interface SwallowGameKeysOptions {
  /** Stacking level of the layer (`DESIGN_TOKENS.layer.screen`, `.dialog`). */
  readonly layer: number;
  /** Keys for this layer, only while it is the topmost one (Escape, Tab…). */
  readonly onKey?: KeyHandler;
}

/**
 * Makes a screen or dialog keyboard-modal while `active`: no keydown reaches
 * the game (tools, rotation, deletion, camera). When several are open (a
 * dialog over the start screen), only the topmost one hears the keys, so one
 * Escape closes one layer.
 */
export function useSwallowGameKeys(active: boolean, { layer, onKey }: SwallowGameKeysOptions): void {
  const handler = useRef(onKey);
  useLayoutEffect(() => {
    handler.current = onKey;
  });

  useEffect(() => {
    if (!active) return;
    const entry: KeyLayer = { layer, handler };
    open.push(entry);
    if (open.length === 1) window.addEventListener('keydown', onWindowKeyDown, true);
    return () => {
      open.splice(open.indexOf(entry), 1);
      if (open.length === 0) window.removeEventListener('keydown', onWindowKeyDown, true);
    };
  }, [active, layer]);
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps Tab and Shift+Tab cycling inside `root` (call it from a layer's `onKey`). */
export function trapTabFocus(event: KeyboardEvent, root: HTMLElement | null): void {
  if (event.key !== 'Tab' || !root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  const focused = document.activeElement;
  const inside = focused instanceof Node && root.contains(focused);
  if (event.shiftKey ? !inside || focused === first : !inside || focused === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
