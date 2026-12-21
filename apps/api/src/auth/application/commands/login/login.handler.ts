import { Inject, Injectable } from '@nestjs/common';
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
import { LoginCommand } from './login.command';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

@Injectable()
@Log()
@Audit<LoginCommand>({
  action: 'USER_LOGGED_IN',
  resourceType: 'User',
  resourceIdFrom: (cmd) => cmd.email,
})
@CommandHandler(LoginCommand)
export class LoginHandler implements ICommandHandler<LoginCommand, LoginResponse> {
  public constructor(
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

  public async execute(command: LoginCommand): Promise<Either<ErrorData, LoginResponse>> {
    const loaded = await this.userRepository.findByEmail(command.email);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const existing = this.mustExistUser(loaded.getRight(), command.email);
    if (existing.isLeft()) return Either.left(existing.getLeft());

    const user = existing.getRight();
    const verified = await this.mustMatchPassword(command.password, user);
    if (verified.isLeft()) return Either.left(verified.getLeft());

    const active = this.mustBeActiveUser(user);
    if (active.isLeft()) return Either.left(active.getLeft());

    return this.createSessionInPostgres(active.getRight());
  }

  private mustExistUser(
    user: AuthUserRecord | undefined,
    email: string,
  ): Either<ErrorData, AuthUserRecord> {
    if (!user) {
      return Either.left(
        AppErrorFactory.unauthorized(
          createApplicationContext('login', { resourceType: 'User', resourceTargetId: email }),
          APPLICATION_ERROR_MESSAGES.INVALID_CREDENTIALS,
        ),
      );
    }
    return Either.right(user);
  }

  private mustBeActiveUser(user: AuthUserRecord): Either<ErrorData, AuthUserRecord> {
    if (!user.isActive) {
      return Either.left(
        AppErrorFactory.forbidden(
          createApplicationContext('login', { resourceType: 'User', resourceTargetId: user.id }),
          APPLICATION_ERROR_MESSAGES.USER_INACTIVE,
        ),
      );
    }
    return Either.right(user);
  }

  private async mustMatchPassword(
    password: string,
    user: AuthUserRecord,
  ): Promise<Either<ErrorData, void>> {
    const check = await this.passwordHasher.verify(password, user.passwordHash);
    if (check.isLeft()) return Either.left(check.getLeft());

    if (!check.getRight()) {
      return Either.left(
        AppErrorFactory.unauthorized(
          createApplicationContext('login', { resourceType: 'User', resourceTargetId: user.id }),
          APPLICATION_ERROR_MESSAGES.INVALID_CREDENTIALS,
        ),
      );
    }

    return Either.right(undefined);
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
