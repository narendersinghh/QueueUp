import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { SentryGlobalFilter } from '@sentry/nestjs/setup';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { ErrorLogService } from '@gitroom/nestjs-libraries/database/prisma/logs/error.log.service';

// The global catch-all filter (Sentry's), that also writes the unexpected
// errors to the error log: 5xx, conflicts and database errors. Validation and
// other 4xx errors are normal answers and are not recorded. The response is
// left to Sentry's filter, unchanged.
@Catch()
export class ErrorLogExceptionFilter extends SentryGlobalFilter {
  constructor(private _errorLogService: ErrorLogService) {
    super();
  }

  override catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() === 'http') {
      this.recordError(exception, host);
    }

    return super.catch(exception, host);
  }

  private recordError(exception: unknown, host: ArgumentsHost) {
    try {
      const req = host.switchToHttp().getRequest<Request>();
      const isDatabase =
        exception instanceof Prisma.PrismaClientKnownRequestError ||
        exception instanceof Prisma.PrismaClientUnknownRequestError ||
        exception instanceof Prisma.PrismaClientValidationError ||
        exception instanceof Prisma.PrismaClientInitializationError;
      const status =
        exception instanceof HttpException ? exception.getStatus() : 500;

      if (!isDatabase && status < 500 && status !== 409) {
        return;
      }

      // @ts-ignore
      req.errorLogged = true;

      const error = exception as Error;
      // @ts-ignore
      const org = req.org as { id: string } | undefined;
      // @ts-ignore
      const user = req.user as { id: string } | undefined;

      this._errorLogService
        .record({
          source: isDatabase ? 'database' : 'backend',
          level: status === 409 ? 'warning' : 'error',
          message: error?.message || String(exception),
          stack: error?.stack,
          // without the query string, it can hold codes and tokens
          url: (req.originalUrl || req.url || '').split('?')[0],
          method: req.method,
          statusCode: status,
          organizationId: org?.id,
          userId: user?.id,
          extra: {
            name: error?.name,
            ...(exception instanceof Prisma.PrismaClientKnownRequestError
              ? { code: exception.code, target: exception.meta?.target }
              : {}),
          },
        })
        .catch(() => {});
    } catch (err) {
      /** recording must never change the response **/
    }
  }
}

export const ERROR_LOG_FILTER = {
  provide: APP_FILTER,
  useClass: ErrorLogExceptionFilter,
};
