import type { ReactNode } from 'react';
import { Tooltip } from './Tooltip';

export { TooltipBubble } from './Tooltip';

interface HoverTooltipProps {
  content: ReactNode;
  children: ReactNode;
  id?: string;
}

/** Legacy name of `Tooltip` (above its anchor), kept for the HUD. */
export function HoverTooltip({ content, children, id }: HoverTooltipProps) {
  return (
    <Tooltip id={id} content={content}>
      {children}
    </Tooltip>
  );
}
