/**
 * Retry hint shared by the error layer and the HTTP exception filter
 *
 * The hint lives in the error metadata under a single well-known key so any
 * producer can request a `Retry-After` response header without the filter
 * hardcoding per-problem values
 */

import { isErrorData } from './error-data';
import { isHttpProblemException } from './exceptions/http-problem.exception';

export const RETRY_AFTER_METADATA_KEY = 'retryAfterSeconds';

/**
 * Accepts only a non-negative whole number of seconds, which is the shape
 * RFC 9110 allows for `Retry-After`
 */
export function normalizeRetryAfterSeconds(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
}

/**
 * Reads the optional retry hint from any error the filter may receive
 */
export function readRetryAfterSeconds(exception: unknown): number | undefined {
  if (isErrorData(exception)) {
    return normalizeRetryAfterSeconds(exception.details?.metadata?.[RETRY_AFTER_METADATA_KEY]);
  }

  if (isHttpProblemException(exception)) {
    return normalizeRetryAfterSeconds(exception.extensions?.[RETRY_AFTER_METADATA_KEY]);
  }

  return undefined;
}
