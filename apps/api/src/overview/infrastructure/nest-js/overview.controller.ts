import { Controller, Get, UseGuards } from '@nestjs/common';
import type { OverviewSummaryContract } from '@almacen/contracts';
import { ShortTtlCache } from '@core/infrastructure/cache/short-ttl-cache';
import { RequestContext } from '@core/infrastructure/context/request-context';
import { AuthGuard } from '../../../auth/infrastructure/nest-js/auth.guard';
import { PostgresClient } from '../../../database/infrastructure/postgres/client/postgres.client';

interface OverviewSummaryRow {
  open_expedientes: number;
  in_yard_containers: number;
  active_haulages: number;
  pending_preliquidations: number;
}

const OVERVIEW_SUMMARY_WAREHOUSE_SQL = `
  SELECT
    (
      SELECT COUNT(*)::int
      FROM expedientes e
      WHERE ($1::uuid IS NULL OR e.warehouse_id = $1)
        AND e.status IN ('OPEN', 'SENIAT_SUBMITTED')
    ) AS open_expedientes,
    (
      SELECT COUNT(*)::int
      FROM containers c
      WHERE ($1::uuid IS NULL OR c.warehouse_id = $1)
        AND c.status IN ('IN_YARD', 'IN_INSPECTION')
    ) AS in_yard_containers,
    (
      SELECT COUNT(*)::int
      FROM haulages h
      WHERE ($1::uuid IS NULL OR h.warehouse_id = $1)
        AND h.status <> 'ARRIVED_AT_YARD'
    ) AS active_haulages,
    (
      SELECT COUNT(*)::int
      FROM preliquidations p
      WHERE ($1::uuid IS NULL OR p.warehouse_id = $1)
        AND p.status = 'ISSUED'
    ) AS pending_preliquidations
`;

const OVERVIEW_SUMMARY_AGENT_SQL = `
  SELECT
    (
      SELECT COUNT(*)::int
      FROM expedientes e
      WHERE e.customs_agent_id = $1
        AND e.status IN ('OPEN', 'SENIAT_SUBMITTED')
    ) AS open_expedientes,
    (
      SELECT COUNT(*)::int
      FROM containers c
      INNER JOIN expedientes e ON e.id = c.expediente_id
      WHERE e.customs_agent_id = $1
        AND c.status IN ('IN_YARD', 'IN_INSPECTION')
    ) AS in_yard_containers,
    0::int AS active_haulages,
    (
      SELECT COUNT(*)::int
      FROM preliquidations p
      INNER JOIN containers c ON c.id = p.container_id
      INNER JOIN expedientes e ON e.id = c.expediente_id
      WHERE e.customs_agent_id = $1
        AND p.status = 'ISSUED'
    ) AS pending_preliquidations
`;

@Controller('overview')
@UseGuards(AuthGuard)
export class OverviewController {
  private readonly summaryCache = new ShortTtlCache<OverviewSummaryContract>();

  public constructor(private readonly db: PostgresClient) {}

  @Get('summary')
  public async getSummary(): Promise<OverviewSummaryContract> {
    const actor = RequestContext.get()?.actor;
    const isCustomsAgent = actor?.role === 'CUSTOMS_AGENT';
    const warehouseId = actor?.warehouseId ?? null;
    const cacheKey = isCustomsAgent ? `agent:${actor?.id ?? ''}` : `wh:${warehouseId ?? 'all'}`;

    return this.summaryCache.getOrLoad(cacheKey, async () => {
      const res = isCustomsAgent
        ? await this.db.query<OverviewSummaryRow>(OVERVIEW_SUMMARY_AGENT_SQL, [actor?.id ?? null])
        : await this.db.query<OverviewSummaryRow>(OVERVIEW_SUMMARY_WAREHOUSE_SQL, [warehouseId]);
      const row = res.rows[0];
      return {
        openExpedientes: row?.open_expedientes ?? 0,
        inYardContainers: row?.in_yard_containers ?? 0,
        activeHaulages: row?.active_haulages ?? 0,
        pendingPreliquidations: row?.pending_preliquidations ?? 0,
      };
    });
  }
}
