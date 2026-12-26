import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { UsersRepository } from '../db/users.repository.js';
import { type AuthedRequest, IS_PUBLIC } from './decorators.js';
import { DemoTokens } from './demo-tokens.js';
import { TokenVerifier } from './token-verifier.js';

/**
 * Global: every route needs `Authorization: Bearer <token>` (a Supabase access token, or our own
 * demo token, see DemoTokens) unless it's marked
 * `@Public()`, so a new route is protected by default. Puts our user (linked through
 * `users.auth_user_id`) on the request for `@CurrentUser()`.
 *
 * The token travels in a header, not a cookie, so the browser never attaches it to a request
 * another site makes: no CSRF check is needed.
 *
 * Besides the signature (TokenVerifier), the token's session must still exist in Supabase Auth,
 * so signing out ends API access at once, not when the token expires.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenVerifier,
    private readonly demo: DemoTokens,
    private readonly users: UsersRepository,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request>();
    const [scheme, token] = req.get('authorization')?.split(' ') ?? [];
    const visit = scheme === 'Bearer' && token ? await this.demo.verify(token) : undefined;
    if (visit) {
      const profile = await this.users.findByUsername(visit.username);
      if (!profile) throw signInAgain();
      (req as AuthedRequest).user = { ...profile, visitorId: visit.visitorId };
      return true;
    }
    const claims = scheme === 'Bearer' && token ? await this.tokens.verify(token) : undefined;
    if (!claims) throw signInAgain();

    const found = await this.users.findByAuthSession(claims.authUserId, claims.sessionId);
    if (!found) {
      // A real Supabase login that the owner hasn't linked to a row in `users` yet.
      throw new UnauthorizedException({
        code: 'account_not_linked',
        message: "This login isn't set up for Orava yet.",
      });
    }
    // A valid signature, but the session was signed out (or ended) since the token was issued.
    if (!found.sessionLive) throw signInAgain();

    (req as AuthedRequest).user = found.user;
    return true;
  }
}

const signInAgain = () => new UnauthorizedException('Please sign in again.');
