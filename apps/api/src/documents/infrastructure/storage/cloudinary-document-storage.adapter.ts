import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import type { IDocumentStorage } from '../../application/ports/i-document-storage.interface';

const CLOUDINARY_FOLDER_PREFIX = 'almacen';

@Injectable()
export class CloudinaryDocumentStorageAdapter implements IDocumentStorage {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  public constructor(private readonly config: ConfigService) {
    this.cloudName = (this.config.get<string>('CLOUDINARY_CLOUD_NAME') ?? '').trim();
    this.apiKey = (this.config.get<string>('CLOUDINARY_API_KEY') ?? '').trim();
    this.apiSecret = (this.config.get<string>('CLOUDINARY_API_SECRET') ?? '').trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.cloudName && this.apiKey && this.apiSecret);
  }

  public write(storageKey: string, content: Buffer): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        const publicId = this.toPublicId(storageKey);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = this.signParams({
          overwrite: 'true',
          public_id: publicId,
          timestamp,
        });

        const form = new FormData();
        form.append(
          'file',
          new Blob([new Uint8Array(content)]),
          publicId.split('/').pop() ?? 'file',
        );
        form.append('api_key', this.apiKey);
        form.append('timestamp', timestamp);
        form.append('public_id', publicId);
        form.append('overwrite', 'true');
        form.append('signature', signature);

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/raw/upload`,
          { method: 'POST', body: form },
        );

        if (!response.ok) {
          throw new Error(`Cloudinary upload failed with HTTP ${response.status}`);
        }
      },
      (error) => this.toError('STORAGE_WRITE_FAILED', 'write', error),
    );
  }

  public read(storageKey: string): Promise<Either<ErrorData, Buffer>> {
    return Either.tryCatchAsync(
      async () => {
        const publicId = this.toPublicId(storageKey);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = this.signParams({
          public_id: publicId,
          timestamp,
          type: 'upload',
        });

        const params = new URLSearchParams({
          api_key: this.apiKey,
          public_id: publicId,
          timestamp,
          type: 'upload',
          signature,
        });

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/raw/download?${params.toString()}`,
        );

        if (!response.ok) {
          throw new Error(`Cloudinary download failed with HTTP ${response.status}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        return Buffer.from(arrayBuffer);
      },
      (error) => this.toError('STORAGE_READ_FAILED', 'read', error),
    );
  }

  public remove(storageKey: string): Promise<Either<ErrorData, void>> {
    return Either.tryCatchAsync(
      async () => {
        const publicId = this.toPublicId(storageKey);
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = this.signParams({
          public_id: publicId,
          timestamp,
        });

        const body = new URLSearchParams({
          api_key: this.apiKey,
          public_id: publicId,
          timestamp,
          signature,
        });

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/raw/destroy`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          },
        );

        if (!response.ok) {
          throw new Error(`Cloudinary destroy failed with HTTP ${response.status}`);
        }
      },
      (error) => this.toError('STORAGE_WRITE_FAILED', 'remove', error),
    );
  }

  private toPublicId(storageKey: string): string {
    const normalized = storageKey.replaceAll('\\', '/').replace(/^\/+/, '');
    if (normalized.includes('..')) {
      throw new Error('Invalid storage path traversal');
    }
    return `${CLOUDINARY_FOLDER_PREFIX}/${normalized}`;
  }

  private signParams(params: Record<string, string>): string {
    const serialized = Object.keys(params)
      .toSorted()
      .map((key) => `${key}=${params[key]}`)
      .join('&');
    return crypto.createHash('sha1').update(`${serialized}${this.apiSecret}`).digest('hex');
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
        adapterName: CloudinaryDocumentStorageAdapter.name,
        portName: 'IDocumentStorage',
        operation,
        module: 'documents',
      },
      error instanceof Error ? error : undefined,
    );
  }
}
