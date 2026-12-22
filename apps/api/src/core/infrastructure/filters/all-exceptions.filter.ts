import type { ExceptionFilter, ArgumentsHost } from '@nestjs/common';
import { Catch, HttpException, Inject } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { IProblemDetails } from '../../errors/interface/i-problem-details.interface';
import { isErrorData } from '../../errors/error-data';
import { ErrorLayer } from '../../errors/error-layer.enum';
import { ProblemDetailsMapper } from '../../errors/mappers/rfc-9457-problem-details.mapper';
import { readRetryAfterSeconds } from '../../errors/retry-after';
import type { ILogger } from '../../application/aspects/log/logger.interface';
import { APPLICATION_CORE_TOKENS } from '../../application/dependency-tokens/core.tokens';

interface IRawBodyParserError {
  status?: number;
  type?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger: ILogger;

  public constructor(
    private readonly problemDetails: ProblemDetailsMapper,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.LOGGER)
    logger: ILogger,
  ) {
    this.logger = logger.child('HttpFilter');
  }

  public catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const instance = req.url;

    const errorId = randomUUID();
    const problem = this.resolve(exception, instance, errorId);
    // El id de correlación es solo interno: va al log, nunca al body de la respuesta
    const traceId = problem.status >= 500 ? randomUUID() : undefined;

    this.logError(exception, problem, req, errorId, traceId);

    if (!res.headersSent) {
      this.applyProtocolHeaders(res, problem.status, exception);
      res.status(problem.status).type('application/problem+json').json(problem);
    }
  }

  /**
   * RFC 9110 requires `WWW-Authenticate` on 401 and allows `Retry-After` on
   * 429/503; only headers the code can honestly produce are sent
   */
  private applyProtocolHeaders(res: Response, status: number, exception: unknown): void {
    if (status === 401) {
      res.setHeader('WWW-Authenticate', 'Bearer');
    }

    if (status === 429) {
      const retryAfterSeconds = readRetryAfterSeconds(exception);
      if (retryAfterSeconds !== undefined) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }
    }
  }

  private resolve(exception: unknown, instance: string, errorId: string): IProblemDetails {
    if (isErrorData(exception)) {
      return this.problemDetails.toResponse(exception, instance);
    }

    if (AllExceptionsFilter.isMalformedJson(exception)) {
      return this.problemDetails.toMalformedJson(instance);
    }

    if (exception instanceof HttpException) {
      const problem = this.problemDetails.fromHttpException(exception, instance);
      problem.errorId = errorId;
      return problem;
    }

    const problem = this.problemDetails.toInternalServerError(instance);
    problem.errorId = errorId;
    return problem;
  }

  private logError(
    exception: unknown,
    problem: IProblemDetails,
    req: Request,
    errorId: string,
    traceId?: string,
  ): void {
    const tag = traceId ? `traceId=${traceId} ` : '';
    const isServerError = problem.status >= 500;
    const isPlainText = process.env.NODE_ENV !== 'production';
    const metadata = {
      method: req.method,
      path: req.url,
      statusCode: problem.status,
    };

    if (isErrorData(exception)) {
      // Fuera del cloud (local) el filtro imprime el bloque legible (stack,
      // detalles y capa) para debug. En cloud el CD fuerza NODE_ENV=staging en
      // los entornos staging y development (aunque el contenedor se llame
      // development) y NODE_ENV=production en production. Por eso el bloque
      // también se imprime en staging. En production NO se loguea acá a
      // propósito: el wrapper de CQRS (@Log) es el dueño del log estructurado
      // del error y duplicarlo en el filtro solo agrega ruido. Los handlers sin
      // @Log quedan deliberadamente sin log de error en production; los
      // HttpException siguen logueándose abajo.
      if (isPlainText) {
        const message = `${tag}${exception.toLogString()}`;

        if (isServerError) {
          this.logger.error(message);
        } else {
          this.logger.warn(message);
        }
      }
      return;
    }

    if (exception instanceof Error && !(exception instanceof HttpException)) {
      const message = `${tag}${exception.message}`;

      if (isServerError) {
        this.logger.error(message, exception, { metadata, errorId });
      } else {
        this.logger.warn(message, {
          metadata,
          errorId,
          error: { name: exception.name, message: exception.message },
        });
      }
      return;
    }

    let message = problem.detail;
    const invalidParams = (problem as Record<string, unknown>)['invalid-params'] as
      | Array<{
          name: string;
          reason: string;
        }>
      | undefined;
    if (invalidParams?.length) {
      const fields = invalidParams.map((p) => `${p.name} (${p.reason})`).join(', ');
      message += ` | Invalid: ${fields}`;
    }

    const meta = {
      error: {
        code: problem.title.toUpperCase().replaceAll(/\s+/g, '_'),
        errorId,
        layer: ErrorLayer.INTERFACE,
      },
      metadata,
    };

    if (isServerError) {
      this.logger.error(message, undefined, meta);
    } else {
      this.logger.warn(message, meta);
    }
  }

  private static isMalformedJson(exception: unknown): boolean {
    if (typeof exception === 'object' && exception !== null) {
      const candidate = exception as IRawBodyParserError;
      if (candidate.status === 400 && candidate.type === 'entity.parse.failed') {
        return true;
      }
    }

    if (!(exception instanceof HttpException) || exception.getStatus() !== 400) {
      return false;
    }

    const response = exception.getResponse();
    const rawMessage =
      typeof response === 'string' ? response : (response as { message?: unknown }).message;
    const text = Array.isArray(rawMessage)
      ? rawMessage.map(String).join(' ')
      : String(rawMessage ?? '');

    return text.includes('JSON');
  }
}
