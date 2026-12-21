import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { HttpProblemException, PROBLEM_TYPES } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { AUTH_TOKENS } from '../../application/dependency-tokens/auth.tokens';
import type { IAuthSessionRepository } from '../../application/ports/i-auth-repositories.interface';
import type { IOpaqueTokenGenerator } from '../../application/ports/i-auth-security.interface';

export function extractBearerToken(request: Request): string | undefined {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) return undefined;
  const token = header.slice('Bearer '.length).trim();
  return token || undefined;
}

@Injectable()
export class AuthGuard implements CanActivate {
  public constructor(
    @Inject(AUTH_TOKENS.SESSION_REPOSITORY)
    private readonly sessionRepository: IAuthSessionRepository,
    @Inject(AUTH_TOKENS.TOKEN_GENERATOR)
    private readonly tokenGenerator: IOpaqueTokenGenerator,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const rawToken = extractBearerToken(request);
    if (!rawToken) {
      throw new HttpProblemException(
        PROBLEM_TYPES.UNAUTHORIZED,
        APPLICATION_ERROR_MESSAGES.SESSION_REQUIRED,
      );
    }

    const digestResult = this.tokenGenerator.digest(rawToken);
    if (digestResult.isLeft()) {
      throw new HttpProblemException(
        PROBLEM_TYPES.UNAUTHORIZED,
        APPLICATION_ERROR_MESSAGES.SESSION_REQUIRED,
      );
    }

    const userResult = await this.sessionRepository.findActiveUserByTokenHash(
      digestResult.getRight(),
    );
    if (userResult.isLeft() || !userResult.getRight()) {
      throw new HttpProblemException(
        PROBLEM_TYPES.UNAUTHORIZED,
        APPLICATION_ERROR_MESSAGES.SESSION_REQUIRED,
      );
    }

    const user = userResult.getRight()!;
    RequestContext.setActor('USER', user.id, {
      role: user.role,
      warehouseId: user.warehouseId ?? undefined,
    });
    (request as unknown as Record<string, unknown>).accessToken = rawToken;
    return true;
  }
}
