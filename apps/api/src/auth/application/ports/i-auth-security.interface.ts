import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface IPasswordHasher {
  hash(password: string): Promise<Either<ErrorData, string>>;
  verify(password: string, hash: string): Promise<Either<ErrorData, boolean>>;
}

export interface IOpaqueTokenGenerator {
  generate(): Either<ErrorData, string>;
  digest(token: string): Either<ErrorData, string>;
}
