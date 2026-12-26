import { randomUUID } from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DemoProfile, type DemoSessionResponse } from '@orava/contracts';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

import { AppConfig } from '../config/app-config.js';

/** Issuer and audience of our own demo tokens, so they never pass for Supabase's or vice versa. */
const DEMO = 'orava-demo';
const LIFETIME_MS = 24 * 60 * 60 * 1000;

const Claims = z.object({ sub: DemoProfile, visitor: z.uuid() });

/**
 * Tokens for demo visitors, signed by us with DEMO_TOKEN_SECRET. Not Supabase sessions on purpose:
 * a visitor with one could change the shared login's password. Nothing is stored; a token works
 * until it expires. Without the secret the demo is off.
 */
@Injectable()
export class DemoTokens {
  private readonly secret: Uint8Array | undefined;

  constructor(config: AppConfig) {
    const secret = config.get('DEMO_TOKEN_SECRET');
    this.secret = secret ? new TextEncoder().encode(secret) : undefined;
  }

  async issue(
    profile: DemoProfile,
    visitorId: string = randomUUID(),
  ): Promise<DemoSessionResponse> {
    if (!this.secret) {
      throw new ServiceUnavailableException({
        code: 'internal',
        message: 'The demo isn’t available right now.',
      });
    }
    const expiresAt = Date.now() + LIFETIME_MS;
    const token = await new SignJWT({ visitor: visitorId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(profile)
      .setIssuer(DEMO)
      .setAudience(DEMO)
      .setIssuedAt()
      .setExpirationTime(new Date(expiresAt))
      .sign(this.secret);
    return { token, expiresAt, visitorId };
  }

  /** The profile and visitor of a valid demo token; undefined for anything else. */
  async verify(token: string): Promise<{ username: string; visitorId: string } | undefined> {
    if (!this.secret) return undefined;
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        issuer: DEMO,
        audience: DEMO,
        algorithms: ['HS256'],
        requiredClaims: ['exp'],
      });
      const { sub, visitor } = Claims.parse(payload);
      return { username: `demo_${sub}`, visitorId: visitor };
    } catch {
      return undefined; // not one of ours (e.g. a Supabase token), expired or tampered with
    }
  }
}
