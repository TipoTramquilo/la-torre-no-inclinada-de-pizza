import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface PortRecord {
  id: string;
  code: string;
  name: string;
  city: string | null;
  isActive: boolean;
  createdAt: Date;
}

export interface CreatePortRecord {
  id: string;
  code: string;
  name: string;
  city: string | null;
}

export interface UpdatePortRecord {
  id: string;
  code?: string;
  name?: string;
  city?: string | null;
  isActive?: boolean;
}

export interface IPortRepository {
  findAll(): Promise<Either<ErrorData, PortRecord[]>>;
  create(record: CreatePortRecord): Promise<Either<ErrorData, PortRecord>>;
  update(record: UpdatePortRecord): Promise<Either<ErrorData, PortRecord | undefined>>;
}
