import { Body, ConflictException, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CreateTransactionRequest, type CreateTransactionResponse } from '@orava/contracts';
import { typeFor } from '@orava/core';

import { CurrentUser } from '../auth/decorators.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { TransactionsRepository } from '../db/transactions.repository.js';
import type { User } from '../db/users.repository.js';
import { TodayService } from './today.service.js';

/** Most transactions one user may add in the app, so one account can't fill the database. */
const MAX_USER_TRANSACTIONS = 500;

/**
 * Adding only. There's no delete: the demo logins are shared, so deleting is local to the browser
 * (apps/web MainScreen) and never reaches the database.
 */
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly transactions: TransactionsRepository,
    private readonly today: TodayService,
  ) {}

  /** Adds a transaction dated the user's "today", typed from its category. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(CreateTransactionRequest)) body: CreateTransactionRequest,
  ): Promise<CreateTransactionResponse> {
    const tx = await this.transactions.addWithinLimit(
      user.id,
      {
        date: await this.today.todayFor(user.id),
        category: body.category,
        type: typeFor(body.category),
        merchant: body.merchant,
        amount: body.amount,
      },
      MAX_USER_TRANSACTIONS,
    );
    if (!tx) {
      throw new ConflictException(
        `You can add at most ${MAX_USER_TRANSACTIONS} transactions to this account.`,
      );
    }
    return { tx };
  }
}
