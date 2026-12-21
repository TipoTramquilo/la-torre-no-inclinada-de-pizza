import { Moon, Sun } from 'lucide-react';

interface ThemeSwitchProps {
  nightMode: boolean;
  onToggle: () => void;
}

export function ThemeSwitch({ nightMode, onToggle }: ThemeSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={nightMode}
      aria-label={nightMode ? 'Cambiar a modo claro' : 'Cambiar a modo nocturno'}
      title={nightMode ? 'Modo claro' : 'Modo nocturno'}
      onClick={onToggle}
      className="relative inline-flex size-9.5 shrink-0 items-center justify-center rounded-ctrl text-t2 transition-colors duration-200 hover:bg-sub hover:text-t1"
    >
      <Sun
        aria-hidden="true"
        className={`absolute h-4.5 w-4.5 transition-[transform,opacity,filter] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          nightMode
            ? 'scale-50 rotate-90 opacity-0 blur-[2px]'
            : 'scale-100 rotate-0 opacity-100 blur-0'
        }`}
      />
      <Moon
        aria-hidden="true"
        className={`absolute h-4.5 w-4.5 transition-[transform,opacity,filter] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          nightMode
            ? 'scale-100 rotate-0 opacity-100 blur-0'
            : 'scale-50 -rotate-90 opacity-0 blur-[2px]'
        }`}
      />
    </button>
  );
}
