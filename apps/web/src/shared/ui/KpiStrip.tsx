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
  onClick?: () => void;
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

export function KpiStrip({ items }: KpiStripProps) {
  const gridCols =
    items.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      className={`grid overflow-hidden rounded-card border border-hairline bg-card ${gridCols}`}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        const dividerClasses = getDividerClasses(index, items.length);
        const cellClasses = `relative flex min-h-28 flex-col justify-between px-5 py-4 ${dividerClasses}`;

        const content = (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                <span className="truncate text-xs font-medium text-muted">{item.label}</span>
              </div>
              {item.meta ? (
                <span className="shrink-0 text-[0.6875rem] font-semibold tabular-nums text-t2">
                  {item.meta}
                </span>
              ) : null}
            </div>

            <div className="my-2.5">
              {item.loading ? (
                <KpiValueSkeleton />
              ) : (
                <strong className="block truncate text-[2.125rem] font-semibold leading-none tracking-tight text-t1 tabular-nums">
                  {item.value}
                </strong>
              )}
            </div>

            <span className="truncate text-[0.6875rem] text-t3">{item.caption}</span>
          </>
        );

        if (item.onClick) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`${cellClasses} cursor-pointer text-left transition-colors hover:bg-sub/40 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-t1`}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={item.id} className={cellClasses}>
            {content}
          </div>
        );
      })}
    </section>
  );
}
