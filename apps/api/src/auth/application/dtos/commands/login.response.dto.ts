import type { UserReadModel } from '../queries/user.read-model.dto';

export interface LoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
  user: UserReadModel;
}
