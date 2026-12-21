import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const DAYS_ES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDatePart(value: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatDisplay(value: string, includeTime: boolean): string {
  const parsed = parseDatePart(value);
  if (!parsed) return '';
  const dateStr = `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${parsed.year}`;
  if (!includeTime) return dateStr;
  const timeMatch = /T(\d{2}:\d{2})/.exec(value);
  return timeMatch ? `${dateStr} · ${timeMatch[1]}` : dateStr;
}

export interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  includeTime?: boolean;
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

export function DatePicker({
  id,
  value,
  onChange,
  includeTime = false,
  placeholder = 'Seleccionar fecha...',
  disabled = false,
  'aria-label': ariaLabel,
  className = '',
}: DatePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const parsed = parseDatePart(value);
  const now = new Date();
  const [viewYear, setViewYear] = useState(parsed?.year ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? now.getMonth());
  const timePart = /T(\d{2}:\d{2})/.exec(value)?.[1] ?? '08:00';

  useEffect(() => {
    if (!open) return;
    const p = parseDatePart(value);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [open, value]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popW = 264;
    const popH = includeTime ? 330 : 286;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= popH ? rect.bottom + 6 : Math.max(8, rect.top - popH - 6);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8);
    setPos({ top, left });
  }, [open, includeTime]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();

  const selectDay = (day: number) => {
    const isoDate = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
    onChange(includeTime ? `${isoDate}T${timePart}` : isoDate);
    if (!includeTime) setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectToday = () => {
    const isoDate = `${todayY}-${pad2(todayM + 1)}-${pad2(todayD)}`;
    onChange(includeTime ? `${isoDate}T${timePart}` : isoDate);
    setViewYear(todayY);
    setViewMonth(todayM);
    if (!includeTime) setOpen(false);
  };

  const display = formatDisplay(value, includeTime);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-between gap-2 text-left tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          open ? 'border-t1' : ''
        } ${className}`}
      >
        <span className={display ? 'truncate text-t1' : 'truncate text-t3'}>
          {display || placeholder}
        </span>
        <Calendar className="h-3.5 w-3.5 shrink-0 text-t3" />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: pos.top, left: pos.left, width: 264 }}
            className="select-menu-enter select-menu-surface fixed z-50 rounded-card border border-border-strong bg-card p-3"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Mes anterior"
                className="inline-flex size-7 items-center justify-center rounded-ctrl text-t2 transition-colors hover:bg-sub hover:text-t1"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold text-t1">
                {MONTHS_ES[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Mes siguiente"
                className="inline-flex size-7 items-center justify-center rounded-ctrl text-t2 transition-colors hover:bg-sub hover:text-t1"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[0.65625rem] font-semibold text-muted">
              {DAYS_ES.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center text-xs tabular-nums">
              {Array.from({ length: startOffset }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const isSelected =
                  parsed?.year === viewYear && parsed.month === viewMonth && parsed.day === day;
                const isToday = todayY === viewYear && todayM === viewMonth && todayD === day;

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      selectDay(day);
                    }}
                    className={`inline-flex h-7 w-full items-center justify-center rounded-ctrl text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-t1 font-semibold text-card'
                        : isToday
                          ? 'ring-1 ring-t1 text-t1 hover:bg-sub'
                          : 'text-t1 hover:bg-sub'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {includeTime && (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline pt-2.5">
                <span className="text-[0.6875rem] font-semibold text-t2">Hora</span>
                <input
                  type="time"
                  value={timePart}
                  onChange={(e) => {
                    const base = parsed
                      ? `${parsed.year}-${pad2(parsed.month + 1)}-${pad2(parsed.day)}`
                      : `${todayY}-${pad2(todayM + 1)}-${pad2(todayD)}`;
                    onChange(`${base}T${e.target.value}`);
                  }}
                  className="h-7 rounded-ctrl border border-border-strong bg-canvas px-2 text-xs text-t1 tabular-nums"
                />
              </div>
            )}

            <div className="mt-2.5 flex items-center justify-between border-t border-hairline pt-2">
              <button
                type="button"
                onClick={selectToday}
                className="rounded-ctrl px-2 py-1 text-[0.6875rem] font-semibold text-t2 transition-colors hover:bg-sub hover:text-t1"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                }}
                className="rounded-ctrl px-2 py-1 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
              >
                Listo
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
