import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  ariaLabel: string;
  className?: string;
}

interface IndicatorInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hasMeasuredRef = useRef(false);
  const [insets, setInsets] = useState<IndicatorInsets | null>(null);
  const [animate, setAnimate] = useState(false);

  const measure = useCallback(
    (shouldAnimate: boolean) => {
      const track = trackRef.current;
      const activeButton = buttonRefs.current.get(value);
      if (!track || !activeButton) return;

      const trackWidth = track.clientWidth;
      const trackHeight = track.clientHeight;
      const next: IndicatorInsets = {
        top: activeButton.offsetTop,
        left: activeButton.offsetLeft,
        right: Math.max(0, trackWidth - (activeButton.offsetLeft + activeButton.offsetWidth)),
        bottom: Math.max(0, trackHeight - (activeButton.offsetTop + activeButton.offsetHeight)),
      };

      setAnimate(shouldAnimate && hasMeasuredRef.current);
      setInsets((prev) =>
        prev &&
        prev.top === next.top &&
        prev.right === next.right &&
        prev.bottom === next.bottom &&
        prev.left === next.left
          ? prev
          : next,
      );
      hasMeasuredRef.current = true;
    },
    [value],
  );

  const optionsKey = options.map((o) => `${o.value}:${o.label}:${o.badge ?? ''}`).join('|');

  useLayoutEffect(() => {
    measure(true);
  }, [measure, optionsKey]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => {
      measure(false);
    });
    observer.observe(track);
    return () => {
      observer.disconnect();
    };
  }, [measure]);

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-flex max-w-full flex-wrap items-center rounded-ctrl border border-hairline bg-sub/80 p-0.5 dark:bg-canvas ${className}`}
    >
      {insets && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-card dark:bg-act ${
            animate
              ? 'transition-[clip-path] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
              : ''
          }`}
          style={{
            clipPath: `inset(${insets.top}px ${insets.right}px ${insets.bottom}px ${insets.left}px round 3px)`,
          }}
        />
      )}

      {options.map((option) => {
        const isActive = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(el) => {
              if (el) {
                buttonRefs.current.set(option.value, el);
              } else {
                buttonRefs.current.delete(option.value);
              }
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => {
              if (!isActive) {
                onChange(option.value);
              }
            }}
            className={`relative z-10 inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2.5 text-[0.6875rem] whitespace-nowrap transition-colors duration-150 ${
              isActive ? 'font-semibold text-t1' : 'font-medium text-t2 hover:text-t1'
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>{option.label}</span>
            {option.badge && (
              <span
                className={`inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.5 text-[0.625rem] font-semibold tabular-nums transition-colors duration-150 ${
                  isActive
                    ? 'bg-sub text-t1 dark:bg-canvas/75 dark:text-t1'
                    : 'bg-act/80 text-t2 dark:bg-sub dark:text-t2'
                }`}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
