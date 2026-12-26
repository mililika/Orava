import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { DemoController } from './demo.controller.js';
import { DemoTokens } from './demo-tokens.js';
import { TokenVerifier } from './token-verifier.js';

@Module({
  controllers: [AuthController, DemoController],
  providers: [TokenVerifier, DemoTokens, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AuthModule {}
