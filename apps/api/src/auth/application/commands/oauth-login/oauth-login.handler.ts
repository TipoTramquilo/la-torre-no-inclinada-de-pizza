import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { AUTH_TOKENS } from '../../dependency-tokens/auth.tokens';
import type {
  AuthUserRecord,
  IAuthSessionRepository,
  IAuthUserRepository,
} from '../../ports/i-auth-repositories.interface';
import type { IOpaqueTokenGenerator, IPasswordHasher } from '../../ports/i-auth-security.interface';
import type { LoginResponse } from '../../dtos/commands/login.response.dto';
import { OAuthLoginCommand } from './oauth-login.command';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Regla de acceso OAuth (Google / Microsoft):
 * - Si el correo pertenece a un dominio corporativo AGD (`AGD_CORPORATE_DOMAINS`),
 *   la cuenta DEBE estar pre-creada y activa por Administración (si no, 403).
 * - Si es un correo externo, se auto-registra como Agente Aduanal (`CUSTOMS_AGENT`).
 */
@Injectable()
@Log()
@Audit<OAuthLoginCommand>({
  action: 'USER_OAUTH_LOGGED_IN',
  resourceType: 'User',
  resourceIdFrom: (cmd) => cmd.email,
})
@CommandHandler(OAuthLoginCommand)
export class OAuthLoginHandler implements ICommandHandler<OAuthLoginCommand, LoginResponse> {
  public constructor(
    private readonly config: ConfigService,
    @Inject(AUTH_TOKENS.USER_REPOSITORY)
    private readonly userRepository: IAuthUserRepository,
    @Inject(AUTH_TOKENS.SESSION_REPOSITORY)
    private readonly sessionRepository: IAuthSessionRepository,
    @Inject(AUTH_TOKENS.PASSWORD_HASHER)
    private readonly passwordHasher: IPasswordHasher,
    @Inject(AUTH_TOKENS.TOKEN_GENERATOR)
    private readonly tokenGenerator: IOpaqueTokenGenerator,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(command: OAuthLoginCommand): Promise<Either<ErrorData, LoginResponse>> {
    const loaded = await this.userRepository.findByEmail(command.email);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    let user = loaded.getRight();

    if (!user) {
      const allowedAutoRegister = this.mustNotBeCorporateDomain(command.email);
      if (allowedAutoRegister.isLeft()) return Either.left(allowedAutoRegister.getLeft());

      const created = await this.autoRegisterCustomsAgentInPostgres(command);
      if (created.isLeft()) return Either.left(created.getLeft());
      user = created.getRight();
    }

    const active = this.mustBeActiveUser(user);
    if (active.isLeft()) return Either.left(active.getLeft());

    return this.createSessionInPostgres(active.getRight());
  }

  private mustNotBeCorporateDomain(email: string): Either<ErrorData, void> {
    const domain = email.split('@')[1]?.toLowerCase() ?? '';
    const rawDomains = this.config.get<string>('AGD_CORPORATE_DOMAINS') ?? 'agd.local';
    const corporateDomains = new Set(
      rawDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    );

    if (corporateDomains.has(domain)) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('oauthLogin', {
            resourceType: 'User',
            resourceTargetId: email,
          }),
          APPLICATION_ERROR_MESSAGES.CORPORATE_ACCOUNT_MUST_BE_PRECREATED,
        ),
      );
    }

    return Either.right(undefined);
  }

  private mustBeActiveUser(user: AuthUserRecord): Either<ErrorData, AuthUserRecord> {
    if (!user.isActive) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('oauthLogin', {
            resourceType: 'User',
            resourceTargetId: user.id,
          }),
          APPLICATION_ERROR_MESSAGES.USER_INACTIVE,
        ),
      );
    }
    return Either.right(user);
  }

  private async autoRegisterCustomsAgentInPostgres(
    command: OAuthLoginCommand,
  ): Promise<Either<ErrorData, AuthUserRecord>> {
    const randomPassword = randomBytes(32).toString('base64url');
    const hashed = await this.passwordHasher.hash(randomPassword);
    if (hashed.isLeft()) return Either.left(hashed.getLeft());

    return this.userRepository.create({
      id: this.idGenerator.generateId(),
      email: command.email,
      fullName: command.fullName,
      passwordHash: hashed.getRight(),
      role: 'CUSTOMS_AGENT',
      warehouseId: null,
    });
  }

  private async createSessionInPostgres(
    user: AuthUserRecord,
  ): Promise<Either<ErrorData, LoginResponse>> {
    const rawTokenResult = this.tokenGenerator.generate();
    if (rawTokenResult.isLeft()) return Either.left(rawTokenResult.getLeft());

    const rawToken = rawTokenResult.getRight();
    const hashResult = this.tokenGenerator.digest(rawToken);
    if (hashResult.isLeft()) return Either.left(hashResult.getLeft());

    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    const saved = await this.sessionRepository.create({
      id: this.idGenerator.generateId(),
      userId: user.id,
      tokenHash: hashResult.getRight(),
      expiresAt,
    });
    if (saved.isLeft()) return Either.left(saved.getLeft());

    return Either.right({
      accessToken: rawToken,
      tokenType: 'Bearer',
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        warehouseId: user.warehouseId,
        isActive: user.isActive,
        createdAt: user.createdAt.toISOString(),
      },
    });
  }
}
