import { Injectable } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import { Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Observable } from 'rxjs';

export interface RealtimeDomainEvent {
  resourceType: string;
  action: string;
  resourceId: string | null;
  warehouseId: string | null;
  occurredAt: string;
}

/**
 * Bus de eventos en tiempo real por SSE (RNF-01) sin Redis.
 * Cada mutación auditada (@Audit) notifica a oficina/tablets para invalidar caché.
 */
@Injectable()
export class RealtimeEventsService {
  private readonly subject = new Subject<RealtimeDomainEvent>();

  public publish(event: RealtimeDomainEvent): void {
    this.subject.next(event);
  }

  public stream(): Observable<MessageEvent> {
    return this.subject.asObservable().pipe(
      map((event) => ({
        type: 'domain-event',
        data: event,
      })),
    );
  }
}
