import { Injectable, NotFoundException } from '@nestjs/common';
import type { OverviewDto } from '@orava/contracts';
import { OVERVIEW_MONTHS } from '@orava/core';

import type { User } from '../db/users.repository.js';
import { AiLimitsService } from './ai-limits.service.js';
import { aiUnavailable } from './ai-unavailable.js';
import { coachSystem } from './coach.js';
import { GeminiService } from './gemini.service.js';
import { MonthContextService } from './month-context.service.js';
import { overviewPrompt, overviewSchema, readOverview } from './overview.js';

/** Most overviews kept in memory; the least recently used goes first. */
const MAX_CACHED = 5000;

/**
 * Orava's month overviews. Cached in memory per user and month together with the month's
 * signature, so a month is asked again only when its transactions change. Cache hits don't count
 * toward the AI limits. Lost on restart, which just means one new Gemini call.
 */
@Injectable()
export class OverviewService {
  /** `userId|month` → the overview and the signature it was made for. Map order = LRU order. */
  private readonly cache = new Map<string, { signature: string; overview: OverviewDto }>();
  /** Requests on their way, per `userId|month|signature`, so two screens asking share one. */
  private readonly inflight = new Map<string, Promise<OverviewDto>>();

  constructor(
    private readonly model: GeminiService,
    private readonly limits: AiLimitsService,
    private readonly months: MonthContextService,
  ) {}

  async get(user: User, month: string): Promise<OverviewDto> {
    // Without a model nothing is ever cached, so there's no point loading the month.
    if (!this.model.available) throw aiUnavailable();
    const ctx = await this.months.load(user, month);
    if (!ctx.hasOverview) {
      throw new NotFoundException(`Orava only sums up the newest ${OVERVIEW_MONTHS} months.`);
    }
    const key = `${user.id}|${month}`;
    const hit = this.cache.get(key);
    if (hit?.signature === ctx.signature) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit.overview;
    }

    const flightKey = `${key}|${ctx.signature}`;
    const pending = this.inflight.get(flightKey);
    if (pending) return pending;

    const request = (async () => {
      const report = ctx.report();
      const { text } = await this.limits.track(user, 'overview', () =>
        this.model.ask(
          coachSystem(report),
          [{ role: 'user', text: overviewPrompt(report, month, ctx.latest) }],
          { schema: overviewSchema(report) },
        ),
      );
      const overview = readOverview(text, report);
      this.cache.delete(key);
      this.cache.set(key, { signature: ctx.signature, overview });
      if (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value!);
      return overview;
    })().finally(() => this.inflight.delete(flightKey));
    this.inflight.set(flightKey, request);
    return request;
  }
}
