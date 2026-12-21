import { Controller, Sse } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { RealtimeEventsService } from './realtime-events.service';

/**
 * Stream Server-Sent Events (RNF-01) para sincronización en tiempo real
 * entre tablets de patio y oficina. Solo emite metadatos no sensibles
 * (`resourceType`, `action`, `occurredAt`) para invalidar queries.
 */
@Controller('events')
export class RealtimeEventsController {
  public constructor(private readonly realtime: RealtimeEventsService) {}

  @Sse('stream')
  public stream(): Observable<MessageEvent> {
    return this.realtime.stream();
  }
}
