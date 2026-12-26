import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';

import { DB, type Db } from './db.js';
import { authSessions, users } from './schema.js';

/** A user as the server sees it. Login itself is Supabase Auth's job; this is our app's data. */
export interface User {
  id: string;
  username: string;
  /** Euros. */
  openingBalance: number;
  /** Gemini requests per hour; null = the server's default. */
  aiHourlyLimit: number | null;
  /** Set only for a demo visitor (AuthGuard): their random id. They can't save anything. */
  visitorId?: string;
}

const columns = {
  id: users.id,
  username: users.username,
  openingBalance: users.openingBalanceEur,
  aiHourlyLimit: users.aiHourlyLimit,
};

@Injectable()
export class UsersRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * The user linked to a Supabase Auth user (the access token's `sub`), and whether the token's
   * session (`session_id`) still exists in Supabase Auth. Signing out deletes the session, so a
   * token copied before that stops working at once instead of at its expiry. One query.
   */
  async findByAuthSession(
    authUserId: string,
    sessionId: string,
  ): Promise<{ user: User; sessionLive: boolean } | undefined> {
    const [row] = await this.db
      .select({ ...columns, sessionLive: sql<boolean>`${authSessions.id} is not null` })
      .from(users)
      .leftJoin(
        authSessions,
        and(
          eq(authSessions.id, sessionId),
          eq(authSessions.userId, users.authUserId),
          or(isNull(authSessions.notAfter), gt(authSessions.notAfter, sql`now()`)),
        ),
      )
      .where(eq(users.authUserId, authUserId))
      .limit(1);
    if (!row) return undefined;
    const { sessionLive, ...user } = row;
    return { user, sessionLive };
  }

  async findByUsername(username: string): Promise<User | undefined> {
    const [row] = await this.db
      .select(columns)
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    return row;
  }

  async findById(id: string): Promise<User | undefined> {
    const [row] = await this.db.select(columns).from(users).where(eq(users.id, id)).limit(1);
    return row;
  }
}
