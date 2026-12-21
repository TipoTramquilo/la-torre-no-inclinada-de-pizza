import { Module } from '@nestjs/common';
import { CONTAINERS_TOKENS } from '../../application/dependency-tokens/containers.tokens';
import {
  ContainerAdminAuthorizer,
  YardStaffOrOperationsAuthorizer,
} from '../../application/authorizers/container.authorizers';
import { RegisterContainerHandler } from '../../application/commands/register-container/register-container.handler';
import { ReceiveContainerInYardHandler } from '../../application/commands/receive-container-in-yard/receive-container-in-yard.handler';
import { ConfirmBolipuertosPaymentHandler } from '../../application/commands/confirm-bolipuertos-payment/confirm-bolipuertos-payment.handler';
import { RegisterSiduneaRelocationHandler } from '../../application/commands/register-sidunea-relocation/register-sidunea-relocation.handler';
import { IssueExitPassHandler } from '../../application/commands/issue-exit-pass/issue-exit-pass.handler';
import { WithdrawContainerHandler } from '../../application/commands/withdraw-container/withdraw-container.handler';
import { CancelContainerHandler } from '../../application/commands/cancel-container/cancel-container.handler';
import { ReassignContainerHandler } from '../../application/commands/reassign-container/reassign-container.handler';
import { ListContainersHandler } from '../../application/queries/list-containers/list-containers.handler';
import { GetContainerAccruedChargesHandler } from '../../application/queries/get-container-accrued-charges/get-container-accrued-charges.handler';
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
    ConfirmBolipuertosPaymentHandler,
    RegisterSiduneaRelocationHandler,
    IssueExitPassHandler,
    WithdrawContainerHandler,
    CancelContainerHandler,
    ReassignContainerHandler,
    ListContainersHandler,
    GetContainerAccruedChargesHandler,
  ],
  exports: [CONTAINERS_TOKENS.REPOSITORY],
})
export class ContainersModule {}
