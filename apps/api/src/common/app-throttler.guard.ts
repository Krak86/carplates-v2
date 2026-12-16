import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { getOptionsToken, ThrottlerGuard, ThrottlerStorage } from '@nestjs/throttler'
import type { ExecutionContext } from '@nestjs/common'
import type { ThrottlerLimitDetail, ThrottlerModuleOptions } from '@nestjs/throttler'

/**
 * `ThrottlerGuard` with every dependency injected explicitly. Nest 12 is ESM-only and `@nestjs/throttler` is CJS: under
 * `tsx` (`pnpm dev`) its `require('@nestjs/core')` is a second copy of the module, so the `Reflector` in its
 * `design:paramtypes` is not the class Nest provides and the app fails to boot. Our own `Reflector` import is the right one.
 * The same split breaks `ThrottlerException` (an `HttpException` of the other copy, so Nest answers 500, not 429):
 * `throwThrottlingException` throws one built from our copy. Use this guard everywhere instead of `ThrottlerGuard`.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(ThrottlerStorage) storageService: ThrottlerStorage,
    @Inject(Reflector) reflector: Reflector
  ) {
    super(options, storageService, reflector)
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail
  ): Promise<void> {
    throw new HttpException(await this.getErrorMessage(context, detail), HttpStatus.TOO_MANY_REQUESTS)
  }
}
