import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  dotClassName?: string;
}

export interface SelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  showTriggerDot?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  onSearchChange?: (query: string) => void;
}

interface MenuPosition {
  top: number;
  left?: number;
  right?: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  openUpward: boolean;
}

export function Select({
  id,
  value,
  onChange,
  options,
  placeholder = 'Seleccionar...',
  disabled = false,
  'aria-label': ariaLabel,
  className = '',
  menuClassName = '',
  align = 'left',
  showTriggerDot = false,
  searchable = false,
  searchPlaceholder = 'Buscar...',
  emptyMessage = 'Sin resultados.',
  onSearchChange,
}: SelectProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value],
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const filteredOptions = useMemo(() => {
    if (!searchable || onSearchChange) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, searchable, searchQuery, onSearchChange]);

  const findNextEnabledIndex = useCallback(
    (
      startIndex: number,
      direction: 1 | -1,
      list: readonly SelectOption[] = filteredOptions,
    ): number => {
      if (list.length === 0) return -1;
      for (let step = 0; step < list.length; step++) {
        const idx = (startIndex + direction * step + list.length) % list.length;
        if (!list[idx]?.disabled) {
          return idx;
        }
      }
      return -1;
    },
    [filteredOptions],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const gap = 4;
    const margin = 8;
    const preferredMaxH = 300;

    const spaceBelow = viewportH - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(preferredMaxH, openUpward ? spaceAbove : spaceBelow));

    const minWidth = Math.min(Math.max(rect.width, 168), viewportW - margin * 2);
    const maxWidth = Math.min(Math.max(rect.width, 320), viewportW - margin * 2);
    const top = openUpward ? rect.top - gap : rect.bottom + gap;

    if (align === 'right') {
      const right = Math.max(margin, viewportW - rect.right);
      const availableLeftWidth = Math.max(168, viewportW - right - margin);
      setPosition({
        top,
        right,
        minWidth: Math.min(minWidth, availableLeftWidth),
        maxWidth: Math.min(maxWidth, availableLeftWidth),
        maxHeight,
        openUpward,
      });
      return;
    }

    let left = rect.left;
    if (left + minWidth > viewportW - margin) {
      left = Math.max(margin, viewportW - margin - minWidth);
    }
    if (left < margin) {
      left = margin;
    }

    setPosition({ top, left, minWidth, maxWidth, maxHeight, openUpward });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    const handleResize = () => {
      updatePosition();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || !searchable) return undefined;
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [open, searchable]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl = menuRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${String(activeIndex)}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const openMenu = (preferredIndex?: number) => {
    if (disabled) return;
    setSearchQuery('');
    onSearchChange?.('');
    const startIdx =
      preferredIndex ??
      (selectedIndex >= 0 && !options[selectedIndex]?.disabled
        ? selectedIndex
        : findNextEnabledIndex(0, 1, options));
    setActiveIndex(startIdx);
    setOpen(true);
  };

  const selectOption = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setSearchQuery('');
    onSearchChange?.('');
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        const start = activeIndex < 0 ? 0 : activeIndex + 1;
        setActiveIndex(findNextEnabledIndex(start, 1));
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        const start = activeIndex < 0 ? filteredOptions.length - 1 : activeIndex - 1;
        setActiveIndex(findNextEnabledIndex(start, -1));
        break;
      }
      case 'Enter': {
        e.preventDefault();
        const opt = activeIndex >= 0 ? filteredOptions[activeIndex] : undefined;
        if (opt && !opt.disabled) {
          selectOption(opt);
        }
        break;
      }
      case 'Escape': {
        e.preventDefault();
        setOpen(false);
        setSearchQuery('');
        onSearchChange?.('');
        triggerRef.current?.focus();
        break;
      }
      default:
        break;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        const start = activeIndex < 0 ? 0 : activeIndex + 1;
        setActiveIndex(findNextEnabledIndex(start, 1));
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        const start = activeIndex < 0 ? filteredOptions.length - 1 : activeIndex - 1;
        setActiveIndex(findNextEnabledIndex(start, -1));
        break;
      }
      case 'Home': {
        e.preventDefault();
        setActiveIndex(findNextEnabledIndex(0, 1));
        break;
      }
      case 'End': {
        e.preventDefault();
        setActiveIndex(findNextEnabledIndex(filteredOptions.length - 1, -1));
        break;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        const opt = activeIndex >= 0 ? filteredOptions[activeIndex] : undefined;
        if (opt && !opt.disabled) {
          selectOption(opt);
        }
        break;
      }
      case 'Escape': {
        e.preventDefault();
        setOpen(false);
        break;
      }
      case 'Tab': {
        setOpen(false);
        break;
      }
      default:
        break;
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center justify-between gap-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          open ? 'border-t1' : ''
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {showTriggerDot && selectedOption?.dotClassName && (
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${selectedOption.dotClassName}`}
            />
          )}
          <span className={`truncate ${selectedOption ? '' : 'text-t3'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: position.openUpward ? undefined : position.top,
              bottom: position.openUpward ? window.innerHeight - position.top : undefined,
              left: position.left,
              right: position.right,
              minWidth: position.minWidth,
              maxWidth: position.maxWidth,
            }}
            className={`select-menu-enter select-menu-surface z-60 overflow-hidden rounded-card border border-border-strong bg-card py-1.5 pr-1 pl-1.5 text-t1 ${menuClassName}`}
          >
            {searchable && (
              <div className="mb-1.5 border-b border-hairline pr-1 pb-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      const nextQuery = e.target.value;
                      setSearchQuery(nextQuery);
                      onSearchChange?.(nextQuery);
                      const q = nextQuery.trim().toLowerCase();
                      const nextList = q
                        ? options.filter((opt) => opt.label.toLowerCase().includes(q))
                        : options;
                      setActiveIndex(findNextEnabledIndex(0, 1, nextList));
                    }}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={searchPlaceholder}
                    className="h-8 w-full rounded-ctrl border border-border-strong bg-canvas pr-2.5 pl-8 text-xs text-t1 placeholder:text-t3 focus:border-t1"
                  />
                </div>
              </div>
            )}
            <div
              style={{
                maxHeight: searchable ? Math.max(96, position.maxHeight - 46) : position.maxHeight,
              }}
              className="select-scroll flex flex-col gap-0.5 overflow-y-auto overscroll-contain pr-0.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-2.5 py-3 text-center text-xs text-muted">{emptyMessage}</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={`${opt.value}-${String(idx)}`}
                      type="button"
                      role="option"
                      data-option-index={idx}
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setActiveIndex(idx);
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => {
                        selectOption(opt);
                      }}
                      className={`flex w-full shrink-0 items-center justify-between gap-2 rounded-ctrl px-2.5 py-2 text-left text-xs transition-colors ${
                        opt.disabled
                          ? 'cursor-not-allowed text-t3 opacity-60'
                          : isSelected
                            ? 'bg-bridge font-semibold text-bridge-fg'
                            : isActive
                              ? 'bg-sub text-t1'
                              : 'text-t2 hover:bg-sub hover:text-t1'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        {opt.dotClassName && (
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${opt.dotClassName}`}
                          />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {isSelected && (
                        <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-accent" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
