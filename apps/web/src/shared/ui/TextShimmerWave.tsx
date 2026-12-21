import type { CSSProperties } from 'react';

export interface TextShimmerWaveProps {
  children: string;
  className?: string;
  duration?: number;
}

export function TextShimmerWave({
  children,
  className = '',
  duration = 1.1,
}: TextShimmerWaveProps) {
  return (
    <span className={`inline-flex items-baseline ${className}`} aria-live="polite">
      {children.split('').map((char, i) => {
        const delay = `${((i * duration) / Math.max(children.length, 1)).toFixed(3)}s`;
        const style: CSSProperties = {
          animationDuration: `${duration}s`,
          animationDelay: delay,
        };
        return (
          <span
            key={`${i}-${char}`}
            style={style}
            className="shimmer-wave-char inline-block whitespace-pre"
          >
            {char}
          </span>
        );
      })}
    </span>
  );
}
