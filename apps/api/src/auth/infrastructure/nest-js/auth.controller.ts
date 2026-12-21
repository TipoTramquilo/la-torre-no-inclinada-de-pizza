import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { APPLICATION_CORE_TOKENS } from '@core/application/dependency-tokens/core.tokens';
import type { CommandBusPort } from '@core/application/cqrs/command-bus.port';
import type { QueryBusPort } from '@core/application/cqrs/query-bus.port';
import { ZodBody } from '@core/infrastructure/pipes/zod-validation.pipe';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { RealtimeEventsService } from '@core/infrastructure/realtime/realtime-events.service';
import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import { LoginCommand } from '../../application/commands/login/login.command';
import {
  OAuthLoginCommand,
  type OAuthProviderName,
} from '../../application/commands/oauth-login/oauth-login.command';
import { LogoutCommand } from '../../application/commands/logout/logout.command';
import { CreateUserCommand } from '../../application/commands/create-user/create-user.command';
import { GetCurrentUserQuery } from '../../application/queries/get-current-user/get-current-user.query';
import { ListUsersQuery } from '../../application/queries/list-users/list-users.query';
import type { LoginResponse } from '../../application/dtos/commands/login.response.dto';
import type { CreateUserResponse } from '../../application/dtos/commands/create-user.response.dto';
import type { UserReadModel } from '../../application/dtos/queries/user.read-model.dto';
import { LoginRequestSchema, type LoginRequestDTO } from '../dtos/login-request.dto';
import { CreateUserRequestSchema, type CreateUserRequestDTO } from '../dtos/create-user-request.dto';
import { OAuthProviderClient } from '../oauth/oauth-provider.client';
import { AuthGuard, extractBearerToken } from './auth.guard';

function parseOAuthProvider(raw: string): OAuthProviderName | null {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'google' || normalized === 'microsoft') {
    return normalized;
  }
  return null;
}

@Controller('auth')
export class AuthController {
  public constructor(
    @Inject(APPLICATION_CORE_TOKENS.BUS.COMMAND)
    private readonly commandBus: CommandBusPort,
    @Inject(APPLICATION_CORE_TOKENS.BUS.QUERY)
    private readonly queryBus: QueryBusPort,
    private readonly oauthClient: OAuthProviderClient,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeEventsService,
  ) {}

  @Get('oauth/:provider')
  public oauthStart(@Param('provider') providerRaw: string, @Res() res: Response): void {
    const provider = parseOAuthProvider(providerRaw);
    if (!provider) {
      this.redirectWithError(res, APPLICATION_ERROR_MESSAGES.OAUTH_INVALID_CALLBACK);
      return;
    }

    const authUrlResult = this.oauthClient.buildAuthorizationUrl(provider);
    if (authUrlResult.isLeft()) {
      this.redirectWithError(res, authUrlResult.getLeft().message);
      return;
    }

    res.redirect(302, authUrlResult.getRight());
  }

  @Get('oauth/:provider/callback')
  public async oauthCallback(
    @Param('provider') providerRaw: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const provider = parseOAuthProvider(providerRaw);
    if (!provider || oauthError || !code || !state) {
      this.redirectWithError(res, APPLICATION_ERROR_MESSAGES.OAUTH_INVALID_CALLBACK);
      return;
    }

    const profileResult = await this.oauthClient.exchangeCodeForProfile(provider, code, state);
    if (profileResult.isLeft()) {
      this.redirectWithError(res, profileResult.getLeft().message);
      return;
    }

    const profile = profileResult.getRight();
    const loginResult = await this.commandBus.execute<OAuthLoginCommand, LoginResponse>(
      new OAuthLoginCommand({
        provider,
        email: profile.email,
        fullName: profile.fullName,
      }),
    );

    if (loginResult.isLeft()) {
      this.redirectWithError(res, loginResult.getLeft().message);
      return;
    }

    const webBase = this.getWebPublicUrl();
    res.redirect(
      302,
      `${webBase}/#oauth_token=${encodeURIComponent(loginResult.getRight().accessToken)}`,
    );
  }

  @Post('login')
  @HttpCode(200)
  public login(
    @ZodBody(LoginRequestSchema) body: LoginRequestDTO,
  ): Promise<Either<ErrorData, LoginResponse>> {
    return this.commandBus.execute<LoginCommand, LoginResponse>(
      new LoginCommand({ email: body.email, password: body.password }),
    );
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  public logout(@Req() req: Request): Promise<Either<ErrorData, void>> {
    const token = extractBearerToken(req) ?? '';
    return this.commandBus.execute<LogoutCommand, void>(new LogoutCommand(token));
  }

  @Post('sse-ticket')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  public createSseTicket(): { ticket: string } {
    return { ticket: this.realtime.issueTicket() };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  public me(): Promise<Either<ErrorData, UserReadModel>> {
    const actorId = RequestContext.get()?.actor?.id ?? '';
    return this.queryBus.execute<GetCurrentUserQuery, UserReadModel>(
      new GetCurrentUserQuery(actorId),
    );
  }

  @Post('users')
  @HttpCode(201)
  @UseGuards(AuthGuard)
  public createUser(
    @ZodBody(CreateUserRequestSchema) body: CreateUserRequestDTO,
  ): Promise<Either<ErrorData, CreateUserResponse>> {
    return this.commandBus.execute<CreateUserCommand, CreateUserResponse>(
      new CreateUserCommand({
        email: body.email,
        fullName: body.fullName,
        password: body.password,
        role: body.role,
        warehouseId: body.warehouseId,
      }),
    );
  }

  @Get('users')
  @UseGuards(AuthGuard)
  public listUsers(): Promise<Either<ErrorData, UserReadModel[]>> {
    return this.queryBus.execute<ListUsersQuery, UserReadModel[]>(new ListUsersQuery());
  }

  private getWebPublicUrl(): string {
    return (this.config.get<string>('WEB_PUBLIC_URL') ?? 'http://localhost:5173').replace(
      /\/+$/,
      '',
    );
  }

  private redirectWithError(res: Response, message: string): void {
    const webBase = this.getWebPublicUrl();
    res.redirect(302, `${webBase}/#oauth_error=${encodeURIComponent(message)}`);
  }
}
