import { Global, Module } from '@nestjs/common';
import { AUTH_TOKENS } from '../../application/dependency-tokens/auth.tokens';
import { AdminOrManagementAuthorizer } from '../../application/authorizers/admin-or-management.authorizer';
import { LoginHandler } from '../../application/commands/login/login.handler';
import { OAuthLoginHandler } from '../../application/commands/oauth-login/oauth-login.handler';
import { LogoutHandler } from '../../application/commands/logout/logout.handler';
import { CreateUserHandler } from '../../application/commands/create-user/create-user.handler';
import { GetCurrentUserHandler } from '../../application/queries/get-current-user/get-current-user.handler';
import { ListUsersHandler } from '../../application/queries/list-users/list-users.handler';
import { PostgresAuthUserRepository } from '../postgres/auth-user.repository.postgres';
import { PostgresAuthSessionRepository } from '../postgres/auth-session.repository.postgres';
import {
  CryptoOpaqueTokenGenerator,
  ScryptPasswordHasher,
} from '../security/auth-security.adapter';
import { OAuthProviderClient } from '../oauth/oauth-provider.client';
import { AuthGuard } from './auth.guard';
import { AuthController } from './auth.controller';
import { AuditLogsController } from '@core/infrastructure/nest-js/audit-logs.controller';
import { ListAuditLogsHandler } from '@core/application/queries/list-audit-logs/list-audit-logs.handler';

@Global()
@Module({
  controllers: [AuthController, AuditLogsController],
  providers: [
    PostgresAuthUserRepository,
    {
      provide: AUTH_TOKENS.USER_REPOSITORY,
      useExisting: PostgresAuthUserRepository,
    },
    PostgresAuthSessionRepository,
    {
      provide: AUTH_TOKENS.SESSION_REPOSITORY,
      useExisting: PostgresAuthSessionRepository,
    },
    ScryptPasswordHasher,
    {
      provide: AUTH_TOKENS.PASSWORD_HASHER,
      useExisting: ScryptPasswordHasher,
    },
    CryptoOpaqueTokenGenerator,
    {
      provide: AUTH_TOKENS.TOKEN_GENERATOR,
      useExisting: CryptoOpaqueTokenGenerator,
    },
    AdminOrManagementAuthorizer,
    OAuthProviderClient,
    AuthGuard,
    LoginHandler,
    OAuthLoginHandler,
    LogoutHandler,
    CreateUserHandler,
    GetCurrentUserHandler,
    ListUsersHandler,
    ListAuditLogsHandler,
  ],
  exports: [
    AuthGuard,
    AdminOrManagementAuthorizer,
    AUTH_TOKENS.SESSION_REPOSITORY,
    AUTH_TOKENS.TOKEN_GENERATOR,
  ],
})
export class AuthModule {}
