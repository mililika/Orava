import { Body, Controller, Get, Logger, Post, Query, Res } from '@nestjs/common';
import { ChatEvent, ChatRequest, OverviewQuery, type OverviewResponse } from '@orava/contracts';
import { chartOf, type HealthReport } from '@orava/core';
import type { Response } from 'express';

import { CurrentUser } from '../auth/decorators.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { User } from '../db/users.repository.js';
import { AiLimitsService } from './ai-limits.service.js';
import { aiUnavailable } from './ai-unavailable.js';
import { chatSystem, splitReply } from './coach.js';
import { GeminiService, type GeminiReply } from './gemini.service.js';
import { MonthContextService } from './month-context.service.js';
import { OverviewService } from './overview.service.js';

@Controller('ai')
export class AiController {
  private readonly logger = new Logger(AiController.name);

  constructor(
    private readonly model: GeminiService,
    private readonly limits: AiLimitsService,
    private readonly months: MonthContextService,
    private readonly overviews: OverviewService,
  ) {}

  /** Orava's read of a month: cached until the month's transactions change. */
  @Get('overview')
  async overview(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(OverviewQuery)) { month }: OverviewQuery,
  ): Promise<OverviewResponse> {
    return { overview: await this.overviews.get(user, month) };
  }

  /**
   * Ask Orava: streams the reply as server-sent events (`data: <ChatEvent JSON>`). Errors before
   * the stream starts (validation, limit, no model) are normal JSON errors; after it starts, an
   * `error` event. Written by hand because NestJS's @Sse() only supports GET.
   */
  @Post('chat')
  async chat(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(ChatRequest)) body: ChatRequest,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.model.available) throw aiUnavailable();
    const ctx = await this.months.load(user, body.month);
    await this.limits.track(user, 'chat', () => this.reply(res, ctx.report(), body.messages));
    // Only after the usage is saved: Cloud Run may pause the CPU once the response is over.
    res.end();
  }

  /** Streams Gemini's reply into `res`, without ending it. Undefined when there's no whole reply. */
  private async reply(
    res: Response,
    report: HealthReport,
    messages: ChatRequest['messages'],
  ): Promise<GeminiReply | undefined> {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // The browser went away (closed the chat or the tab): stop asking Gemini.
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    const send = (event: ChatEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`);

    try {
      const reply = await this.model.stream(
        chatSystem(report),
        messages,
        (soFar) => send({ type: 'delta', text: splitReply(soFar).text }),
        { signal: abort.signal },
      );
      const { text, chartId } = splitReply(reply.text);
      send({ type: 'done', text, chart: chartOf(report, chartId) });
      return reply;
    } catch (e) {
      if (abort.signal.aborted) return undefined;
      this.logger.error(e);
      send({ type: 'error', code: 'internal', message: 'Orava couldn’t answer just now.' });
      return undefined;
    }
  }
}
