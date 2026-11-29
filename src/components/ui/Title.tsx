import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type TitleProps = HTMLAttributes<HTMLHeadingElement> & {
  as?: 'h2' | 'h3';
  size?: 'title' | 'tipTitle';
};

const SIZE_CLASS = { title: 'text-title', tipTitle: 'text-tip-title' } as const;

/** Mono heading of a panel (`title`) or of a tooltip (`tipTitle`). */
export function Title({ as: Tag = 'h2', size = 'title', className, children, ...rest }: TitleProps) {
  return (
    <Tag className={cn('font-mono text-ink', SIZE_CLASS[size], className)} {...rest}>
      {children}
    </Tag>
  );
}
