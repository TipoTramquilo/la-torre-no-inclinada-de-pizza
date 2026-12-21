import { Controller, Query, Sse } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { HttpProblemException, PROBLEM_TYPES } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import { RealtimeEventsService } from './realtime-events.service';

/**
 * Stream Server-Sent Events (RNF-01) para sincronización en tiempo real
 * entre tablets de patio y oficina. Requiere un ticket efímero de un solo uso
 * emitido por `POST /api/auth/sse-ticket` (autenticado con Bearer).
 */
@Controller('events')
export class RealtimeEventsController {
  public constructor(private readonly realtime: RealtimeEventsService) {}

  @Sse('stream')
  public stream(@Query('ticket') ticket: string | undefined): Observable<MessageEvent> {
    if (!this.realtime.consumeTicket(ticket)) {
      throw new HttpProblemException(
        PROBLEM_TYPES.UNAUTHORIZED,
        APPLICATION_ERROR_MESSAGES.SESSION_REQUIRED,
      );
    }
    return this.realtime.stream();
  }
}
