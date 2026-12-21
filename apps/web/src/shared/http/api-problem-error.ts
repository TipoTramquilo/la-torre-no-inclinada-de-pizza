import type { IInvalidParam, IProblemDetails } from '@almacen/contracts';

const GENERIC_SERVER_ERROR_DETAIL =
  'Ocurrió un error inesperado al comunicarse con el servidor. Intenta nuevamente.';

/**
 * Error tipado del cliente HTTP que representa una respuesta RFC 9457
 * (`application/problem+json`) proveniente de `apps/api`.
 */
export class ApiProblemError extends Error {
  public readonly type: string;
  public readonly title: string;
  public readonly status: number;
  public readonly detail: string;
  public readonly instance: string;
  public readonly invalidParams: readonly IInvalidParam[];

  public constructor(problem: IProblemDetails) {
    const safeDetail = problem.status >= 500 ? GENERIC_SERVER_ERROR_DETAIL : problem.detail;
    super(safeDetail);
    this.name = 'ApiProblemError';
    this.type = problem.type;
    this.title = problem.title;
    this.status = problem.status;
    this.detail = safeDetail;
    this.instance = problem.instance;
    this.invalidParams = problem['invalid-params'] ?? [];
  }
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiProblemError) {
    return error.detail;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
