#!/usr/bin/env node
/**
 * Harness de sincronización de documentación para `almacen`.
 *
 * Inspecciona los archivos modificados en git y verifica si algún cambio en
 * código, contratos, errores, aspectos, migraciones o Docker requiere
 * actualizar la documentación correspondiente.
 *
 * Uso:
 *   node scripts/check-doc-sync.mjs                  # advertencias (exit 0)
 *   node scripts/check-doc-sync.mjs --strict         # falla con exit 1 si falta doc
 *   node scripts/check-doc-sync.mjs --base main      # diff contra rama base
 */

import { execSync } from 'node:child_process';

const FORBIDDEN_RESIDUAL_PATHS = [
  { pattern: /^apps\/api\/src\/example\//, reason: 'Módulo de ejemplo del template (borrar dead code)' },
  { pattern: /^apps\/api\/src\/database\/infrastructure\/(redis|oracle)\//, reason: 'Adaptador Redis/Oracle descartado (borrar dead code)' },
];

const RULES = [
  {
    id: 'error-catalog',
    description: 'Catálogo de errores / Problem Details',
    matchCode: [
      /^apps\/api\/src\/core\/errors\//,
      /^apps\/api\/src\/database\/infrastructure\/postgres\/errors\//,
    ],
    expectedDocs: [
      /^docs\/architecture\/error-handling\.md$/,
      /^apps\/api\/api\/openapi\.yaml$/,
    ],
    hint: 'Actualiza docs/architecture/error-handling.md y/o apps/api/api/openapi.yaml',
  },
  {
    id: 'aspects-audit',
    description: 'Aspectos transversales (@Log, @Authorize, @Audit)',
    matchCode: [
      /^apps\/api\/src\/core\/application\/aspects\//,
      /^apps\/api\/src\/core\/infrastructure\/cqrs\//,
    ],
    expectedDocs: [/^docs\/architecture\/aspects-and-audit\.md$/],
    hint: 'Actualiza docs/architecture/aspects-and-audit.md',
  },
  {
    id: 'http-controllers-dtos',
    description: 'Controllers HTTP o DTOs de boundary',
    matchCode: [
      /^apps\/api\/src\/.+\.controller\.ts$/,
      /^apps\/api\/src\/.+\/infrastructure\/dtos\/.+\.dto\.ts$/,
    ],
    expectedDocs: [
      /^apps\/api\/api\/.+\.yaml$/,
      /^docs\/architecture\/http-api-standards\.md$/,
    ],
    hint: 'Actualiza el spec OpenAPI en apps/api/api/<modulo>.yaml (o http-api-standards.md)',
  },
  {
    id: 'env-config',
    description: 'Variables de entorno (env.schema.ts)',
    matchCode: [/^apps\/api\/src\/config\/env\.schema\.ts$/],
    expectedDocs: [
      /^\.env\.template$/,
      /^apps\/api\/\.env\.template$/,
      /^docker\/docker-compose.*\.yaml$/,
    ],
    hint: 'Actualiza .env.template y docker/docker-compose*.yaml',
  },
  {
    id: 'docker-migrations',
    description: 'Dockerfiles, Compose o Migraciones SQL',
    matchCode: [/^docker\/Dockerfile/, /^docker\/docker-compose/, /^docker\/migrate\//],
    expectedDocs: [
      /^docs\/architecture\/backend-rules\.md$/,
      /^docs\/architecture\/monorepo-and-reuse\.md$/,
      /^docs\/architecture\/aspects-and-audit\.md$/,
    ],
    hint: 'Revisa docs/architecture/backend-rules.md o monorepo-and-reuse.md',
  },
  {
    id: 'frontend-core',
    description: 'Arquitectura o cliente HTTP del frontend',
    matchCode: [/^apps\/web\/src\/shared\/http\//, /^apps\/web\/src\/app\//],
    expectedDocs: [/^docs\/architecture\/frontend-rules\.md$/],
    hint: 'Revisa docs/architecture/frontend-rules.md',
  },
  {
    id: 'contracts-shared',
    description: 'Contratos compartidos (packages/contracts)',
    matchCode: [/^packages\/contracts\/src\//],
    expectedDocs: [
      /^docs\/architecture\/ubiquitous-language\.md$/,
      /^docs\/architecture\/http-api-standards\.md$/,
      /^docs\/architecture\/error-handling\.md$/,
    ],
    hint: 'Revisa ubiquitous-language.md, http-api-standards.md o error-handling.md',
  },
];

function parseArgs(argv) {
  const strict = argv.includes('--strict');
  const baseIdx = argv.indexOf('--base');
  const base = baseIdx !== -1 && argv[baseIdx + 1] ? argv[baseIdx + 1] : null;
  return { strict, base };
}

function runGit(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function getChangedFiles(base) {
  const files = new Set();

  if (base) {
    const diffBase = runGit(`git diff --name-only ${base}...HEAD`);
    for (const line of diffBase.split('\n')) {
      if (line.trim()) files.add(line.trim().replaceAll('\\', '/'));
    }
  } else {
    for (const cmd of [
      'git diff --name-only',
      'git diff --cached --name-only',
      'git ls-files --others --exclude-standard',
    ]) {
      const out = runGit(cmd);
      for (const line of out.split('\n')) {
        if (line.trim()) files.add(line.trim().replaceAll('\\', '/'));
      }
    }
  }

  return [...files];
}

function hasDocsSkipMarker() {
  const lastMsg = runGit('git log -1 --pretty=%B');
  return /\[docs-skip(?::[^\]]+)?\]/i.test(lastMsg);
}

function main() {
  const { strict, base } = parseArgs(process.argv.slice(2));
  const changedFiles = getChangedFiles(base);

  if (changedFiles.length === 0) {
    console.log('[doc-sync] Sin archivos modificados detectados.');
    process.exit(0);
  }

  if (hasDocsSkipMarker()) {
    console.log('[doc-sync] Omitido explícitamente por marcador [docs-skip] en el commit.');
    process.exit(0);
  }

  const findings = [];
  const deadCodeFindings = [];

  for (const file of changedFiles) {
    for (const residual of FORBIDDEN_RESIDUAL_PATHS) {
      if (residual.pattern.test(file)) {
        deadCodeFindings.push({ file, reason: residual.reason });
      }
    }
  }

  for (const rule of RULES) {
    const triggeredBy = changedFiles.filter((f) => rule.matchCode.some((rx) => rx.test(f)));
    if (triggeredBy.length === 0) continue;

    const hasDocUpdate = changedFiles.some((f) => rule.expectedDocs.some((rx) => rx.test(f)));
    if (!hasDocUpdate) {
      findings.push({ rule, triggeredBy });
    }
  }

  if (findings.length === 0 && deadCodeFindings.length === 0) {
    console.log('[doc-sync] OK — Documentación sincronizada y sin residuos dead code.');
    process.exit(0);
  }

  if (deadCodeFindings.length > 0) {
    console.warn('\n[dead-code] Se detectaron archivos residuales prohibidos (deben borrarse):\n');
    for (const item of deadCodeFindings) {
      console.warn(`  - ${item.file}: ${item.reason}`);
    }
    console.warn('');
  }

  if (findings.length > 0) {
    console.warn('\n[doc-sync] Se detectaron cambios que requieren revisar/actualizar documentación:\n');
    for (const { rule, triggeredBy } of findings) {
      console.warn(`  - [${rule.id}] ${rule.description}`);
      console.warn(`    Archivos: ${triggeredBy.join(', ')}`);
      console.warn(`    Acción:   ${rule.hint}\n`);
    }
    console.warn(
      'Si es un refactor interno sin impacto en contratos/reglas, justifica con [docs-skip: motivo] en el commit.\n',
    );
  }

  process.exit(strict ? 1 : 0);
}

main();
