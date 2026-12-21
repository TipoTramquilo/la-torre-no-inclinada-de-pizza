import { ErrorData, ErrorLayer } from '@core/errors';
import type { ErrorCode, IDatabaseErrorContext, IInfrastructureErrorMapper } from '@core/errors';

export interface DatabaseErrorDescriptor {
  code: ErrorCode;
  message: string;
  metadata: Record<string, unknown>;
}

/**
 * Template Method para mapear un error nativo de base de datos a `ErrorData`.
 * Siempre asigna `ErrorLayer.INFRASTRUCTURE` y nunca expone detalles técnicos al cliente.
 */
export abstract class DatabaseErrorMapper<TNative>
  implements IInfrastructureErrorMapper<unknown, IDatabaseErrorContext>
{
  public toErrorData(error: unknown, context: IDatabaseErrorContext): ErrorData {
    const safeError: Error | undefined = error instanceof Error ? error : undefined;
    const native = this.readNative(error);
    const descriptor = this.toDescriptor(native);

    if (descriptor) {
      return new ErrorData(
        descriptor.code,
        descriptor.message,
        ErrorLayer.INFRASTRUCTURE,
        this.buildDetails(context, descriptor.metadata),
        safeError,
      );
    }

    return new ErrorData(
      'INFRA_UNKNOWN_ERROR',
      safeError?.message ?? this.unknownMessage(native),
      ErrorLayer.INFRASTRUCTURE,
      this.buildDetails(context, this.unknownMetadata(native)),
      safeError,
    );
  }

  protected abstract readNative(error: unknown): TNative | undefined;
  protected abstract toDescriptor(native: TNative | undefined): DatabaseErrorDescriptor | undefined;
  protected abstract unknownMessage(native: TNative | undefined): string;
  protected abstract unknownMetadata(native: TNative | undefined): Record<string, unknown>;

  protected buildDetails(
    context: IDatabaseErrorContext,
    metadata: Record<string, unknown>,
  ): IDatabaseErrorContext {
    return {
      ...context,
      metadata: { ...context.metadata, ...metadata },
    };
  }
}
