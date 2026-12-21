/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { Injectable } from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import type { ErrorData } from '../error-data';
import type { IErrorResponseMapper } from '../interface/mapper/i-error-response-mapper.interface';
import type { IProblemDetails } from '../interface/i-problem-details.interface';
import type { IInvalidParam } from '../exceptions/http-problem.exception';
import { isHttpProblemException } from '../exceptions/http-problem.exception';
import type { ProblemType } from '../problem-type';
import {
  CODE_TO_PROBLEM_TYPE,
  PROBLEM_CATALOG,
  PROBLEM_TYPES,
  STATUS_TO_PROBLEM_TYPE,
  buildProblemTypeUri,
} from '../problem-type';

@Injectable()
export class ProblemDetailsMapper implements IErrorResponseMapper<IProblemDetails> {
  private static readonly GENERIC_INTERNAL_DETAIL =
    'Ocurrió un error inesperado al procesar la solicitud';

  /** Mensaje por categoría 5xx: nunca nombra dependencias, hosts ni errores internos */
  private static readonly SERVER_ERROR_DETAILS: Partial<Record<ProblemType, string>> = {
    [PROBLEM_TYPES.BAD_GATEWAY]: 'Un servicio externo no respondió, intenta de nuevo',
    [PROBLEM_TYPES.SERVICE_UNAVAILABLE]: 'Servicio temporalmente no disponible, intenta más tarde',
  };

  private static readonly MALFORMED_JSON_DETAIL =
    'El cuerpo de la solicitud contiene un JSON inválido o no parseable';

  private static readonly RESERVED_MEMBERS: ReadonlySet<string> = new Set([
    'type',
    'title',
    'status',
    'detail',
    'instance',
    'invalid-params',
  ]);

  public toResponse(errorData: ErrorData, instance: string): IProblemDetails {
    const problemType = this.resolveProblemType(errorData);

    return this.build(
      problemType,
      this.resolveDetail(errorData, problemType),
      instance,
      this.resolveInvalidParams(errorData),
    );
  }

  public fromHttpException(exception: HttpException, instance: string): IProblemDetails {
    if (isHttpProblemException(exception)) {
      const spec = PROBLEM_CATALOG[exception.problemType];
      const body = exception.getResponse() as { detail?: unknown };
      const detail = typeof body.detail === 'string' ? body.detail : spec.title;

      return this.build(
        exception.problemType,
        detail,
        instance,
        [...exception.invalidParams],
        exception.extensions,
      );
    }

    const status = exception.getStatus();
    const problemType = STATUS_TO_PROBLEM_TYPE[status] ?? PROBLEM_TYPES.INTERNAL_SERVER_ERROR;
    const { detail, invalidParams } = this.readHttpExceptionBody(exception);

    if (PROBLEM_CATALOG[problemType].status >= 500) {
      return this.build(problemType, this.serverErrorDetail(problemType), instance, invalidParams);
    }

    return this.build(problemType, detail, instance, invalidParams);
  }

  public toInternalServerError(instance: string): IProblemDetails {
    return this.build(
      PROBLEM_TYPES.INTERNAL_SERVER_ERROR,
      ProblemDetailsMapper.GENERIC_INTERNAL_DETAIL,
      instance,
      [],
    );
  }

  public toMalformedJson(instance: string): IProblemDetails {
    return this.build(
      PROBLEM_TYPES.MALFORMED_JSON,
      ProblemDetailsMapper.MALFORMED_JSON_DETAIL,
      instance,
      [],
    );
  }

  public toNotFound(instance: string): IProblemDetails {
    return this.build(
      PROBLEM_TYPES.RESOURCE_NOT_FOUND,
      'El recurso solicitado no existe',
      instance,
      [],
    );
  }

  public toMethodNotAllowed(instance: string): IProblemDetails {
    return this.build(
      PROBLEM_TYPES.METHOD_NOT_ALLOWED,
      'El método HTTP no está permitido para este recurso',
      instance,
      [],
    );
  }

  private resolveProblemType(errorData: ErrorData): ProblemType {
    return CODE_TO_PROBLEM_TYPE[errorData.code] ?? PROBLEM_TYPES.INTERNAL_SERVER_ERROR;
  }

  /**
   * `detail` de la respuesta: TODOS los 5xx van genericos.
   *
   * El mensaje de un error de infraestructura (nombres de dependencias, paths
   * internos, host:puerto) queda solo en los logs, nunca en el body
   */
  private serverErrorDetail(problemType: ProblemType): string {
    return (
      ProblemDetailsMapper.SERVER_ERROR_DETAILS[problemType] ??
      ProblemDetailsMapper.GENERIC_INTERNAL_DETAIL
    );
  }

  private resolveDetail(errorData: ErrorData, problemType: ProblemType): string {
    if (PROBLEM_CATALOG[problemType].status >= 500) {
      return this.serverErrorDetail(problemType);
    }

    return errorData.message;
  }

  private resolveInvalidParams(errorData: ErrorData): IInvalidParam[] {
    const metadata = errorData.details?.metadata;
    if (!metadata || typeof metadata !== 'object') return [];

    const validationDetails = (metadata as Record<string, unknown>).validationDetails;
    if (!validationDetails || typeof validationDetails !== 'object') return [];

    const params: IInvalidParam[] = [];
    for (const [field, value] of Object.entries(validationDetails as Record<string, unknown>)) {
      if (Array.isArray(value)) {
        for (const message of value) {
          params.push({ name: field, reason: String(message) });
        }
      } else {
        params.push({ name: field, reason: String(value) });
      }
    }

    return params;
  }

  private readHttpExceptionBody(exception: HttpException): {
    detail: string;
    invalidParams: IInvalidParam[];
  } {
    const response = exception.getResponse();

    if (typeof response === 'string') {
      return { detail: response, invalidParams: [] };
    }

    const body = response as Record<string, unknown>;
    const rawMessage = body.message;

    let detail: string;
    if (Array.isArray(rawMessage)) {
      detail = rawMessage.map(String).join('; ');
    } else if (typeof rawMessage === 'string') {
      detail = rawMessage;
    } else {
      detail = exception.message;
    }

    return { detail, invalidParams: this.extractInvalidParams(body) };
  }

  private extractInvalidParams(body: Record<string, unknown>): IInvalidParam[] {
    const params: IInvalidParam[] = [];

    if (body.errors && typeof body.errors === 'object') {
      for (const [field, value] of Object.entries(body.errors as Record<string, unknown>)) {
        if (Array.isArray(value)) {
          for (const message of value) {
            params.push({ name: field, reason: String(message) });
          }
        } else {
          params.push({ name: field, reason: String(value) });
        }
      }
      return params;
    }

    if (Array.isArray(body.message)) {
      for (const message of body.message) {
        const match = String(message).match(/^(\w+)\s/);
        params.push({ name: match ? match[1] : 'unknown', reason: String(message) });
      }
    }

    return params;
  }

  private build(
    problemType: ProblemType,
    detail: string,
    instance: string,
    invalidParams: IInvalidParam[],
    extensions?: Record<string, unknown>,
  ): IProblemDetails {
    const spec = PROBLEM_CATALOG[problemType];

    const response: IProblemDetails = {
      type: buildProblemTypeUri(problemType),
      title: spec.title,
      status: spec.status,
      detail,
      instance,
    };

    if (invalidParams.length > 0) {
      response['invalid-params'] = invalidParams;
    }

    if (extensions) {
      this.applyExtensions(response, extensions);
    }

    return response;
  }

  private applyExtensions(target: IProblemDetails, extensions: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(extensions)) {
      if (ProblemDetailsMapper.RESERVED_MEMBERS.has(key)) continue;
      target[key] = value;
    }
  }
}
