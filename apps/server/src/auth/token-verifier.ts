import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';

import { AppConfig } from '../config/app-config.js';

/**
 * jose errors that mean "this token is no good" (malformed, expired, wrong issuer or audience, a
 * key we don't have, a bad signature). Anything else (a timeout, a non-200 or garbage from the
 * JWKS endpoint, a network error) means we couldn't check it, which is our problem, not the user's.
 */
const TOKEN_ERRORS: (abstract new (...args: never[]) => Error)[] = [
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
  errors.JWSSignatureVerificationFailed,
];

/**
 * Checks Supabase Auth access tokens locally, against the project's public signing keys (JWKS;
 * the project signs with an asymmetric ES256 key), so no request goes to Supabase per API call.
 * `jose` fetches the keys once, again when a token names a key it hasn't seen, and again when its
 * copy is older than 10 minutes.
 */
@Injectable()
export class TokenVerifier {
  private readonly logger = new Logger(TokenVerifier.name);
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;
  private readonly issuer: string;

  constructor(config: AppConfig) {
    this.issuer = `${config.get('SUPABASE_URL')}/auth/v1`;
    this.keys = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  /**
   * The verified claims we use from a valid, unexpired token of a signed-in (not anonymous)
   * Supabase user; undefined for any other token. Throws 503 when the signing keys can't be
   * fetched: answering 401 then would sign every user out of the web app over a Supabase outage.
   */
  async verify(token: string): Promise<{ authUserId: string; sessionId: string } | undefined> {
    let payload;
    try {
      ({ payload } = await jwtVerify(token, this.keys, {
        issuer: this.issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
        requiredClaims: ['exp', 'sub'],
      }));
    } catch (e) {
      if (TOKEN_ERRORS.some((type) => e instanceof type)) return undefined;
      this.logger.error({ err: e }, 'Could not fetch the Supabase signing keys');
      throw new ServiceUnavailableException({
        code: 'internal',
        message: 'Sign-in can’t be checked right now. Try again in a minute.',
      });
    }
    // Supabase gives anonymous sign-ins the same audience and role as real users and marks them
    // with `is_anonymous`. They'd fail later anyway (no `users` row is linked to them), but they
    // never count as signed in. The service role and the anon key have role `service_role` / `anon`.
    if (payload.role !== 'authenticated' || payload.is_anonymous === true) return undefined;
    // `session_id` lets AuthGuard check that the session wasn't signed out (see there).
    const sessionId = payload.session_id;
    if (typeof payload.sub !== 'string' || typeof sessionId !== 'string') return undefined;
    return { authUserId: payload.sub, sessionId };
  }
}
