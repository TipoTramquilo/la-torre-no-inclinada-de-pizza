/**
 * Tokens de dependencia compartidos por todo el core.
 * Se usan para el registro de bindings en el CoreModule (@Global).
 */
export const APPLICATION_CORE_TOKENS = {
  UTILS: {
    ID_GENERATOR: Symbol('ID_GENERATOR'),
    LOGGER: Symbol('LOGGER'),
  },
  BUS: {
    COMMAND: Symbol('COMMAND_BUS'),
    QUERY: Symbol('QUERY_BUS'),
  },
  AUDIT: {
    REPOSITORY: Symbol('AUDIT_LOG_REPOSITORY'),
  },
} as const;
