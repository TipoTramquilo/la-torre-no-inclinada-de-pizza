/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { ErrorData } from '../../error-data';

/**
 * Convierte un error nativo de infraestructura (Oracle, Postgres, Redis,
 * Cloudinary, etc.) a ErrorData canónico
 *
 * A diferencia de IErrorResponseMapper (ErrorData -> respuesta), esta interfaz
 * opera en la dirección inversa (error nativo -> ErrorData) y se usa dentro de
 * los adaptadores de infraestructura en el catch
 */
export interface IInfrastructureErrorMapper<TError, TContext> {
  toErrorData(error: TError, context: TContext): ErrorData;
}
