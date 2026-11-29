import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type TitleProps = HTMLAttributes<HTMLHeadingElement> & {
  /** `p` for titles that must stay out of the page's heading outline (tooltips, which are always in the DOM). */
  as?: 'h1' | 'h2' | 'h3' | 'p';
  size?: 'title' | 'tipTitle';
};

const SIZE_CLASS = { title: 'text-title', tipTitle: 'text-tip-title' } as const;

/**
 * Mono heading of a panel (`title`) or of a tooltip (`tipTitle`): uppercase, tracked, normal caps.
 */
export function Title({ as: Tag = 'h2', size = 'title', className, children, ...rest }: TitleProps) {
  return (
    <Tag className={cn('font-mono font-normal uppercase tracking-[0.06em] text-ink break-words', SIZE_CLASS[size], className)} {...rest}>
      {children}
    </Tag>
  );
}
