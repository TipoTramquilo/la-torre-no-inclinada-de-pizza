import { useState, type ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';
import { TextShimmerWave } from './TextShimmerWave';

export interface FileDropZoneProps {
  onFileSelect: (file: File) => void;
  onClickBrowse: () => void;
  isUploading?: boolean;
  uploadingText?: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
  icon?: ReactNode;
}

export function FileDropZone({
  onFileSelect,
  onClickBrowse,
  isUploading = false,
  uploadingText = 'Subiendo archivo...',
  label,
  hint = 'Arrastra y suelta aquí o haz clic para explorar',
  disabled = false,
  className = '',
  icon,
}: FileDropZoneProps) {
  const [dragging, setDragging] = useState(false);

  const isDisabled = disabled || isUploading;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onClickBrowse}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDisabled) setDragging(true);
      }}
      onDragLeave={() => {
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (isDisabled) return;
        const file = e.dataTransfer.files[0];
        if (file) onFileSelect(file);
      }}
      className={`flex w-full flex-col items-center justify-center gap-1 rounded-ctrl border border-dashed px-3 py-3 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-65 ${
        dragging
          ? 'border-t1 bg-sub/90 text-t1'
          : 'border-border-strong bg-canvas/70 text-t1 hover:border-t2 hover:bg-sub/60'
      } ${className}`}
    >
      {isUploading ? (
        <TextShimmerWave className="font-mono text-xs font-semibold" duration={1}>
          {uploadingText}
        </TextShimmerWave>
      ) : (
        <>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-t1">
            {icon ?? <UploadCloud className="h-3.5 w-3.5 text-t2" />}
            <span>{dragging ? 'Suelta el archivo para subir' : label}</span>
          </span>
          {hint && <span className="text-[0.65625rem] text-muted">{hint}</span>}
        </>
      )}
    </button>
  );
}
