import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface IDocumentStorage {
  write(storageKey: string, content: Buffer): Promise<Either<ErrorData, void>>;
  read(storageKey: string): Promise<Either<ErrorData, Buffer>>;
  remove(storageKey: string): Promise<Either<ErrorData, void>>;
}
