/**
 * Type guards para errores nativos de infraestructura.
 * Se usan para narrowing seguro sin recurrir a `any` ni `as unknown as`.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function readString(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined;
  const candidate = value[key];
  return typeof candidate === 'string' ? candidate : undefined;
}
