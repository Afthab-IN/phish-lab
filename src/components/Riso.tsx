import type { ElementType, ReactNode } from 'react';

interface RisoProps {
  as?: ElementType;
  children: string;
  tone?: 'blue' | 'ink';
  className?: string;
  id?: string;
  extra?: ReactNode;
}

/**
 * A heading printed in two plates: the blue plate carries the readable text, and an aria-hidden
 * pink plate sits slightly out of register on top, multiplied like real riso ink.
 */
export function Riso({ as: Tag = 'h1', children, tone = 'blue', className, id }: RisoProps) {
  return (
    <Tag id={id} className={`riso${tone === 'ink' ? ' riso--ink' : ''}${className ? ` ${className}` : ''}`}>
      <span className="riso__ink">{children}</span>
      <span className="riso__ghost" aria-hidden="true">
        {children}
      </span>
    </Tag>
  );
}
