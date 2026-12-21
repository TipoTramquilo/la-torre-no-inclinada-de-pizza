/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

export { ErrorLayer } from './error-layer.enum';
export { DatabaseType } from './database-type.enum';
export { ERROR_TOKENS } from './error-tokens';
export type {
  IBaseErrorContext,
  IDomainErrorContext,
  IApplicationErrorContext,
  IInfrastructureErrorContext,
  IDatabaseErrorContext,
  ErrorContext,
} from './error-contexts';
export { ErrorData, isErrorData } from './error-data';
export { DomainErrorFactory } from './factories/domain-error.factory';
export { AppErrorFactory } from './factories/app-error.factory';
export { ProblemDetailsMapper } from './mappers/rfc-9457-problem-details.mapper';
export { PROBLEM_TYPES, PROBLEM_CATALOG, CODE_TO_PROBLEM_TYPE } from './problem-type';
export type { ProblemType, IProblemSpec, ErrorCode } from './problem-type';
export { HttpProblemException, isHttpProblemException } from './exceptions/http-problem.exception';
export type { IInvalidParam } from './exceptions/http-problem.exception';
export type { IProblemDetails } from './interface/i-problem-details.interface';
export type { IErrorResponseMapper } from './interface/mapper/i-error-response-mapper.interface';
export type { IInfrastructureErrorMapper } from './interface/mapper/i-infrastructure-error-mapper.interface';
export { createDomainContext } from './helpers/create-domain-context';
export { createApplicationContext } from './helpers/create-application-context';
export {
  RETRY_AFTER_METADATA_KEY,
  normalizeRetryAfterSeconds,
  readRetryAfterSeconds,
} from './retry-after';
