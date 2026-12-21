import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Either } from '@core/types';
import { ErrorData, ErrorLayer } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type { OAuthProviderName } from '../../application/commands/oauth-login/oauth-login.command';

export interface OAuthUserProfile {
  email: string;
  fullName: string;
}

const STATE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class OAuthProviderClient {
  public constructor(private readonly config: ConfigService) {}

  public buildAuthorizationUrl(provider: OAuthProviderName): Either<ErrorData, string> {
    const creds = this.getCredentials(provider);
    if (!creds) {
      return Either.left(
        new ErrorData(
          'INTERNAL_SERVER_ERROR',
          APPLICATION_ERROR_MESSAGES.OAUTH_PROVIDER_NOT_CONFIGURED(provider),
          ErrorLayer.INFRASTRUCTURE,
          { adapterName: OAuthProviderClient.name, portName: 'OAuthProvider', operation: 'authorize' },
        ),
      );
    }

    const state = this.signState(provider);
    const redirectUri = this.getRedirectUri(provider);

    if (provider === 'google') {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', creds.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid email profile');
      url.searchParams.set('state', state);
      url.searchParams.set('prompt', 'select_account');
      return Either.right(url.toString());
    }

    const tenant = this.config.get<string>('MICROSOFT_TENANT_ID') ?? 'common';
    const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
    url.searchParams.set('client_id', creds.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile User.Read');
    url.searchParams.set('state', state);
    return Either.right(url.toString());
  }

  public async exchangeCodeForProfile(
    provider: OAuthProviderName,
    code: string,
    state: string,
  ): Promise<Either<ErrorData, OAuthUserProfile>> {
    if (!this.verifyState(provider, state)) {
      return Either.left(
        new ErrorData(
          'UNAUTHORIZED_ACCESS',
          APPLICATION_ERROR_MESSAGES.OAUTH_INVALID_CALLBACK,
          ErrorLayer.APPLICATION,
        ),
      );
    }

    const creds = this.getCredentials(provider);
    if (!creds) {
      return Either.left(
        new ErrorData(
          'INTERNAL_SERVER_ERROR',
          APPLICATION_ERROR_MESSAGES.OAUTH_PROVIDER_NOT_CONFIGURED(provider),
          ErrorLayer.INFRASTRUCTURE,
        ),
      );
    }

    const redirectUri = this.getRedirectUri(provider);

    return Either.tryCatchAsync(
      async () => {
        if (provider === 'google') {
          const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              code,
              client_id: creds.clientId,
              client_secret: creds.clientSecret,
              redirect_uri: redirectUri,
              grant_type: 'authorization_code',
            }),
          });
          if (!tokenRes.ok) throw new Error(`Google token HTTP ${tokenRes.status}`);
          const tokens = (await tokenRes.json()) as { access_token?: string };
          if (!tokens.access_token) throw new Error('Google access_token ausente');

          const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
          });
          if (!infoRes.ok) throw new Error(`Google userinfo HTTP ${infoRes.status}`);
          const info = (await infoRes.json()) as { email?: string; name?: string };
          if (!info.email) throw new Error('Google email ausente');
          return { email: info.email, fullName: info.name ?? info.email };
        }

        const tenant = this.config.get<string>('MICROSOFT_TENANT_ID') ?? 'common';
        const tokenRes = await fetch(
          `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              code,
              client_id: creds.clientId,
              client_secret: creds.clientSecret,
              redirect_uri: redirectUri,
              grant_type: 'authorization_code',
              scope: 'openid email profile User.Read',
            }),
          },
        );
        if (!tokenRes.ok) throw new Error(`Microsoft token HTTP ${tokenRes.status}`);
        const tokens = (await tokenRes.json()) as { access_token?: string };
        if (!tokens.access_token) throw new Error('Microsoft access_token ausente');

        const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        if (!meRes.ok) throw new Error(`Microsoft Graph HTTP ${meRes.status}`);
        const me = (await meRes.json()) as {
          mail?: string;
          userPrincipalName?: string;
          displayName?: string;
        };
        const email = me.mail ?? me.userPrincipalName;
        if (!email) throw new Error('Microsoft email ausente');
        return { email, fullName: me.displayName ?? email };
      },
      (error) =>
        new ErrorData(
          'BAD_GATEWAY',
          APPLICATION_ERROR_MESSAGES.OAUTH_INVALID_CALLBACK,
          ErrorLayer.INFRASTRUCTURE,
          { adapterName: OAuthProviderClient.name, portName: 'OAuthProvider', operation: 'callback' },
          error instanceof Error ? error : undefined,
        ),
    );
  }

  private getCredentials(
    provider: OAuthProviderName,
  ): { clientId: string; clientSecret: string } | null {
    const clientId =
      provider === 'google'
        ? (this.config.get<string>('GOOGLE_CLIENT_ID') ?? '')
        : (this.config.get<string>('MICROSOFT_CLIENT_ID') ?? '');
    const clientSecret =
      provider === 'google'
        ? (this.config.get<string>('GOOGLE_CLIENT_SECRET') ?? '')
        : (this.config.get<string>('MICROSOFT_CLIENT_SECRET') ?? '');

    if (!clientId.trim() || !clientSecret.trim()) return null;
    return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
  }

  private getRedirectUri(provider: OAuthProviderName): string {
    const base = (this.config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:3000').replace(
      /\/+$/,
      '',
    );
    return `${base}/api/auth/oauth/${provider}/callback`;
  }

  private signState(provider: OAuthProviderName): string {
    const secret = this.config.get<string>('OAUTH_STATE_SECRET') ?? 'dev-oauth-state-secret';
    const payload = `${provider}.${Date.now()}.${randomBytes(12).toString('hex')}`;
    const sig = createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  private verifyState(provider: OAuthProviderName, state: string): boolean {
    const parts = state.split('.');
    if (parts.length !== 4) return false;
    const [stateProvider, tsRaw, nonce, sig] = parts;
    if (stateProvider !== provider) return false;

    const ts = Number(tsRaw);
    if (!Number.isFinite(ts) || Date.now() - ts > STATE_TTL_MS) return false;

    const secret = this.config.get<string>('OAUTH_STATE_SECRET') ?? 'dev-oauth-state-secret';
    const expected = createHmac('sha256', secret)
      .update(`${stateProvider}.${tsRaw}.${nonce}`)
      .digest('base64url');

    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
