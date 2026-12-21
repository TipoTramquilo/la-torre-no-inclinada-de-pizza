/**
 * DatabaseType - Motores de persistencia para contextos de error
 *
 * Distinto de DatabaseDriver (config/env.enums.ts): aquí solo van
 * motores reales que pueden producir errores de persistencia */
export enum DatabaseType {
  POSTGRES = 'postgres',
}
