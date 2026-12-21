import { Injectable } from '@nestjs/common';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import { isRecord, readString } from '../../helpers/native-error.guards';
import { DatabaseErrorMapper } from '../../errors/database-error.mapper';
import type { DatabaseErrorDescriptor } from '../../errors/database-error.mapper';

interface PostgresNativeError {
  code?: string;
  detail?: string;
  table?: string;
  constraint?: string;
  column?: string;
  dataType?: string;
  message?: string;
}

@Injectable()
export class PostgresErrorMapper extends DatabaseErrorMapper<PostgresNativeError> {
  private static readonly PG_SQLSTATE = {
    UNIQUE_VIOLATION: '23505',
    FOREIGN_KEY_VIOLATION: '23503',
    NOT_NULL_VIOLATION: '23502',
    CHECK_VIOLATION: '23514',
    SERIALIZATION_FAILURE: '40001',
    CONNECTION_EXCEPTION: '08000',
    CONNECTION_DOES_NOT_EXIST: '08003',
    CONNECTION_FAILURE: '08006',
    ADMIN_SHUTDOWN: '57P01',
    QUERY_CANCELED: '57014',
  } as const;

  private static readonly TRANSPORT_CODES = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ENOTFOUND',
    'EHOSTUNREACH',
    'ETIMEDOUT',
    'ECONNABORTED',
    'EPIPE',
  ]);

  protected readNative(error: unknown): PostgresNativeError | undefined {
    if (!isRecord(error)) return undefined;

    const code = readString(error, 'code');
    const message = readString(error, 'message');

    if (code === undefined && message === undefined) return undefined;

    return {
      code,
      message,
      detail: readString(error, 'detail'),
      table: readString(error, 'table'),
      constraint: readString(error, 'constraint'),
      column: readString(error, 'column'),
      dataType: readString(error, 'dataType'),
    };
  }

  protected toDescriptor(
    native: PostgresNativeError | undefined,
  ): DatabaseErrorDescriptor | undefined {
    const sqlState = PostgresErrorMapper.PG_SQLSTATE;

    if (native?.code === sqlState.UNIQUE_VIOLATION) {
      return {
        code: 'DUPLICATE_RESOURCE_CONSTRAINT',
        message: INFRASTRUCTURE_ERROR_MESSAGES.RESOURCE_EXISTS,
        metadata: {
          postgresCode: native.code,
          constraint: native.constraint,
          detail: native.detail,
        },
      };
    }

    if (native?.code === sqlState.FOREIGN_KEY_VIOLATION) {
      return {
        code: 'FOREIGN_KEY_CONSTRAINT',
        message: INFRASTRUCTURE_ERROR_MESSAGES.RESOURCE_NOT_FOUND_REF,
        metadata: {
          postgresCode: native.code,
          constraint: native.constraint,
          detail: native.detail,
        },
      };
    }

    if (native?.code === sqlState.NOT_NULL_VIOLATION) {
      return {
        code: 'DB_SCHEMA_VALIDATION',
        message: INFRASTRUCTURE_ERROR_MESSAGES.MISSING_REQUIRED_FIELD,
        metadata: {
          postgresCode: native.code,
          column: native.column,
        },
      };
    }

    if (native?.code === sqlState.CHECK_VIOLATION) {
      return {
        code: 'DB_SCHEMA_VALIDATION',
        message: INFRASTRUCTURE_ERROR_MESSAGES.INVALID_VALUES,
        metadata: {
          postgresCode: native.code,
          constraint: native.constraint,
          detail: native.detail,
        },
      };
    }

    if (native?.code === sqlState.SERIALIZATION_FAILURE) {
      return {
        code: 'DB_CONCURRENCY_CONFLICT',
        message: INFRASTRUCTURE_ERROR_MESSAGES.DB_CONCURRENCY_CONFLICT,
        metadata: { postgresCode: native.code, detail: native.detail },
      };
    }

    if (native?.code === sqlState.ADMIN_SHUTDOWN) {
      return {
        code: 'DB_CONNECTION_ERROR',
        message: INFRASTRUCTURE_ERROR_MESSAGES.DB_SHUTTING_DOWN,
        metadata: { postgresCode: native.code, detail: native.detail },
      };
    }

    if (native?.code === sqlState.QUERY_CANCELED) {
      return {
        code: 'DB_CONNECTION_ERROR',
        message: INFRASTRUCTURE_ERROR_MESSAGES.DB_TIMEOUT,
        metadata: { postgresCode: native.code, detail: native.detail },
      };
    }

    if (PostgresErrorMapper.isConnectionFailure(native?.code)) {
      return {
        code: 'DB_CONNECTION_ERROR',
        message: INFRASTRUCTURE_ERROR_MESSAGES.DB_CONNECTION_ERROR,
        metadata: { postgresCode: native?.code, detail: native?.detail },
      };
    }

    return undefined;
  }

  private static isConnectionFailure(code: string | undefined): boolean {
    if (!code) return false;
    if (PostgresErrorMapper.TRANSPORT_CODES.has(code)) return true;
    const failed = PostgresErrorMapper.PG_SQLSTATE;
    return (
      code === failed.CONNECTION_EXCEPTION ||
      code === failed.CONNECTION_DOES_NOT_EXIST ||
      code === failed.CONNECTION_FAILURE ||
      code.startsWith('08')
    );
  }

  protected unknownMessage(native: PostgresNativeError | undefined): string {
    return native?.message ?? INFRASTRUCTURE_ERROR_MESSAGES.UNKNOWN_DATABASE_ERROR;
  }

  protected unknownMetadata(native: PostgresNativeError | undefined): Record<string, unknown> {
    return { postgresCode: native?.code };
  }
}
