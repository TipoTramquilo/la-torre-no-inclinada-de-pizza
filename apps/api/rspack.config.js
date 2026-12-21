import { dirname, join } from 'node:path';

/**
 * Dos bundles desde el mismo código: la API (dist/main.js) y el worker (dist/worker.js).
 */
export default [
  // API: default de Nest (src/main.ts -> dist/main.js)
  () => ({}),

  // Worker: mismo tsconfig y plugins, entry src/worker.ts -> dist/worker.js
  (defaults) => ({
    entry: join(dirname(defaults.entry), 'worker.ts'),
    output: { ...defaults.output, filename: 'worker.js' },
  }),
];
