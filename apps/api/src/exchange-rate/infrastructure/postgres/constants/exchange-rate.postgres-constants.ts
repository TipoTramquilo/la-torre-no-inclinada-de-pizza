export const EXCHANGE_RATE_SQL = {
  FIND_LATEST: `
    SELECT
      rate::float8 AS rate,
      TO_CHAR(effective_date, 'YYYY-MM-DD') AS effective_date,
      TO_CHAR(fetched_at AT TIME ZONE 'America/Caracas', 'YYYY-MM-DD') AS fetched_on
    FROM exchange_rates
    WHERE currency_pair = 'USD_VES'
    ORDER BY effective_date DESC, fetched_at DESC
    LIMIT 1
  `,
  UPSERT: `
    INSERT INTO exchange_rates (id, currency_pair, rate, source, effective_date, fetched_at)
    VALUES ($1, 'USD_VES', $2, 'BCV_DOLARAPI', $3::date, NOW())
    ON CONFLICT (currency_pair, effective_date, source)
    DO UPDATE SET rate = EXCLUDED.rate, fetched_at = NOW()
  `,
} as const;
