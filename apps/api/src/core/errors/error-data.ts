/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import { randomUUID } from 'node:crypto';
import { ErrorLayer } from './error-layer.enum';
import type { ErrorContext, IBaseErrorContext } from './error-contexts';
import type { ErrorCode } from './problem-type';

export class ErrorData extends Error {
  public readonly errorId: string;
  public readonly code: ErrorCode;
  public readonly layer: ErrorLayer;
  public readonly timestamp: Date;
  public readonly details?: ErrorContext;
  public readonly innerError?: Error;
  public readonly stackTrace?: string;

  private readonly PROTECTED_FIELDS: readonly string[] = [
    'domainObjectType',
    'domainObjectKind',
    'domainObjectId',
  ] as const;

  private readonly LAYER_PRIORITY: Record<ErrorLayer, number> = {
    [ErrorLayer.DOMAIN]: 1,
    [ErrorLayer.APPLICATION]: 2,
    [ErrorLayer.INTERFACE]: 2,
    [ErrorLayer.INFRASTRUCTURE]: 3,
  };

  constructor(
    code: ErrorCode,
    message: string,
    layer: ErrorLayer,
    details?: ErrorContext,
    innerError?: Error,
  ) {
    super(message);

    this.name = 'ErrorData';
    this.errorId = randomUUID();
    this.code = code;
    this.layer = layer;
    this.timestamp = new Date();
    this.details = details;
    this.innerError = innerError;

    // El stack se captura siempre (tambien en produccion) para que quede en los
    // logs. Nunca se expone al cliente: `IProblemDetails` no lo incluye
    this.stackTrace = innerError?.stack ?? this.stack;
  }

  public setContext(newDetails: Partial<ErrorContext>): this {
    const currentDetails = this.details as Record<string, unknown>;
    const mergedDetails: Record<string, unknown> = { ...currentDetails };

    for (const key in newDetails) {
      const newValue = newDetails[key as keyof typeof newDetails];
      if (newValue === undefined || newValue === null) continue;

      if (key === 'operation') {
        const currentLayerPrio = this.LAYER_PRIORITY[this.layer] || 0;
        const appLayerPrio = this.LAYER_PRIORITY[ErrorLayer.APPLICATION];
        const isAtApplicationOrHigher = currentLayerPrio >= appLayerPrio;
        const alreadyHasOperation = !!mergedDetails[key];

        if (isAtApplicationOrHigher && alreadyHasOperation) continue;
      }

      if (this.PROTECTED_FIELDS.includes(key) && mergedDetails[key]) continue;

      mergedDetails[key] = newValue;
    }

    const rootName = (newDetails as IBaseErrorContext & { rootAggregateName?: string })
      .rootAggregateName;
    if (typeof rootName === 'string' && !this.message.startsWith(rootName)) {
      this.message = `${rootName} -> ${this.message}`;
    }

    (this as { details?: ErrorContext }).details = mergedDetails as ErrorContext;
    return this;
  }

  public toLogString(): string {
    const SEPARATOR =
      '\x1b[31m======================================================================\x1b[0m';
    const CYAN = '\x1b[36m';
    const RED = '\x1b[91m';
    const BOLD = '\x1b[1m';
    const YELLOW = '\x1b[33m';
    const MAGENTA = '\x1b[35m';
    const BLUE = '\x1b[34m';
    const GREEN = '\x1b[92m';
    const RESET = '\x1b[0m';

    const lines: string[] = [];
    let headerColor = BLUE;
    let headerLabel = 'SYSTEM ERROR';

    switch (this.layer) {
      case ErrorLayer.DOMAIN:
        headerColor = YELLOW;
        headerLabel = 'DOMAIN ERROR';
        break;
      case ErrorLayer.APPLICATION:
        headerColor = MAGENTA;
        headerLabel = 'APPLICATION ERROR';
        break;
      case ErrorLayer.INTERFACE:
        headerColor = CYAN;
        headerLabel = 'INTERFACE ERROR';
        break;
      case ErrorLayer.INFRASTRUCTURE:
        headerLabel = 'INFRASTRUCTURE ERROR';
        break;
    }

    const headerLine =
      `${headerColor}${BOLD}[${headerLabel}]` +
      ` - Error ID: ` +
      `${GREEN}${BOLD}${this.errorId}${RESET}`;

    lines.push(`\n${SEPARATOR}`);
    lines.push(headerLine);
    lines.push(SEPARATOR);

    lines.push(`${CYAN}Layer:        ${headerColor}${this.layer}${RESET}`);
    lines.push(`${CYAN}Code:         ${RED}${this.code}${RESET}`);
    lines.push(`${CYAN}Timestamp:    ${this.timestamp.toISOString()}${RESET}`);
    lines.push(`${CYAN}Message:      ${this.message}${RESET}`);

    if (this.details && Object.keys(this.details).length > 0) {
      lines.push(`\n${SEPARATOR}`);
      lines.push(`${CYAN}${BOLD}--- CONTEXT DETAILS ---${RESET}`);
      lines.push(SEPARATOR);
      lines.push(`${CYAN}${JSON.stringify(this.details, null, 2)}${RESET}`);
    }

    if (this.innerError) {
      lines.push(`\n${SEPARATOR}`);
      lines.push(`${CYAN}${BOLD}--- INNER ERROR ---${RESET}`);
      lines.push(SEPARATOR);
      lines.push(`${CYAN}Name:         ${this.innerError.name}`);
      lines.push(`${CYAN}Message:      ${this.innerError.message}${RESET}`);
    }

    if (this.stackTrace) {
      lines.push(`\n${SEPARATOR}`);
      lines.push(`${CYAN}${BOLD}--- STACK TRACE ---${RESET}`);
      lines.push(SEPARATOR);
      lines.push(this.stackTrace.trim());
    }

    lines.push(`\n${SEPARATOR}\n`);
    return lines.join('\n');
  }
}

export function isErrorData(value: unknown): value is ErrorData {
  return value instanceof ErrorData;
}
