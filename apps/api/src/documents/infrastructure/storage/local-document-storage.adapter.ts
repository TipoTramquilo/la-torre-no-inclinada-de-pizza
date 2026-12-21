import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import type { IDocumentStorage } from '../../application/ports/i-document-storage.interface';

@Injectable()
export class LocalDocumentStorageAdapter implements IDocumentStorage {
  private readonly baseDir: string;

  public constructor(private readonly config: ConfigService) {
    this.baseDir = path.resolve(this.config.get<string>('DOCUMENTS_STORAGE_PATH') ?? './storage');
  }

  public write(storageKey: string, content: Buffer): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        const target = this.safePath(storageKey);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, content);
      },
      (error) => this.toError('STORAGE_WRITE_FAILED', 'write', error),
    );
  }

  public read(storageKey: string): Promise<Either<ErrorData, Buffer>> {
    return Either.tryCatchAsync(
      () => fs.readFile(this.safePath(storageKey)),
      (error) => this.toError('STORAGE_READ_FAILED', 'read', error),
    );
  }

  public remove(storageKey: string): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        await fs.rm(this.safePath(storageKey), { force: true });
      },
      (error) => this.toError('STORAGE_WRITE_FAILED', 'remove', error),
    );
  }

  private safePath(storageKey: string): string {
    const resolved = path.resolve(this.baseDir, storageKey);
    if (!resolved.startsWith(`${this.baseDir}${path.sep}`)) {
      throw new Error('Invalid storage path traversal');
    }
    return resolved;
  }

  private toError(
    code: 'STORAGE_READ_FAILED' | 'STORAGE_WRITE_FAILED',
    operation: string,
    error: unknown,
  ): ErrorData {
    return new ErrorData(
      code,
      code === 'STORAGE_READ_FAILED'
        ? INFRASTRUCTURE_ERROR_MESSAGES.STORAGE_READ_FAILED
        : INFRASTRUCTURE_ERROR_MESSAGES.STORAGE_WRITE_FAILED,
      ErrorLayer.INFRASTRUCTURE,
      {
        adapterName: LocalDocumentStorageAdapter.name,
        portName: 'IDocumentStorage',
        operation,
        module: 'documents',
      },
      error instanceof Error ? error : undefined,
    );
  }
}
