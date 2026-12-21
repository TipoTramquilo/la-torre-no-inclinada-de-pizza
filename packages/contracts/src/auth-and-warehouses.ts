import type { UserRole } from './domain-enums';

export interface AuthUserContract {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  warehouseId: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface LoginResponseContract {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user: AuthUserContract;
}

export interface WarehouseContract {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface PortContract {
  id: string;
  code: string;
  name: string;
  city: string | null;
  isActive: boolean;
  createdAt: string;
}
