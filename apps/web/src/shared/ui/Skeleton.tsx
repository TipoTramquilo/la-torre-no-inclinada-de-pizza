interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`animate-pulse rounded-ctrl bg-sub ${className}`} />;
}

export function KpiValueSkeleton() {
  return <Skeleton className="my-1 h-7 w-16" />;
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

const COLUMN_WIDTHS = ['w-28', 'w-32', 'w-36', 'w-24', 'w-20', 'w-16', 'w-14'];

export function TableSkeleton({ rows = 6, columns = 6 }: TableSkeletonProps) {
  return (
    <div role="status" aria-label="Cargando datos" className="-mx-5 overflow-x-auto">
      <div className="flex flex-col divide-y divide-hairline">
        <div className="flex items-center gap-4 px-5 py-2.5">
          {Array.from({ length: columns }, (_, colIdx) => (
            <Skeleton key={colIdx} className="h-3 max-w-28 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_row, rowIdx) => (
          <div key={rowIdx} className="flex items-center gap-4 px-5 py-3.5">
            {Array.from({ length: columns }, (_col, colIdx) => (
              <div key={colIdx} className="flex flex-1 flex-col gap-1.5">
                <Skeleton
                  className={`h-3.5 ${COLUMN_WIDTHS[(rowIdx + colIdx) % COLUMN_WIDTHS.length]}`}
                />
                {colIdx < 2 && <Skeleton className="h-2.5 w-20 opacity-70" />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Cargando lista" className="flex flex-col gap-1.5">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between rounded-ctrl border border-hairline bg-canvas px-3 py-2.5"
        >
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-2.5 w-24 opacity-70" />
          </div>
          <Skeleton className="h-5 w-16 rounded-chip" />
        </div>
      ))}
    </div>
  );
}
