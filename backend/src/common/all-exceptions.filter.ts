import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  requestId?: string;
}

/**
 * Filtre d'exception global (CLAUDE.md règle 4 ; cahier § 14.2).
 * - 4xx : message de l'exception (validation, 401, 403, 404, 429).
 * - 5xx et erreurs inattendues : message générique + requestId ; aucune
 *   trace, aucun SQL, aucun message brut de PostgreSQL ou de Supabase.
 * - Journal : méthode, chemin sans paramètres de requête, statut, requestId ;
 *   jamais le corps, les en-têtes ni le jeton.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreurs');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId;
    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];

    let body: ErrorBody;
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const message =
        typeof response === 'object' && response !== null && 'message' in response
          ? (response as { message: string | string[] }).message
          : exception.message;
      body = {
        statusCode: status,
        error: HttpStatus[status] ?? 'Error',
        message,
        requestId,
      };
    } else {
      const status =
        exception instanceof HttpException
          ? exception.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR;
      const name = exception instanceof Error ? exception.name : typeof exception;
      this.logger.error(`${req.method} ${path} -> ${status} (${name}) requestId=${requestId}`);
      body = {
        statusCode: status,
        error: HttpStatus[status] ?? 'Error',
        message: 'Une erreur interne est survenue. Merci de réessayer plus tard.',
        requestId,
      };
    }

    res.status(body.statusCode).json(body);
  }
}
