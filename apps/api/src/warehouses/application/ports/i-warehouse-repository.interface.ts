import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateWarehouseRecord {
  id: string;
  code: string;
  name: string;
}

export interface UpdateWarehouseRecord {
  id: string;
  code?: string;
  name?: string;
  isActive?: boolean;
}

export interface IWarehouseRepository {
  findAll(): Promise<Either<ErrorData, WarehouseRecord[]>>;
  create(record: CreateWarehouseRecord): Promise<Either<ErrorData, WarehouseRecord>>;
  update(record: UpdateWarehouseRecord): Promise<Either<ErrorData, WarehouseRecord | undefined>>;
}
