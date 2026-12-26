import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { DemoSessionRequest, type DemoSessionResponse } from '@orava/contracts';

import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { Public } from './decorators.js';
import { DemoTokens } from './demo-tokens.js';

@Public()
@Controller('demo')
export class DemoController {
  constructor(private readonly tokens: DemoTokens) {}

  /** Opens a demo profile: no password, read-only, with its own AI limits (AiLimitsService). */
  @Post('session')
  @HttpCode(HttpStatus.OK)
  session(
    @Body(new ZodValidationPipe(DemoSessionRequest)) body: DemoSessionRequest,
  ): Promise<DemoSessionResponse> {
    return this.tokens.issue(body.profile, body.visitorId);
  }
}
