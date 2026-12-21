/**
 * Tokens de Dependency Injection para los mappers de error de infraestructura
 * (error nativo -> ErrorData).
 */
export const ERROR_TOKENS = {
  MAPPERS: {
    POSTGRES: Symbol('POSTGRES_ERROR_MAPPER'),
  },
} as const;
