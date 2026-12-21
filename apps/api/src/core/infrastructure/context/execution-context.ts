import { randomUUID } from 'node:crypto';
import versionData from '../../../version.json' with { type: 'json' };

export interface ExecutionContext {
  environment: 'development' | 'staging' | 'production';
  version: string;
  deploymentId: string;
}

let executionContext: ExecutionContext | null = null;

export function initializeExecutionContext(): ExecutionContext {
  if (executionContext) return executionContext;

  const environment = (process.env.NODE_ENV ?? 'development') as
    | 'development'
    | 'staging'
    | 'production';

  executionContext = {
    environment,
    version: versionData.version,
    deploymentId: `dep_${randomUUID().slice(0, 8)}`,
  };

  return executionContext;
}

export function getExecutionContext(): ExecutionContext {
  if (!executionContext) {
    return initializeExecutionContext();
  }
  return executionContext;
}
