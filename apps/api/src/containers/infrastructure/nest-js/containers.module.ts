import { Module } from '@nestjs/common';
import { CONTAINERS_TOKENS } from '../../application/dependency-tokens/containers.tokens';
import {
  ContainerAdminAuthorizer,
  YardStaffOrOperationsAuthorizer,
} from '../../application/authorizers/container.authorizers';
import { RegisterContainerHandler } from '../../application/commands/register-container/register-container.handler';
import { ReceiveContainerInYardHandler } from '../../application/commands/receive-container-in-yard/receive-container-in-yard.handler';
import { RegisterSiduneaRelocationHandler } from '../../application/commands/register-sidunea-relocation/register-sidunea-relocation.handler';
import { IssueExitPassHandler } from '../../application/commands/issue-exit-pass/issue-exit-pass.handler';
import { ReassignContainerHandler } from '../../application/commands/reassign-container/reassign-container.handler';
import { ListContainersHandler } from '../../application/queries/list-containers/list-containers.handler';
import { PostgresContainerRepository } from '../postgres/container.repository.postgres';
import { ContainersController } from './containers.controller';

@Module({
  controllers: [ContainersController],
  providers: [
    PostgresContainerRepository,
    {
      provide: CONTAINERS_TOKENS.REPOSITORY,
      useExisting: PostgresContainerRepository,
    },
    YardStaffOrOperationsAuthorizer,
    ContainerAdminAuthorizer,
    RegisterContainerHandler,
    ReceiveContainerInYardHandler,
    RegisterSiduneaRelocationHandler,
    IssueExitPassHandler,
    ReassignContainerHandler,
    ListContainersHandler,
  ],
  exports: [CONTAINERS_TOKENS.REPOSITORY],
})
export class ContainersModule {}
