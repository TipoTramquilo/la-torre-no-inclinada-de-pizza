import { isProblemDetails } from '@almacen/contracts';
import { ApiProblemError } from './api-problem-error';
import { getApiBaseUrl, getStoredAccessToken } from './http-client';

export type OfficialPdfDocType =
  | 'RECEIPT_ACT'
  | 'SERVICE_SHEET'
  | 'SEALING_ACT'
  | 'EXIT_PASS'
  | 'PRELIQUIDATION';

export type DocumentPreviewPayload =
  | {
      status: 'loading';
      fileName: string;
    }
  | {
      status: 'ready';
      objectUrl: string;
      mimeType: string;
      fileName: string;
    };

type PreviewListener = (payload: DocumentPreviewPayload | null) => void;
const previewListeners = new Set<PreviewListener>();

export function subscribeDocumentPreview(listener: PreviewListener): () => void {
  previewListeners.add(listener);
  return () => {
    previewListeners.delete(listener);
  };
}

function extractFileName(contentDisposition: string | null, fallback: string): string {
  if (!contentDisposition) return fallback;
  const match = /filename="?([^";\r\n]+)"?/i.exec(contentDisposition);
  const extracted = match?.[1]?.trim();
  return extracted && extracted.length > 0 ? extracted : fallback;
}

async function openAuthenticatedBlob(
  path: string,
  fallbackDetail: string,
  fallbackFileName: string,
): Promise<void> {
  const baseUrl = getApiBaseUrl();
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const hasModal = previewListeners.size > 0;
  if (hasModal) {
    for (const listener of previewListeners) {
      listener({ status: 'loading', fileName: fallbackFileName });
    }
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { headers, credentials: 'include' });
  } catch (err) {
    if (hasModal) {
      for (const listener of previewListeners) {
        listener(null);
      }
    }
    throw err;
  }

  if (!response.ok) {
    if (hasModal) {
      for (const listener of previewListeners) {
        listener(null);
      }
    }
    try {
      const raw: unknown = await response.json();
      if (isProblemDetails(raw)) {
        throw new ApiProblemError(raw);
      }
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
    }

    throw new ApiProblemError({
      type: 'about:blank',
      title: response.statusText || 'HTTP Error',
      status: response.status,
      detail: fallbackDetail,
      instance: path,
    });
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const fileName = extractFileName(response.headers.get('Content-Disposition'), fallbackFileName);
  const headerType = response.headers.get('Content-Type');
  const mimeType = blob.type.length > 0 ? blob.type : (headerType ?? 'application/octet-stream');

  if (previewListeners.size > 0) {
    for (const listener of previewListeners) {
      listener({ status: 'ready', objectUrl, mimeType, fileName });
    }
    return;
  }

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 60_000);
}

/**
 * Descarga un PDF oficial autenticado desde `apps/api` y lo abre en el visor modal in-app
 * para vista previa e impresión directa (RNF-04).
 */
const PDF_FILE_PREFIX: Record<OfficialPdfDocType, string> = {
  RECEIPT_ACT: 'Acta-de-Recepcion',
  SERVICE_SHEET: 'Hoja-de-Servicios',
  SEALING_ACT: 'Acta-de-Precintaje',
  EXIT_PASS: 'Pase-de-Salida',
  PRELIQUIDATION: 'Preliquidacion',
};

export async function openOfficialPdf(
  docType: OfficialPdfDocType,
  referenceId: string,
): Promise<void> {
  const path = `/documents/${encodeURIComponent(docType)}/${encodeURIComponent(referenceId)}/pdf`;
  return openAuthenticatedBlob(
    path,
    'No fue posible descargar el documento PDF.',
    `${PDF_FILE_PREFIX[docType]}-${referenceId}.pdf`,
  );
}

/**
 * Abre un documento adjunto de expediente en el visor modal in-app.
 */
export async function openAttachment(attachmentId: string): Promise<void> {
  const path = `/documents/attachments/${encodeURIComponent(attachmentId)}`;
  return openAuthenticatedBlob(
    path,
    'No fue posible abrir el documento adjunto.',
    `documento-${attachmentId}`,
  );
}
