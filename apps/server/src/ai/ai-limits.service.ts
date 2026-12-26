import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { AiLimitDetails } from '@orava/contracts';

import { AppConfig } from '../config/app-config.js';
import {
  type AiRequestKind,
  AiRequestsRepository,
  type AiUsage,
} from '../db/ai-requests.repository.js';
import type { User } from '../db/users.repository.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * How many Gemini requests are allowed, counted in the database (`ai_requests`):
 * - a signed-in user: per rolling hour (`users.ai_hourly_limit`, else AI_HOURLY_LIMIT);
 * - a demo visitor: per rolling 24 hours (AI_DEMO_VISITOR_LIMIT), whichever profiles they open;
 * - all demo visitors together: per UTC day (AI_DEMO_DAILY_LIMIT), since a visitor can get a new
 *   id by clearing the browser's storage;
 * - everyone: per UTC day (AI_DAILY_LIMIT).
 * A request counts even if Gemini then fails.
 */
@Injectable()
export class AiLimitsService {
  private readonly logger = new Logger(AiLimitsService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly requests: AiRequestsRepository,
  ) {}

  /**
   * Runs one Gemini request: takes a slot (or throws 429 `ai_limit` without calling `ask`), then
   * saves how it went. No reply, or a throw, is saved as an error.
   */
  async track<T extends { usage: AiUsage } | undefined>(
    user: User,
    kind: AiRequestKind,
    ask: () => Promise<T>,
  ): Promise<T> {
    const id = await this.take(user, kind);
    let usage: AiUsage | undefined;
    try {
      const reply = await ask();
      usage = reply?.usage;
      return reply;
    } finally {
      await this.finish(id, usage);
    }
  }

  /** Records one request and returns its id for `finish`, or throws 429 `ai_limit`. */
  private async take(user: User, kind: AiRequestKind): Promise<number> {
    const demo = !!user.visitorId;
    const caller = demo
      ? this.config.get('AI_DEMO_VISITOR_LIMIT')
      : (user.aiHourlyLimit ?? this.config.get('AI_HOURLY_LIMIT'));
    const windowHours = demo ? 24 : 1;
    const slot = await this.requests.take(user, kind, {
      caller,
      windowHours,
      demoDaily: this.config.get('AI_DEMO_DAILY_LIMIT'),
      daily: this.config.get('AI_DAILY_LIMIT'),
    });
    if ('id' in slot) return slot.id;

    this.logger.warn({ userId: user.id, demo, kind, full: slot.full }, 'AI limit reached');
    if (slot.full === 'caller') {
      const times = caller === 1 ? 'once' : `${caller} times`;
      throw limitReached(
        demo
          ? `A demo visitor can ask Orava ${times} a day.`
          : `This account can ask Orava ${times} an hour.`,
        slot.oldest + windowHours * HOUR,
        caller,
      );
    }
    throw limitReached(
      slot.full === 'demo'
        ? 'The demo has used up its AI answers for today.'
        : 'Orava has answered all it can for today.',
      (Math.floor(Date.now() / DAY) + 1) * DAY,
      null,
    );
  }

  /** Saves how a request went. Never throws: the user already has their answer. */
  private async finish(id: number, usage?: AiUsage): Promise<void> {
    try {
      await this.requests.finish(id, usage);
    } catch (err) {
      this.logger.error({ err, id }, 'Could not save the AI usage');
    }
  }
}

function limitReached(message: string, retryAt: number, limit: number | null): HttpException {
  const details: AiLimitDetails = { retryAt, limit };
  const body = { code: 'ai_limit', message, details };
  return new HttpException(body, HttpStatus.TOO_MANY_REQUESTS);
}
