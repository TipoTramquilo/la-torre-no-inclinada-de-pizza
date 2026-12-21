import type { ComponentType } from 'react';
import { KpiValueSkeleton } from './Skeleton';

export interface KpiIconProps {
  className?: string;
  strokeWidth?: number;
  'aria-hidden'?: boolean;
}

export interface KpiItem {
  id: string;
  label: string;
  icon: ComponentType<KpiIconProps>;
  value: string;
  caption: string;
  meta?: string;
  loading?: boolean;
}

interface KpiStripProps {
  items: readonly KpiItem[];
}

function getDividerClasses(index: number, count: number): string {
  if (index === 0) return '';

  const baseVertical =
    'before:pointer-events-none before:absolute before:top-4 before:bottom-4 before:left-0 before:w-0 before:border-l before:border-hairline';
  const baseHorizontal =
    'after:pointer-events-none after:absolute after:top-0 after:right-5 after:left-5 after:h-0 after:border-t after:border-hairline';

  if (count === 3) {
    return `${baseVertical} before:hidden sm:before:block ${baseHorizontal} sm:after:hidden`;
  }

  // 4-column responsive strip: 1 col (<sm), 2 cols (sm..lg), 4 cols (lg+)
  if (index === 1) {
    return `${baseVertical} before:hidden sm:before:block ${baseHorizontal} sm:after:hidden`;
  }
  if (index === 2) {
    return `${baseVertical} before:hidden lg:before:block ${baseHorizontal} lg:after:hidden`;
  }
  return `${baseVertical} before:hidden sm:before:block ${baseHorizontal} lg:after:hidden`;
}

function getValueSizeClass(value: string): string {
  if (value.length >= 12) return 'text-[1.25rem] xl:text-[1.5rem]';
  if (value.length >= 9) return 'text-[1.5rem] xl:text-[1.8125rem]';
  return 'text-[1.875rem] xl:text-[2.125rem]';
}

export function KpiStrip({ items }: KpiStripProps) {
  const gridCols =
    items.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      className={`surface-card grid overflow-hidden rounded-card border border-hairline bg-card ${gridCols}`}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        const dividerClasses = getDividerClasses(index, items.length);
        const cellClasses = `relative flex min-h-27 flex-col justify-between px-4 py-3.5 xl:min-h-28 xl:px-5 xl:py-4 ${dividerClasses}`;

        const content = (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-t2" strokeWidth={1.75} aria-hidden />
                <span title={item.label} className="truncate text-xs font-medium text-t2">
                  {item.label}
                </span>
              </div>
              {item.meta ? (
                <span className="shrink-0 text-[0.6875rem] font-semibold tabular-nums text-t2">
                  {item.meta}
                </span>
              ) : null}
            </div>

            <div className="my-2">
              {item.loading ? (
                <KpiValueSkeleton />
              ) : (
                <strong
                  title={item.value}
                  className={`block truncate font-semibold leading-none tracking-[-0.02em] text-t1 tabular-nums ${getValueSizeClass(item.value)}`}
                >
                  {item.value}
                </strong>
              )}
            </div>

            <span title={item.caption} className="truncate text-[0.6875rem] text-muted">
              {item.caption}
            </span>
          </>
        );

        return (
          <div key={item.id} className={cellClasses}>
            {content}
          </div>
        );
      })}
    </section>
  );
}
