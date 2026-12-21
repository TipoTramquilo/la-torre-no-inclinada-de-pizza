const formatterCache = new Map<number, Intl.NumberFormat>();

function getFormatter(decimals: number): Intl.NumberFormat {
  let formatter = formatterCache.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat(undefined, {
      useGrouping: 'always',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatterCache.set(decimals, formatter);
  }
  return formatter;
}

export function formatNumber(value: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? 2;
  return getFormatter(decimals).format(value);
}

export function formatInt(value: number): string {
  return getFormatter(0).format(value);
}

export function formatMoney(
  amount: number,
  currency: 'USD' | 'VES',
  options?: { decimals?: number },
): string {
  const sign = amount < 0 ? '-' : '';
  const formatted = formatNumber(Math.abs(amount), options);
  return currency === 'VES' ? `${sign}Bs. ${formatted}` : `${sign}$${formatted}`;
}
