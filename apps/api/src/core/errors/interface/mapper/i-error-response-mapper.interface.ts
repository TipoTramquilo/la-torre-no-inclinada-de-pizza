/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { ErrorData } from '../../error-data';

/**
 * Convierte un ErrorData canónico a una respuesta para el cliente
 * (presentación). Aplicando DIP: la capa HTTP depende de esta abstracción
 */
export interface IErrorResponseMapper<TResponse> {
  toResponse(errorData: ErrorData, instance: string): TResponse;
}
