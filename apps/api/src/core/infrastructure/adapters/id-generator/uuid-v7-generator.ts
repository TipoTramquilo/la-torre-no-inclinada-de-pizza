import { Injectable } from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import type { IIdGenerator } from 'src/core/application/ports/i-id-generator.interface';

/**
 * Implementación de IIdGenerator que produce UUID v7
 * UUID v7 es time-ordered, ideal para bases de datos relacionales
 */
@Injectable()
export class UuidV7Generator implements IIdGenerator<string> {
  generateId(): string {
    return uuidv7();
  }
}
