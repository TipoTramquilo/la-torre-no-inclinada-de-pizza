import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import type { IQueryHandler } from '@core/application/cqrs/query-handler.interface';
import { QueryHandler } from '@core/infrastructure/cqrs/decorators/query-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { AdminOrManagementAuthorizer } from '../../authorizers/admin-or-management.authorizer';
import { AUTH_TOKENS } from '../../dependency-tokens/auth.tokens';
import type { IAuthUserRepository } from '../../ports/i-auth-repositories.interface';
import type { UserReadModel } from '../../dtos/queries/user.read-model.dto';
import { ListUsersQuery } from './list-users.query';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@QueryHandler(ListUsersQuery)
export class ListUsersHandler implements IQueryHandler<ListUsersQuery, UserReadModel[]> {
  public constructor(
    @Inject(AUTH_TOKENS.USER_REPOSITORY)
    private readonly userRepository: IAuthUserRepository,
  ) {}

  public async execute(): Promise<Either<ErrorData, UserReadModel[]>> {
    const loaded = await this.userRepository.findAll();
    if (loaded.isLeft()) return Either.left(loaded.getLeft());

    return Either.right(
      loaded.getRight().map((user) => ({
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        warehouseId: user.warehouseId,
        isActive: user.isActive,
        createdAt: user.createdAt.toISOString(),
      })),
    );
  }
}
