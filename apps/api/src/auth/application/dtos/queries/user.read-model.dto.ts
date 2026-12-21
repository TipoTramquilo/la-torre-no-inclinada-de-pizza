import type { UserRole } from '@almacen/contracts';

export interface UserReadModel {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  warehouseId: string | null;
  isActive: boolean;
  createdAt: string;
}
