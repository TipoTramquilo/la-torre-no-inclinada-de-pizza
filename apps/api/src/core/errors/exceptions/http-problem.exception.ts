import { HttpException } from '@nestjs/common';
import type { ProblemType } from '../problem-type';
import { PROBLEM_CATALOG, buildProblemTypeUri } from '../problem-type';

export interface IInvalidParam {
  name: string;
  reason: string;
}

export class HttpProblemException extends HttpException {
  public readonly problemType: ProblemType;
  public readonly invalidParams: readonly IInvalidParam[];
  public readonly extensions?: Record<string, unknown>;

  public constructor(
    problemType: ProblemType,
    detail: string,
    invalidParams: IInvalidParam[] = [],
    extensions?: Record<string, unknown>,
  ) {
    const spec = PROBLEM_CATALOG[problemType];
    super({ type: buildProblemTypeUri(problemType), detail, invalidParams }, spec.status);
    this.problemType = problemType;
    this.invalidParams = invalidParams;
    this.extensions = extensions;
  }
}

export function isHttpProblemException(value: unknown): value is HttpProblemException {
  return value instanceof HttpProblemException;
}
