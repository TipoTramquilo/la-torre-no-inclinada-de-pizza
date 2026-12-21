import { isProblemDetails } from '@almacen/contracts';
import { ApiProblemError } from './api-problem-error';
import { getApiBaseUrl, getStoredAccessToken } from './http-client';

export type OfficialPdfDocType =
  | 'RECEIPT_ACT'
  | 'SERVICE_SHEET'
  | 'SEALING_ACT'
  | 'EXIT_PASS'
  | 'PRELIQUIDATION';

async function openAuthenticatedBlob(path: string, fallbackDetail: string): Promise<void> {
  const baseUrl = getApiBaseUrl();
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, { headers, credentials: 'include' });

  if (!response.ok) {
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
  const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
  if (!opened) {
    URL.revokeObjectURL(objectUrl);
    throw new Error(
      'El navegador bloqueó la ventana emergente del documento. Permite ventanas emergentes e intenta nuevamente.',
    );
  }
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 60_000);
}

/**
 * Descarga un PDF oficial autenticado desde `apps/api` y lo abre en una nueva pestaña
 * para impresión directa (RNF-04). Lanza un error tipado si la descarga falla.
 */
export async function openOfficialPdf(
  docType: OfficialPdfDocType,
  referenceId: string,
): Promise<void> {
  const path = `/documents/${encodeURIComponent(docType)}/${encodeURIComponent(referenceId)}/pdf`;
  return openAuthenticatedBlob(path, 'No fue posible descargar el documento PDF.');
}

/**
 * Abre un documento adjunto de expediente en una nueva pestaña.
 */
export async function openAttachment(attachmentId: string): Promise<void> {
  const path = `/documents/attachments/${encodeURIComponent(attachmentId)}`;
  return openAuthenticatedBlob(path, 'No fue posible abrir el documento adjunto.');
}
