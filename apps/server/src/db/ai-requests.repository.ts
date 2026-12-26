import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';

import { DB, type Db } from './db.js';
import { aiRequests } from './schema.js';
import type { User } from './users.repository.js';

export type AiRequestKind = 'overview' | 'chat';

/** What one answered request cost. */
export interface AiUsage {
  model: string;
  inputTokens: number | null;
  /** Thinking included, as Gemini bills it. */
  outputTokens: number | null;
}

export interface AiCaps {
  /** Requests this caller (the user, or the demo visitor) may make per rolling window. */
  caller: number;
  /** At most 24. */
  windowHours: number;
  /** Requests per UTC day by all demo visitors together. Only checked for them. */
  demoDaily: number;
  /** Requests per UTC day by everyone. */
  daily: number;
}

/** A taken slot, or which cap is full; `oldest` = the caller's first request in the window (ms). */
export type AiSlot = { id: number } | { full: 'caller' | 'demo' | 'daily'; oldest: number };

/** Any constant: the advisory lock that makes counting and inserting one step. */
const SLOT_LOCK = 7_302_026;

/** AI usage (`ai_requests`): counted here, so every server instance sees the same numbers. */
@Injectable()
export class AiRequestsRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Records a request unless a cap is full. One lock for all callers, because the daily caps are
   * shared: parallel requests, on any instance, can't both take the last slot.
   */
  async take(user: User, kind: AiRequestKind, caps: AiCaps): Promise<AiSlot> {
    return this.db.transaction(async (db) => {
      await db.execute(sql`select pg_advisory_xact_lock(${SLOT_LOCK})`);

      const mine = user.visitorId
        ? eq(aiRequests.visitorId, user.visitorId)
        : and(eq(aiRequests.userId, user.id), isNull(aiRequests.visitorId));
      const inWindow = sql`${mine} and ${aiRequests.createdAt} > now() - make_interval(hours => ${caps.windowHours})`;
      const today = sql`${aiRequests.createdAt} >= date_trunc('day', now(), 'UTC')`;
      const [n] = await db
        .select({
          caller: sql<number>`count(*) filter (where ${inWindow})`.mapWith(Number),
          oldest:
            sql<number>`extract(epoch from coalesce(min(${aiRequests.createdAt}) filter (where ${inWindow}), now())) * 1000`.mapWith(
              Number,
            ),
          demo: sql<number>`count(*) filter (where ${today} and ${aiRequests.visitorId} is not null)`.mapWith(
            Number,
          ),
          total: sql<number>`count(*) filter (where ${today})`.mapWith(Number),
        })
        .from(aiRequests)
        .where(gt(aiRequests.createdAt, sql`now() - interval '24 hours'`));

      const { caller, oldest, demo, total } = n!;
      if (caller >= caps.caller) return { full: 'caller', oldest };
      if (user.visitorId && demo >= caps.demoDaily) return { full: 'demo', oldest };
      if (total >= caps.daily) return { full: 'daily', oldest };

      const [row] = await db
        .insert(aiRequests)
        .values({ userId: user.id, visitorId: user.visitorId, kind })
        .returning({ id: aiRequests.id });
      return row!;
    });
  }

  /** How a request went. Without `usage`, Gemini never finished answering. */
  async finish(id: number, usage?: AiUsage): Promise<void> {
    await this.db
      .update(aiRequests)
      .set({ status: usage ? 'ok' : 'error', ...usage })
      .where(eq(aiRequests.id, id));
  }
}
