import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { AUTH_TOKENS } from '../../dependency-tokens/auth.tokens';
import type { IAuthUserRepository } from '../../ports/i-auth-repositories.interface';
import type { UserReadModel } from '../../dtos/queries/user.read-model.dto';
import { GetCurrentUserQuery } from './get-current-user.query';

@Injectable()
@Log()
@QueryHandler(GetCurrentUserQuery)
export class GetCurrentUserHandler implements IQueryHandler<GetCurrentUserQuery, UserReadModel> {
  public constructor(
    @Inject(AUTH_TOKENS.USER_REPOSITORY)
    private readonly userRepository: IAuthUserRepository,
  ) {}

  public async execute(query: GetCurrentUserQuery): Promise<Either<ErrorData, UserReadModel>> {
    const loaded = await this.userRepository.findById(query.userId);
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    const user = loaded.getRight();
    if (!user) {
      return Either.left(
        AppErrorFactory.notFound(
          createApplicationContext('getCurrentUser', {
            resourceType: 'User',
            resourceTargetId: query.userId,
          }),
          APPLICATION_ERROR_MESSAGES.USER_NOT_FOUND,
        ),
      );
    }

    return Either.right({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      warehouseId: user.warehouseId,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    });
  }
}
