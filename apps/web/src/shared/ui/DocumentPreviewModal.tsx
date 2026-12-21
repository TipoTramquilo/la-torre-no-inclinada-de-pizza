import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, X } from 'lucide-react';
import {
  subscribeDocumentPreview,
  type DocumentPreviewPayload,
} from '@/shared/http/open-official-pdf';

export function DocumentPreviewModal() {
  const [doc, setDoc] = useState<DocumentPreviewPayload | null>(null);

  useEffect(() => {
    return subscribeDocumentPreview((next) => {
      setDoc((prev) => {
        if (prev?.status === 'ready') {
          URL.revokeObjectURL(prev.objectUrl);
        }
        return next;
      });
    });
  }, []);

  useEffect(() => {
    if (!doc) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (doc.status === 'ready') {
          URL.revokeObjectURL(doc.objectUrl);
        }
        setDoc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [doc]);

  if (!doc) {
    return null;
  }

  const close = () => {
    if (doc.status === 'ready') {
      URL.revokeObjectURL(doc.objectUrl);
    }
    setDoc(null);
  };

  const isLoading = doc.status === 'loading';
  const isPdf = doc.status === 'ready' && doc.mimeType.includes('pdf');
  const isImage = doc.status === 'ready' && doc.mimeType.startsWith('image/');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa: ${doc.fileName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          close();
        }
      }}
    >
      <div
        className={`flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden border border-border-strong bg-card shadow-2xl ${
          isPdf ? 'rounded-t-card rounded-b-none' : 'rounded-card'
        }`}
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-muted" />
            <strong className="truncate text-xs font-semibold text-t1">{doc.fileName}</strong>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {doc.status === 'ready' && (
              <>
                <a
                  href={doc.objectUrl}
                  download={doc.fileName}
                  className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar</span>
                </a>

                <a
                  href={doc.objectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-ctrl border border-border-strong bg-card px-2.5 text-[0.6875rem] font-semibold text-t1 transition-colors hover:bg-sub"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Abrir aparte</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={close}
              aria-label="Cerrar vista previa"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-ctrl text-t2 transition-colors hover:bg-sub hover:text-t1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div
          className={`flex min-h-0 flex-1 items-center justify-center bg-stage ${
            isPdf ? 'overflow-hidden' : 'overflow-auto'
          }`}
        >
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-t2" />
              <p className="text-xs font-medium text-t2">Cargando documento...</p>
            </div>
          ) : isPdf ? (
            <iframe src={doc.objectUrl} title={doc.fileName} className="h-full w-full border-0" />
          ) : isImage ? (
            <img
              src={doc.objectUrl}
              alt={doc.fileName}
              className="max-h-full max-w-full object-contain p-4"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 p-6 text-center">
              <FileText className="h-10 w-10 text-muted" />
              <p className="text-xs text-t2">
                Este formato ({doc.mimeType}) no tiene vista previa directa en el navegador.
              </p>
              <a
                href={doc.objectUrl}
                download={doc.fileName}
                className="inline-flex h-9 items-center gap-1.5 rounded-ctrl bg-t1 px-4 text-xs font-semibold text-card hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar archivo</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
