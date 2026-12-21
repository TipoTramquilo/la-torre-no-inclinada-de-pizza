import { getStoredAccessToken } from './http-client';

export type OfficialPdfDocType =
  | 'RECEIPT_ACT'
  | 'SERVICE_SHEET'
  | 'SEALING_ACT'
  | 'EXIT_PASS'
  | 'PRELIQUIDATION';

/**
 * Descarga un PDF oficial autenticado desde `apps/api` y lo abre en una nueva pestaña
 * para impresión directa (RNF-04).
 */
export async function openOfficialPdf(
  docType: OfficialPdfDocType,
  referenceId: string,
): Promise<void> {
  const rawBase: string = import.meta.env.VITE_API_BASE_URL ?? '/api';
  const baseUrl = rawBase.replace(/\/+$/, '');
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${baseUrl}/documents/${encodeURIComponent(docType)}/${encodeURIComponent(referenceId)}/pdf`,
    { headers, credentials: 'include' },
  );

  if (!response.ok) return;

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  window.open(objectUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 60_000);
}
