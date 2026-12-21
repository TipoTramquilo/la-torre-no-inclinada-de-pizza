import { Body, Param, Query } from '@nestjs/common';
import type { ArgumentMetadata, PipeTransform } from '@nestjs/common';
import { z, type ZodType } from 'zod';
import type { IInvalidParam } from '../../errors/exceptions/http-problem.exception';
import { PROBLEM_TYPES } from '../../errors/problem-type';
import { HttpProblemException } from '../../errors/exceptions/http-problem.exception';

/** Problema 400/422 con los parametros invalidos (cuerpo o query/param) */
export function toValidationProblem(
  invalidParams: IInvalidParam[],
  isBody: boolean,
): HttpProblemException {
  return new HttpProblemException(
    isBody ? PROBLEM_TYPES.VALIDATION_ERROR : PROBLEM_TYPES.INVALID_QUERY_PARAMS,
    isBody
      ? 'La solicitud contiene errores de validación en los campos proporcionados'
      : 'Uno o más parámetros de consulta son inválidos o faltantes',
    invalidParams,
  );
}

/**
 * Valida query, param y body contra un schema de Zod. Responde `invalid-params` con `name`
 * (ruta del campo) y `reason` (mensaje de Zod)
 */
export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  public constructor(private readonly schema: T) {}

  public transform(value: unknown, metadata: ArgumentMetadata): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const invalidParams: IInvalidParam[] = result.error.issues.flatMap((issue) => {
      if (issue.code === 'unrecognized_keys') {
        return issue.keys.map((key) => ({ name: key, reason: issue.message }));
      }
      return [{ name: issue.path.map(String).join('.'), reason: issue.message }];
    });

    throw toValidationProblem(invalidParams, metadata.type === 'body');
  }
}

/** Igual que `@Body(new ZodValidationPipe(schema))` */
export const ZodBody = <T extends ZodType>(schema: T) => Body(new ZodValidationPipe(schema));

/** Igual que `@Query(new ZodValidationPipe(schema))` */
export const ZodQuery = <T extends ZodType>(schema: T) => Query(new ZodValidationPipe(schema));

/** Igual que `@Param(new ZodValidationPipe(schema))` */
export const ZodParam = <T extends ZodType>(schema: T) => Param(new ZodValidationPipe(schema));

/**
 * Conversion numerica: strings, numeros y booleanos
 * pasan por `Number`; `null`, `undefined` y arrays se dejan tal cual para que la validacion los rechace
 */
export const toNumber = (value: unknown): unknown =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? Number(value)
    : value;

/** Limita la cantidad de decimales de un numero */
export const decimalPlacesAtMost = (max: number) =>
  z.number().refine((value) => (String(value).split('.')[1] ?? '').length <= max);

/** Igual que `IsIn` sobre un array que no es tupla `as const` */
export const oneOfList = (values: readonly string[]) =>
  z.string().refine((value) => values.includes(value));
