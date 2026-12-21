import type { ErrorData } from '../../errors';

export interface SanitizedErrorForLogging {
  errorId: string;
  code: string;
  layer: string;
  message: string;
  timestamp: string;
  /** Status HTTP del upstream cuando el error viene de una integracion externa */
  upstreamStatus?: number | string;
}

export class ErrorLogSanitizer {
  static sanitize(error: ErrorData): SanitizedErrorForLogging {
    const sanitized: SanitizedErrorForLogging = {
      errorId: error.errorId,
      code: error.code,
      layer: error.layer,
      message: error.message,
      timestamp: error.timestamp.toISOString(),
    };

    // Allowlist: solo este dato de `details` es apto para logs (no PII)
    const upstreamStatus = error.details?.metadata?.upstreamStatus;
    if (typeof upstreamStatus === 'number' || typeof upstreamStatus === 'string') {
      sanitized.upstreamStatus = upstreamStatus;
    }

    return sanitized;
  }
}
