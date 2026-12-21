import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { AUTH_TOKENS } from '../../dependency-tokens/auth.tokens';
import type { IAuthSessionRepository } from '../../ports/i-auth-repositories.interface';
import type { IOpaqueTokenGenerator } from '../../ports/i-auth-security.interface';
import { LogoutCommand } from './logout.command';

@Injectable()
@Log()
@Audit({
  action: 'USER_LOGGED_OUT',
  resourceType: 'Session',
})
@CommandHandler(LogoutCommand)
export class LogoutHandler implements ICommandHandler<LogoutCommand, void> {
  public constructor(
    @Inject(AUTH_TOKENS.SESSION_REPOSITORY)
    private readonly sessionRepository: IAuthSessionRepository,
    @Inject(AUTH_TOKENS.TOKEN_GENERATOR)
    private readonly tokenGenerator: IOpaqueTokenGenerator,
  ) {}

  public async execute(command: LogoutCommand): Promise<Either<ErrorData, void>> {
    const hashResult = this.tokenGenerator.digest(command.accessToken);
    if (hashResult.isLeft()) return Either.left(hashResult.getLeft());
    return this.sessionRepository.revokeByTokenHash(hashResult.getRight());
  }
}
