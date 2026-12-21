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
  const opened = window.open('', '_blank');
  const baseUrl = getApiBaseUrl();
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { headers, credentials: 'include' });
  } catch (err) {
    opened?.close();
    throw err;
  }

  if (!response.ok) {
    opened?.close();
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
  if (opened) {
    opened.location.href = objectUrl;
  } else {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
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
