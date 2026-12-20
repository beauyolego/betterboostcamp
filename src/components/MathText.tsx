import { useMemo } from 'react';
import { renderMathText } from '@/lib/katex';

interface MathTextProps {
  text: string;
  className?: string;
}

export function MathText({ text, className }: MathTextProps) {
  const html = useMemo(() => renderMathText(text), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
