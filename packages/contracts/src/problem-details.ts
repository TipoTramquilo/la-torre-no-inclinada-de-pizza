/**
 * Contrato RFC 9457 (Problem Details for HTTP APIs) compartido entre
 * `apps/api` y `apps/web`.
 */

export interface IInvalidParam {
  name: string;
  reason: string;
}

export interface IProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  'invalid-params'?: IInvalidParam[];
  [extension: string]: unknown;
}

export function isProblemDetails(value: unknown): value is IProblemDetails {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.type === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.status === 'number' &&
    typeof candidate.detail === 'string' &&
    typeof candidate.instance === 'string'
  );
}
