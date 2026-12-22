import {
  AuthProvider,
  AuthProviderAbstract,
} from '@gitroom/backend/services/auth/providers.interface';

@AuthProvider({ provider: 'GENERIC' })
export class OauthProvider extends AuthProviderAbstract {
  private getConfig() {
    // POSTIZ_* are the names before the rename, still accepted
    const read = (name: string) =>
      process.env[`QUEUEUP_OAUTH_${name}`] ||
      process.env[`POSTIZ_OAUTH_${name}`];
    const authUrl = read('AUTH_URL');
    const clientId = read('CLIENT_ID');
    const clientSecret = read('CLIENT_SECRET');
    const tokenUrl = read('TOKEN_URL');
    const userInfoUrl = read('USERINFO_URL');
    const frontendUrl = process.env.FRONTEND_URL;

    if (
      !userInfoUrl ||
      !tokenUrl ||
      !clientId ||
      !clientSecret ||
      !authUrl ||
      !frontendUrl
    ) {
      throw new Error('QUEUEUP_OAUTH environment variables are not set');
    }

    return {
      authUrl,
      clientId,
      clientSecret,
      tokenUrl,
      userInfoUrl,
      frontendUrl,
    };
  }

  generateLink(query?: { state?: string }): string {
    const { authUrl, clientId, frontendUrl } = this.getConfig();
    const params = new URLSearchParams({
      client_id: clientId,
      scope: 'openid profile email',
      response_type: 'code',
      state: query?.state || 'login',
      redirect_uri: `${frontendUrl}/settings`,
    });

    return `${authUrl}?${params.toString()}`;
  }

  async getToken(code: string, _redirectUri?: string): Promise<string> {
    const { tokenUrl, clientId, clientSecret, frontendUrl } = this.getConfig();
    const response = await fetch(`${tokenUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${frontendUrl}/settings`,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token request failed: ${error}`);
    }

    const { access_token } = await response.json();
    return access_token;
  }

  async getUser(access_token: string): Promise<{ email: string; id: string }> {
    const { userInfoUrl } = this.getConfig();
    const response = await fetch(`${userInfoUrl}`, {
      headers: {
        Authorization: `Bearer ${access_token}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`User info request failed: ${error}`);
    }

    const { email, sub: id } = await response.json();
    return { email, id };
  }
}
