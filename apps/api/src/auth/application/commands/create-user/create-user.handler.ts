import { Inject, Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { ICommandHandler } from '@core/application/cqrs/command-handler.interface';
import { CommandHandler } from '@core/infrastructure/cqrs/decorators/command-handler.decorator';
import { Log } from '@core/application/aspects/log/log.decorator';
import { Authorize } from '@core/application/aspects/auth/authorize.decorator';
import { Audit } from '@core/application/aspects/audit/audit.decorator';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { IIdGenerator } from '@core/application/ports/i-id-generator.interface';
import { AdminOrManagementAuthorizer } from '../../authorizers/admin-or-management.authorizer';
import { AUTH_TOKENS } from '../../dependency-tokens/auth.tokens';
import type { IAuthUserRepository } from '../../ports/i-auth-repositories.interface';
import type { IPasswordHasher } from '../../ports/i-auth-security.interface';
import type { CreateUserResponse } from '../../dtos/commands/create-user.response.dto';
import { CreateUserCommand } from './create-user.command';

@Injectable()
@Log()
@Authorize(AdminOrManagementAuthorizer)
@Audit<CreateUserCommand>({
  action: 'USER_CREATED',
  resourceType: 'User',
  resourceIdFrom: (cmd) => cmd.email,
  warehouseIdFrom: (cmd) => cmd.warehouseId,
})
@CommandHandler(CreateUserCommand)
export class CreateUserHandler implements ICommandHandler<CreateUserCommand, CreateUserResponse> {
  public constructor(
    @Inject(AUTH_TOKENS.USER_REPOSITORY)
    private readonly userRepository: IAuthUserRepository,
    @Inject(AUTH_TOKENS.PASSWORD_HASHER)
    private readonly passwordHasher: IPasswordHasher,
    @Inject(APPLICATION_CORE_TOKENS.UTILS.ID_GENERATOR)
    private readonly idGenerator: IIdGenerator<string>,
  ) {}

  public async execute(command: CreateUserCommand): Promise<Either<ErrorData, CreateUserResponse>> {
    const hashed = await this.passwordHasher.hash(command.password);
    if (hashed.isLeft()) return Either.left(hashed.getLeft());

    const created = await this.userRepository.create({
      id: this.idGenerator.generateId(),
      email: command.email,
      fullName: command.fullName,
      passwordHash: hashed.getRight(),
      role: command.role,
      warehouseId: command.warehouseId,
    });

    if (created.isLeft()) {
      const err = created.getLeft();
      if (err.code === 'DUPLICATE_RESOURCE_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.conflict(
            createApplicationContext('createUser', {
              resourceType: 'User',
              resourceTargetId: command.email,
            }),
            APPLICATION_ERROR_MESSAGES.USER_ALREADY_EXISTS(command.email),
          ),
        );
      }
      if (err.code === 'FOREIGN_KEY_CONSTRAINT') {
        return Either.left(
          AppErrorFactory.notFound(
            createApplicationContext('createUser', {
              resourceType: 'Warehouse',
              resourceTargetId: command.warehouseId ?? undefined,
            }),
            APPLICATION_ERROR_MESSAGES.WAREHOUSE_NOT_FOUND,
          ),
        );
      }
      return Either.left(err);
    }

    const user = created.getRight();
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
