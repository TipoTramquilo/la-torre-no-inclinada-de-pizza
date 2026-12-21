import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import type { ScryptOptions } from 'node:crypto';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { INFRASTRUCTURE_ERROR_MESSAGES } from '@core/errors/contracts/infrastructure/infrastructure-error-messages';
import type {
  IOpaqueTokenGenerator,
  IPasswordHasher,
} from '../../application/ports/i-auth-security.interface';

const scryptAsync = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const PARAMS = `N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}`;

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

function securityError(operation: string, error: unknown): ErrorData {
  return new ErrorData(
    'SECURITY_ADAPTER_ERROR',
    INFRASTRUCTURE_ERROR_MESSAGES.SECURITY_ADAPTER_ERROR,
    ErrorLayer.INFRASTRUCTURE,
    {
      adapterName: 'AuthSecurityAdapter',
      portName: 'IAuthSecurity',
      operation,
      module: 'auth',
    },
    error instanceof Error ? error : undefined,
  );
}

function derive(
  password: string,
  salt: Buffer,
  keyLength: number,
  params: ScryptParams,
): Promise<Buffer> {
  const maxmem = 128 * params.N * params.r * 2;
  return scryptAsync(password, salt, keyLength, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem,
  });
}

function parseHash(value: string): (ScryptParams & { salt: Buffer; hash: Buffer }) | null {
  const parts = value.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') return null;

  const pairs = new Map(parts[1].split(',').map((pair) => pair.split('=') as [string, string]));
  const N = Number(pairs.get('N'));
  const r = Number(pairs.get('r'));
  const p = Number(pairs.get('p'));
  if (!Number.isSafeInteger(N) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p)) return null;
  if (N < 2 || r < 1 || p < 1) return null;

  const salt = Buffer.from(parts[2], 'base64');
  const hash = Buffer.from(parts[3], 'base64');
  if (salt.length === 0 || hash.length === 0) return null;

  return { N, r, p, salt, hash };
}

@Injectable()
export class ScryptPasswordHasher implements IPasswordHasher {
  public hash(password: string): Promise<Either<ErrorData, string>> {
    return Either.tryCatchAsync(
      async () => {
        const salt = randomBytes(SALT_LENGTH);
        const key = await derive(password, salt, KEY_LENGTH, {
          N: SCRYPT_N,
          r: SCRYPT_R,
          p: SCRYPT_P,
        });
        return `scrypt$${PARAMS}$${salt.toString('base64')}$${key.toString('base64')}`;
      },
      (error) => securityError('hash', error),
    );
  }

  public verify(password: string, hash: string): Promise<Either<ErrorData, boolean>> {
    const parsed = parseHash(hash);
    if (!parsed) return Promise.resolve(Either.right(false));

    return Either.tryCatchAsync(
      async () => {
        const key = await derive(password, parsed.salt, parsed.hash.length, parsed);
        return timingSafeEqual(key, parsed.hash);
      },
      (error) => securityError('verify', error),
    );
  }
}

@Injectable()
export class CryptoOpaqueTokenGenerator implements IOpaqueTokenGenerator {
  public generate(): Either<ErrorData, string> {
    return Either.tryCatch(
      () => randomBytes(32).toString('base64url'),
      (error) => securityError('generate', error),
    );
  }

  public digest(token: string): Either<ErrorData, string> {
    return Either.tryCatch(
      () => createHash('sha256').update(token).digest('hex'),
      (error) => securityError('digest', error),
    );
  }
}
