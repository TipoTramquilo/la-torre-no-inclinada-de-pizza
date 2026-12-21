import { useRef } from 'react';
import type { ReactNode } from 'react';

interface UseFilePickerOptions<TContext> {
  accept?: string;
  disabled?: boolean;
  onSelect: (file: File, context: TContext) => void;
}

interface UseFilePickerResult<TContext> {
  open: (...args: TContext extends void ? [] : [context: TContext]) => void;
  input: ReactNode;
}

/**
 * Hook genérico para disparar un selector de archivos desde un `<button type="button">` real,
 * evitando `<label><input type="file" className="sr-only" /></label>` dentro de tablas o modales.
 */
export function useFilePicker<TContext = void>(
  options: UseFilePickerOptions<TContext>,
): UseFilePickerResult<TContext> {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const contextRef = useRef<TContext | undefined>(undefined);

  const open: UseFilePickerResult<TContext>['open'] = (...args) => {
    contextRef.current = args[0] as TContext | undefined;
    inputRef.current?.click();
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={options.accept}
      disabled={options.disabled}
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        const ctx = contextRef.current as TContext;
        contextRef.current = undefined;
        e.target.value = '';
        if (file) {
          options.onSelect(file, ctx);
        }
      }}
    />
  );

  return { open, input };
}
