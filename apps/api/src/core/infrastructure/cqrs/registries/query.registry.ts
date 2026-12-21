/**
 * Inspired by quizzy-backend project
 * https://github.com/Franku03/quizzy-backend
 */

import type { IQuery } from '../../../application/cqrs/query.interface';

export type QueryConstructor = new (...args: never[]) => IQuery;
export type QueryHandlerConstructor = new (...args: never[]) => {
  execute: (...args: never[]) => unknown;
};

export class QueryRegistry {
  private static readonly registrations: {
    query: QueryConstructor;
    handler: QueryHandlerConstructor;
  }[] = [];

  public static register(query: QueryConstructor, handler: QueryHandlerConstructor): void {
    this.registrations.push({ query, handler });
  }

  public static getRegistrations(): ReadonlyArray<{
    query: QueryConstructor;
    handler: QueryHandlerConstructor;
  }> {
    return [...this.registrations];
  }

  public static clear(): void {
    this.registrations.length = 0;
  }
}
