import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import { Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Observable } from 'rxjs';

const SSE_TICKET_TTL_MS = 30_000;
const MAX_PENDING_TICKETS = 2_000;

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
  private readonly tickets = new Map<string, number>();

  public issueTicket(): string {
    const now = Date.now();
    this.pruneExpiredTickets(now);
    const ticket = randomBytes(24).toString('base64url');
    this.tickets.set(ticket, now + SSE_TICKET_TTL_MS);
    return ticket;
  }

  public consumeTicket(ticket: string | undefined): boolean {
    if (!ticket) return false;
    const now = Date.now();
    const expiresAt = this.tickets.get(ticket);
    if (expiresAt === undefined) return false;
    this.tickets.delete(ticket);
    return expiresAt > now;
  }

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

  private pruneExpiredTickets(now: number): void {
    if (this.tickets.size < MAX_PENDING_TICKETS) return;
    for (const [key, expiresAt] of this.tickets.entries()) {
      if (expiresAt <= now) {
        this.tickets.delete(key);
      }
    }
  }
}
